import fs from "node:fs";
import path from "node:path";
import { bookId, parseVersion, validChapter, validLabels } from "./archive";
import { validateItem, limit } from "./libraryBackup";
import { quoteState, validPlot } from "../story/plot";
import { peopleIndex, validCast } from "../story/cast";
import { memoryScopes, validMemories } from "../story/memory";
import { validWriting } from "../editor/writingStats";
import type { Book } from "../library/shelf";

export type StorageRow = {
  id: string;
  title: string;
  manuscript: number;
  versions: number;
  chats: number;
  drafts: number;
  total: number;
};
export type HealthIssue = { id: string; group: string; detail: string };
export type Inspection = {
  books: StorageRow[];
  issues: HealthIssue[];
  files: number;
  at: number;
};
export function inspectLibrary(root: string, deep = true): Inspection {
  const issues: HealthIssue[] = [],
    rows = new Map<string, StorageRow>();
  const report = (id: string, group: string, detail: string) =>
    issues.push({ id, group, detail });
  function row(id: string) {
    let value = rows.get(id);
    if (!value) {
      value = {
        id,
        title: id,
        manuscript: 0,
        versions: 0,
        chats: 0,
        drafts: 0,
        total: 0,
      };
      rows.set(id, value);
    }
    return value;
  }
  let files = 0;
  const stored = new Map<string, Set<string>>(),
    drafts: { id: string; chapter: string }[] = [];
  function audit(id: string, b: Book) {
    const issue = (g: string, d: string) => report(id, g, d);
    if (
      !Array.isArray(b.chapters) ||
      !b.chapters[b.index] ||
      !b.chapters.every(validChapter)
    )
      throw Error();
    const ids = new Set<string>(),
      numbers = new Set<string>(),
      volumes = new Set(b.volumes?.map((v) => v.id));
    stored.set(id, ids);
    if (volumes.size !== (b.volumes?.length ?? 0))
      issue("章节目录", "存在重复的分卷编号。");
    for (const [i, c] of b.chapters.entries()) {
      const label = `第 ${i + 1} 项《${c.title}》`;
      if (c.id) {
        if (ids.has(c.id)) issue("章节目录", `${label}的内部编号重复。`);
        ids.add(c.id);
      } else if (b.volumes?.length) issue("章节目录", `${label}缺少内部编号。`);
      if ((c.volume && !volumes.has(c.volume)) || (!c.volume && volumes.size))
        issue("章节目录", `${label}找不到所属分卷。`);
      const match = c.title.match(
        /^\s*第\s*([0-9零〇一二三四五六七八九十百千万两]+(?:\.\d+)?)\s*章/,
      );
      if (match) {
        const key = c.volume + ":" + match[1];
        if (numbers.has(key)) issue("章节目录", `${label}与本卷其他章节重号。`);
        numbers.add(key);
      }
      for (const [mode, ms] of [
        ["正文", c],
        ["粗稿", c.rough],
      ] as const) {
        if (!ms) continue;
        const detached = ms.body.attrs?.detached;
        if (Array.isArray(detached) && detached.length)
          issue(
            "批注与书签",
            `${label}${mode}有 ${detached.length} 条标记待确认。`,
          );
        if (ms.body.content) {
          const text = ms.body.content
            .map((p) =>
              (p.content ?? [])
                .map((n) => (n.type === "hardBreak" ? "\n" : (n.text ?? "")))
                .join(""),
            )
            .join("\n");
          if (text !== ms.text)
            issue("稿件内容", `${label}${mode}的文档与纯文字记录不一致。`);
        }
      }
    }
    if (!validWriting(b.writing)) issue("写作统计", "日历记录格式异常。");
    if (!validCast(b.cast)) issue("人物档案", "人物动态记录格式异常。");
    else if (b.cast) {
      const people = peopleIndex(b.collections?.people ?? []);
      const chapters = new Map(b.chapters.map((c) => [c.id, c]));
      for (const c of [...b.cast.changes, ...b.cast.pending]) {
        const label = people.get(c.person)?.title || "未知人物";
        if (!people.has(c.person) || (c.target && !people.has(c.target)))
          issue("人物档案", `「${label}」的记录缺少对应人物。`);
        const chapter = chapters.get(c.chapter);
        if (!chapter)
          issue("人物档案", `「${label}」的${c.kind}记录找不到来源章节。`);
        else if (
          c.origin === "正文" &&
          c.quote.trim() &&
          !chapter.text.includes(c.quote)
        )
          issue("人物档案", `《${chapter.title}》中「${label}」的原句已改变。`);
      }
    }
    if (!validPlot(b.plot)) issue("剧情管理", "剧情记录、伏笔或关联格式异常。");
    else if (b.plot) {
      const missing = new Set(quoteState(b, b.plot));
      for (const e of b.plot.events) {
        if (!ids.has(e.chapter))
          issue("剧情管理", `「${e.title}」的来源章节缺失。`);
        if (e.due && !ids.has(e.due))
          issue("剧情管理", `「${e.title}」的计划回收章节缺失。`);
        if (missing.has(e.id))
          issue("剧情管理", `「${e.title}」的原句无法唯一定位。`);
      }
      for (const l of b.plot.lines)
        for (const stage of l.stages ?? [])
          for (const n of stage.nodes)
            if (n.chapter && !ids.has(n.chapter))
              issue(
                "剧情管理",
                `剧情线「${l.name}」的节点「${n.title}」找不到计划章节。`,
              );
    }
    if (!validMemories(b.memories)) issue("故事记忆", "摘要记录格式异常。");
    else if (b.memories) {
      const scopes = new Map(memoryScopes(b).map((s) => [s.key, s]));
      for (const [key, value] of Object.entries(b.memories)) {
        const scope = scopes.get(key);
        if (!value?.confirmed && !value?.pending) continue;
        if (!scope) issue("故事记忆", `摘要来源已不存在 · ${key}`);
        else if (
          [value.confirmed, value.pending].some(
            (v) => v && v.stamp !== scope.stamp,
          )
        )
          issue("故事记忆", `《${scope.title}》有过期摘要。`);
      }
    }
  }
  function visit(relative: string) {
    const dir = path.join(root, relative);
    if (!fs.existsSync(dir)) return;
    if (!fs.lstatSync(dir).isDirectory()) {
      report("", "文件目录", `${relative} 不是普通目录，已跳过。`);
      return;
    }
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const name = item.name,
        key = relative ? relative + "/" + name : name;
      if (
        ["versions", "chats", "drafts"].includes(key) ||
        (relative === "versions" && bookId.test(name))
      ) {
        try {
          visit(key);
        } catch {
          report("", "文件目录", `无法读取 ${key}`);
        }
        continue;
      }
      const group: Exclude<keyof StorageRow, "id" | "title" | "total"> =
        relative === "chats"
          ? "chats"
          : relative === "drafts"
            ? "drafts"
            : relative.startsWith("versions/")
              ? "versions"
              : "manuscript";
      const id =
        group === "versions"
          ? relative.slice("versions/".length)
          : name.split(".")[0];
      const shared = ["prompts.json", "personas.json"].includes(key);
      if (
        !shared &&
        (!bookId.test(id) ||
          !(group === "versions"
            ? name.endsWith(".gz") || name === "kept.json"
            : name.endsWith(".json")))
      )
        continue;
      if (shared && !deep) continue;
      const file = path.join(root, key);
      try {
        if (!item.isFile() || item.isSymbolicLink()) throw Error();
        const size = fs.statSync(file).size;
        files++;
        if (!shared) {
          const data = row(id);
          data[group] += size;
          data.total += size;
        }
        if (!deep) continue;
        if (size > limit) throw Error();
        const bytes = fs.readFileSync(file);
        if (group === "manuscript" && !shared) {
          const b: Book = JSON.parse(bytes.toString());
          if (typeof b.title === "string") row(id).title = b.title;
          audit(id, b);
        }
        validateItem({ name: key, bytes }, "LoreWeaver");
        if (group === "drafts") {
          const raw = JSON.parse(bytes.toString());
          if (raw.data.versions.length)
            drafts.push({ id, chapter: raw.chapterId });
        }
        if (group === "versions") {
          if (name === "kept.json") {
            const labels = JSON.parse(bytes.toString());
            if (!validLabels(labels)) throw Error();
            for (const [k, v] of Object.entries(labels))
              if (
                !fs
                  .lstatSync(path.join(dir, k), { throwIfNoEntry: false })
                  ?.isFile()
              )
                report(id, "版本历史", `星标「${v}」的备份文件缺失。`);
          } else if (!parseVersion(name)) throw Error();
        }
      } catch {
        report(
          shared ? "" : id,
          shared
            ? "共享资料"
            : group === "versions"
              ? "版本历史"
              : group === "drafts"
                ? "AI 草稿"
                : group === "chats"
                  ? "AI 对话"
                  : "书稿文件",
          `无法验证 ${key}，请检查文件或备份。`,
        );
      }
    }
  }
  visit("");
  if (deep) {
    for (const d of drafts)
      if (!stored.get(d.id)?.has(d.chapter))
        report(d.id, "AI 草稿", `有创作草稿找不到来源章节 · ${d.chapter}`);
    for (const r of rows.values())
      if (!r.manuscript)
        report(r.id, "书稿文件", "主稿缺失，仍有版本、对话或草稿文件。");
  }
  return {
    at: Date.now(),
    files,
    books: [...rows.values()].sort((a, b) => b.total - a.total),
    issues,
  };
}
