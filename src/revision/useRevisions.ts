import {
  compareManuscripts,
  restoreParts,
  type Comparison,
} from "./versionDiff";
import { protectExisting } from "../editor/chapterProgress";
import { lookup, lookupScopes, type LookupQuery } from "../ai/chat/lookup";
import { loadLibrary } from "../ai/chat/chatModel";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Book } from "../library/shelf";
import { stageWriting } from "../editor/writingStats";
import { scan } from "../editor/search";
import { preview, recover } from "../storage/recovery";
import type { Checkpoint, HistoryView, SearchView, Query } from "./revisions";
import type { ToolEvent, ToolId } from "../tools/plugins";

const api = window.desk;
export function useRevisions(
  book: Book,
  editor: React.RefObject<Editor | null>,
  rough: boolean,
  commit: (next: Book, restore: boolean) => void,
  jump: (index: number, from: number, to: number) => void,
) {
  const history = useRef<HistoryView | null>(null);
  const comparison = useRef<Comparison | undefined>(undefined);
  const found = useRef<ReturnType<typeof scan> | null>(null);
  const [backupError, report] = useState(false);
  const dirty = useRef(false);
  const markDirty = () => {
    dirty.current = true;
  };
  function showHistory(data: HistoryView, mode = rough) {
    if (!data.comparison) comparison.current = undefined;
    history.current = data;
    api.updateTool({
      id: "history",
      book: book.title,
      fields: [],
      status: "本机版本 · 每 5 分钟自动备份变更",
      history: { ...data, rough: data.comparison?.rough ?? mode },
    });
  }
  function compareHistory(data: HistoryView, roughMode: boolean, against = "") {
    try {
      if (data.recycle || !data.key || !data.chapterId || data.key === against)
        throw Error("请重新选择两个不同的版本。");
      const source = api.version(book.id, data.key);
      const target = against ? api.version(book.id, against) : book;
      if (!source || !target) throw Error("历史版本已失效，请刷新重试。");
      const result = compareManuscripts(
        source,
        target,
        data.chapterId,
        roughMode,
        against,
        editor.current!.schema,
      );
      comparison.current = result;
      showHistory({ ...data, comparison: result.view });
    } catch (e) {
      comparison.current = undefined;
      showHistory({
        ...data,
        comparison: {
          token: crypto.randomUUID(),
          rough: roughMode,
          against,
          locked: true,
          added: 0,
          removed: 0,
          rows: [],
          issue: e instanceof Error ? e.message : "无法对比这个版本。",
        },
      });
    }
  }
  function refreshHistory() {
    const current = history.current;
    if (current)
      showHistory(
        preview(book, current.recycle, current.key, current.chapterId),
      );
  }
  const checkpoint: Checkpoint = (reason, target) => {
    const snapshot =
      target?.kind === "batch" ? { ...book, removedIds: target.ids } : book;
    const ok = api.checkpoint(
      book.id,
      JSON.stringify(snapshot),
      reason,
      target,
    );
    report(!ok);
    if (!ok) dirty.current = true;
    if (ok) {
      dirty.current = !["manual", "auto"].includes(reason);
      if (history.current && reason !== "restore" && reason !== "manual")
        queueMicrotask(refreshHistory);
    }
    return ok;
  };
  const pendingReview = useRef<
    | { key: string; chapter: string; roughMode: boolean; previewOnly: boolean }
    | undefined
  >(undefined);
  function captureReview(name: string) {
    if (!checkpoint("manual")) throw Error("创建快照失败，请检查书稿目录。");
    const latest = api.versions(book.id)?.[0];
    if (
      !latest ||
      latest.reason !== "manual" ||
      !api.keepVersion(book.id, latest.key, `修订 · ${name}`)
    )
      throw Error("已创建手动备份，但未能加星。请到版本历史核对。");
    refreshHistory();
    return latest.key;
  }
  function showReviewComparison(
    key: string,
    chapter: string,
    roughMode: boolean,
    previewOnly: boolean,
  ) {
    const data = preview(book, false, key, chapter);
    if (data.key !== key || data.chapterId !== chapter) {
      showHistory({
        ...data,
        error:
          data.key !== key
            ? "本轮快照已不可用，请选择其他版本。"
            : "本轮快照中没有这章，请选择其他版本。",
      });
    } else if (previewOnly)
      showHistory(
        { ...data, message: "此章已删除，正在预览快照原稿。" },
        roughMode,
      );
    else compareHistory(data, roughMode);
  }
  function compareReview(
    key: string,
    chapter: string,
    roughMode = rough,
    previewOnly = false,
  ) {
    if (history.current)
      showReviewComparison(key, chapter, roughMode, previewOnly);
    else pendingReview.current = { key, chapter, roughMode, previewOnly };
    api.openTool("history");
  }
  function finish() {
    if (dirty.current) checkpoint("auto");
  }
  const [highlight, setHighlight] = useState<{
    query: Query;
    rough: boolean;
    chapter?: string;
    volume?: string;
  }>();
  const resources = useRef(false),
    selectionRequest = useRef(0);
  function selectedTerm() {
    const state = editor.current!.state,
      { from, to } = state.selection;
    if (to - from > 202) return "";
    const text = state.doc.textBetween(from, to, "\n");
    return text.length <= 200 && !text.includes("\n") ? text : "";
  }
  function selectedResources() {
    const term = selectedTerm().trim();
    // A resource lookup does not need a full-book ProseMirror replace scan.
    found.current = scan(
      book,
      editor.current!.schema,
      { term: "", scope: "book", exact: false },
      rough,
    );
    selectionRequest.current++;
    const page = found.current.page();
    sendSearch(
      { ...page, query: { ...page.query, term } },
      term ? { term, scope: "", kind: "" } : undefined,
    );
  }
  function openFind(all = false) {
    resources.current = all;
    if (all) setHighlight(undefined);
    if (found.current) {
      if (all) selectedResources();
      else sendSearch(found.current.page());
    }
    api.openTool("find");
  }
  function sendSearch(data: SearchView, q?: LookupQuery) {
    if (resources.current) {
      const chats =
        q?.term.trim() && !q.scope && (!q.kind || q.kind === "对话")
          ? loadLibrary(api.chatLoad(book.id))
          : null;
      data.lookup = {
        selection: selectionRequest.current,
        scopes: lookupScopes(book),
        q,
        hits: q ? lookup(book, chats, q) : [],
      };
    }
    api.updateTool({
      id: "find",
      book: book.title,
      fields: [],
      status: resources.current
        ? "本机搜索 · 不修改书稿 · 引用前请核对摘录"
        : `仅查找${data.rough ? "粗稿" : "正文"} · 不跨段落或换行`,
      search: data,
    });
  }
  function search(query: Query, message?: string, error?: string) {
    found.current = scan(book, editor.current!.schema, query, rough);
    const c = book.chapters[book.index];
    setHighlight(
      !resources.current && query.term
        ? { query, rough, chapter: c.id, volume: c.volume }
        : undefined,
    );
    sendSearch({ ...found.current.page(), message, error });
  }
  useLayoutEffect(() => {
    if (found.current && found.current.rough !== rough)
      search(found.current.query);
    if (history.current) showHistory(history.current);
  }, [rough]);
  function apply(
    next: Book,
    restore: boolean,
    replacement?: Parameters<typeof stageWriting>[2],
  ) {
    protectExisting(book, next);
    stageWriting(book, next, replacement);
    if (!checkpoint(restore ? "restore" : "replace"))
      throw Error("无法备份，已取消操作。请检查书稿目录。");
    if (!api.save(book.id, JSON.stringify(next)))
      throw Error("保存失败，原稿未改动。");
    commit(next, restore);
  }
  const receive = useEffectEvent((id: ToolId, event: ToolEvent) => {
    if (id === "history") {
      if (event.type === "closed") {
        history.current = null;
        comparison.current = undefined;
      }
      const current = history.current;
      if (
        event.type === "keepVersion" &&
        current &&
        !current.recycle &&
        current.key === event.key
      ) {
        if (!api.keepVersion(book.id, event.key, event.label)) {
          showHistory({
            ...current,
            message: undefined,
            error: "保存星标失败，请核对版本和书稿目录。",
          });
          return;
        }
        const list = api.versions(book.id);
        showHistory({
          ...current,
          list: list ?? current.list,
          error: undefined,
          message:
            event.label === null
              ? "已取消星标，此版本重新参与轮换。"
              : "已保存名称和星标，自动清理将保留此版本。",
        });
      }
      if (
        event.type === "compareVersion" &&
        current &&
        !current.recycle &&
        current.key === event.key &&
        current.chapterId === event.chapterId
      ) {
        const snapshot = preview(book, false, event.key, event.chapterId);
        if (
          snapshot.key !== event.key ||
          snapshot.chapterId !== event.chapterId
        )
          showHistory({ ...snapshot, error: "版本或章节已失效，请重新选择。" });
        else compareHistory(snapshot, event.rough, event.against);
      }
      if (
        event.type === "restoreParts" &&
        current?.key &&
        comparison.current?.view.token === event.token &&
        current.comparison?.token === event.token
      ) {
        const review = comparison.current;
        try {
          const source = api.version(book.id, current.key);
          if (!source || !review) throw Error("历史版本不可用，请刷新。");
          const result = restoreParts(book, source, review, event.ids);
          protectExisting(book, result.next);
          if (!checkpoint("restore")) throw Error("无法备份，未恢复选中内容。");
          if (!api.save(book.id, JSON.stringify(result.next)))
            throw Error("保存失败，当前稿件未改动。");
          commit(result.next, false);
          markDirty();
          const message =
            `已恢复 ${event.ids.length} 处，操作前的书稿已备份。` +
            (result.detached
              ? `受影响的 ${result.detached} 条标记已移到「待确认」。`
              : "");
          const latest = preview(book, false, current.key, review.chapterId);
          if (latest.key === current.key && latest.caption)
            compareHistory({ ...latest, message }, review.view.rough);
          else showHistory({ ...preview(book), message });
        } catch (e) {
          showHistory({
            ...current,
            message: undefined,
            error: e instanceof Error ? e.message : "局部恢复失败。",
          });
        }
      }
      if (event.type === "ready") {
        const review = pendingReview.current;
        pendingReview.current = undefined;
        if (review)
          showReviewComparison(
            review.key,
            review.chapter,
            review.roughMode,
            review.previewOnly,
          );
        else showHistory(preview(book));
      }
      if (event.type === "history") {
        const next = preview(book, event.recycle, event.key, event.chapterId);
        const review = current?.comparison;
        if (
          event.keepComparison &&
          review &&
          !event.recycle &&
          next.key === event.key &&
          next.chapterId === event.chapterId
        ) {
          compareHistory(
            next,
            review.rough,
            review.against === next.key ? "" : review.against,
          );
        } else showHistory(next);
      }
      if (event.type === "checkpoint") {
        if (checkpoint("manual"))
          showHistory({ ...preview(book), message: "已创建手动备份" });
        else
          showHistory({
            ...preview(book),
            error: "备份失败，请检查书稿目录。",
          });
      }
      if (
        event.type === "restore" &&
        history.current?.key === event.key &&
        history.current
      ) {
        try {
          if (
            history.current.recycle !== (event.mode === "recycle") ||
            ((event.mode === "chapter" || event.mode === "rough") &&
              history.current.chapterId !== event.chapterId)
          )
            return;
          const next = recover(book, event);
          for (const c of next.chapters) {
            editor.current!.schema.nodeFromJSON(c.body).check();
            if (c.rough)
              editor.current!.schema.nodeFromJSON(c.rough.body).check();
          }
          apply(next, true);
          showHistory({
            ...preview(book, event.mode === "recycle"),
            message: "已恢复，操作前的书稿也已备份。",
          });
        } catch (err) {
          showHistory({ ...history.current, error: (err as Error).message });
        }
      }
      return;
    }
    if (id !== "find") return;
    if (event.type === "closed") {
      setHighlight(undefined);
      found.current = null;
      return;
    }
    if (event.type === "ready") {
      if (resources.current) selectedResources();
      else search({ term: selectedTerm(), scope: "book", exact: false });
      return;
    }
    if (event.type === "lookup" && found.current) {
      setHighlight(undefined);
      resources.current = true;
      sendSearch(found.current.page(), event.q);
      return;
    }
    if (event.type === "search") {
      resources.current = false;
      search(event.query);
      return;
    }
    const result = found.current;
    if (
      !result ||
      !(
        event.type === "replace" ||
        event.type === "locate" ||
        event.type === "page"
      ) ||
      result.token !== event.token
    )
      return;
    if (!result.valid()) {
      search(
        result.query,
        undefined,
        "书稿或查找范围已变动，已重新查找，请核对后再操作。",
      );
      return;
    }
    if (event.type === "page") sendSearch(result.page(event.page));
    if (event.type === "locate") {
      const hit = result.hits[event.index];
      if (hit)
        jump(
          book.chapters.indexOf(hit.chapter),
          hit.pos + 1 + hit.start,
          hit.pos + 1 + hit.end,
        );
    }
    if (event.type === "replace") {
      try {
        const { chapters, count } = result.replace(
          event.value,
          new Set(event.indices),
          event.only,
        );
        apply({ ...book, chapters }, false, {
          rough: result.rough,
          term: result.query.term,
          value: event.value,
          matches: count,
        });
        search(result.query, `已替换 ${count} 处，原稿见版本历史。`);
      } catch (err) {
        sendSearch({ ...result.page(), error: (err as Error).message });
      }
    }
  });
  useLayoutEffect(() => {
    const off = api.onTool(receive);
    checkpoint("auto");
    const timer = window.setInterval(finish, 5 * 60 * 1000);
    return () => {
      off();
      clearInterval(timer);
    };
  }, []);
  function commitBatch(next: Book, undo: boolean) {
    protectExisting(book, next);
    if (!checkpoint(undo ? "restore" : "ai"))
      throw Error("备份失败，未修改任何章节。");
    if (!undo) {
      const backup = api.versions(book.id)?.[0];
      if (!backup || backup.reason !== "ai" || !next.batchEdit)
        throw Error("无法核对改稿前的备份，已取消写入。");
      next.batchEdit.backup = backup.key;
    }
    if (!api.save(book.id, JSON.stringify(next)))
      throw Error("保存失败，原稿保持不变。");
    commit(next, false);
    markDirty();
  }
  function organize({
    next,
    deleted,
  }: import("../editor/chapterOps").ChapterPlan) {
    protectExisting(book, next);
    if (!checkpoint(deleted ? "delete" : "organize", deleted))
      throw Error("备份失败，未整理章节。");
    if (!api.save(book.id, JSON.stringify(next)))
      throw Error("保存失败，原目录和稿件已保留。");
    // Renaming or moving a chapter should not reset its text undo stack.
    const original = new Map(book.chapters.map((c) => [c.id, c]));
    next.chapters = next.chapters.map((c) => {
      const old = original.get(c.id);
      if (!old || old === c || old.body !== c.body || old.rough !== c.rough)
        return c;
      return Object.assign(old, { title: c.title, volume: c.volume });
    });
    commit(next, false);
    markDirty();
  }
  return {
    commitBatch,
    openFind,
    captureReview,
    compareReview,
    markDirty,
    checkpoint,
    backupError,
    finish,
    highlight,
    organize,
  };
}
