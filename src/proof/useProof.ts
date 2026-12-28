import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { styleReview, defaultPatterns, patternList } from "./styleProfile";
import type { Book } from "../library/shelf";
import type { ToolEvent, ToolId } from "../tools/plugins";
import {
  activeReview,
  proofParts,
  sameParts,
  reviewPreferences,
  ignoredTerms,
  goodOptions,
  reviewStamp,
  type ProofView,
  type ProofOptions,
  type ProofPart,
  type ProofResult,
  type ProofHit,
} from "./proof";

import { characterNames, type Names } from "./consistency";
type Report = {
  names?: Names;
  roundId?: string;
  token: string;
  options: ProofOptions;
  rough: boolean;
  parts: ProofPart[];
  result?: ProofResult;
  patterns?: string;
};
export function useProof(
  book: Book,
  rough: boolean,
  change: () => void,
  jump: (hit: ProofHit, note?: string) => void,
) {
  const [report, put] = useState<Report>(),
    [notice, tell] = useState("");
  const task = useRef<Worker | null>(null);
  function stop() {
    task.current?.terminate();
    task.current = null;
  }
  const valid = (r: Report) =>
    r.rough === rough &&
    (r.options.scope !== "round" || r.roundId === activeReview(book)?.id) &&
    (!r.names ||
      JSON.stringify(r.names) === JSON.stringify(characterNames(book))) &&
    (r.options.mode !== "文风检查" ||
      r.patterns === (book.tools?.stylePatterns ?? defaultPatterns)) &&
    sameParts(r.parts, proofParts(book, rough, r.options.scope));
  const receive = useEffectEvent((id: ToolId, e: ToolEvent) => {
    if (id !== "words") return;
    if (e.type === "closed" || e.type === "proofStop") {
      stop();
      put(undefined);
      tell(e.type === "closed" ? "" : "已停止检查。");
      return;
    }
    if (e.type === "checksChanged") {
      if (report?.options.mode === "扩展检查") {
        stop();
        put(undefined);
        tell("");
      }
      return;
    }
    if (e.type === "styleRules") {
      try {
        const value = patternList(e.value).join("\n");
        (book.tools ??= {}).stylePatterns = value;
        change();
        tell("已保存本书句式规则，请重新检查。");
      } catch (err) {
        tell(String(err));
      }
      return;
    }
    if (e.type === "proofRun") {
      if (!goodOptions(e.options)) return tell("请核对检查条件。");
      stop();
      put(undefined);
      tell("");
      const parts = proofParts(book, rough, e.options.scope);
      if (!parts.length) return tell("所选范围没有可检查的文字。");
      const snapshot = {
        token: crypto.randomUUID(),
        options: e.options,
        names:
          e.options.check === "人物称呼" ? characterNames(book) : undefined,
        roundId:
          e.options.scope === "round" ? activeReview(book)?.id : undefined,
        patterns: book.tools?.stylePatterns ?? defaultPatterns,
        parts,
        rough,
      };
      try {
        const worker = new Worker("./proofWorker.js");
        task.current = worker;
        put(snapshot);
        const fail = (message: string) => {
          if (task.current === worker) {
            stop();
            tell(message);
            put(undefined);
          }
        };
        worker.onerror = () => fail("本地检查未完成，请缩小范围后重试。");
        worker.onmessage = ({ data }) => {
          if (task.current !== worker) return;
          if (data.error) return fail(data.error);
          stop();
          put({ ...snapshot, result: data.result });
        };
        worker.postMessage({
          parts,
          options: e.options,
          ignored: ignoredTerms(book),
          names: snapshot.names,
          patterns: snapshot.patterns,
          checks: e.options.mode === "扩展检查" ? e.checks : undefined,
        });
      } catch (err) {
        stop();
        put(undefined);
        tell(String(err));
      }
    }
    if (e.type === "proofJump" && report?.result && report.token === e.token) {
      if (!valid(report)) return tell("书稿已变化，请重新检查。");
      const group = report.result.groups[e.group];
      const item = group?.hits[e.hit];
      if (!item) return;
      if (!e.annotate || report.options.mode !== "一致性") return jump(item);
      const other = group.hits.find((h) => h !== item);
      if (!other) return;
      const memo = group.variants
        ? `核对「${group.text}」的称呼：${group.variants.map((v) => v.name).join("、")}`
        : `核对${report.options.check}${group.score ? `（${group.score}%）` : ""}，参照《${other.title}》第 ${other.line} 段。`;
      jump(item, memo);
    }
    if (e.type === "proofIgnore" && e.value && !/[\r\n]/.test(e.value)) {
      const old = new Set(ignoredTerms(book));
      if (e.ignore) old.add(e.value);
      else old.delete(e.value);
      (book.tools ??= {}).proofIgnored = [...old].join("\n");
      change();
      tell(
        e.ignore ? "本书已忽略该项。" : "已取消忽略，重新检查即可更新结果。",
      );
    }
  });
  useLayoutEffect(() => {
    const off = window.desk.onTool(receive);
    return () => {
      stop();
      off();
    };
  }, []);
  return (): ProofView => ({
    round: activeReview(book)?.name,
    title: book.chapters[book.index].title,
    baseline: book.studio?.profile?.stats,
    style: styleReview(book, rough),
    patterns: book.tools?.stylePatterns ?? defaultPatterns,
    busy: !!report && !report.result,
    notice,
    stale: !!report && !valid(report),
    settings: report?.options,
    token: report?.token,
    result: report?.result,
    ignored: ignoredTerms(book),
    preferences: reviewPreferences(book),
    stamp: reviewStamp(book, rough),
  });
}
