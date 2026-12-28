import type { Book } from "../../library/shelf";
import { memoryParts, emptyOptions } from "../../story/memory";
import type { ChatSource } from "./chatSources";
export type PriorPart = { source: ChatSource; body: string };
export function lineFor(part: PriorPart) {
  return `【${part.source.kind} · ${part.source.title}】\n${part.body}\n`;
}
// Select in directory order from newest to oldest. No network calls, outlines or rough drafts.
export function balance(
  book: Book,
  previous: number,
  exclude: Set<string>,
  room: number,
  cost: (part: PriorPart, position: number) => number,
  includedMemories: ReadonlySet<string> = new Set(),
) {
  const chosen: PriorPart[] = [],
    notes: string[] = [];
  if (!previous) return { chosen, notes };
  const summaries = new Map(
    memoryParts(book, { ...emptyOptions, recent: previous }, "", true).map(
      (m) => [m.source.id, m],
    ),
  );
  const candidates: { full: PriorPart; compact?: PriorPart }[] = [];
  for (let i = book.index - 1; i >= Math.max(0, book.index - previous); i--) {
    const c = book.chapters[i],
      id = "chapter:" + c.id;
    if (exclude.has(id)) continue;
    const title = c.title.trim() || `第${i + 1}章`;
    if (!c.text.trim()) {
      notes.push(title + " · 空章跳过");
      continue;
    }
    const full: PriorPart = {
      source: { id, title, chapterId: c.id, kind: "前章正文" },
      body: c.text,
    };
    const summary = summaries.get("memory:" + id);
    const size = cost(full, candidates.length);
    const compact =
      summary &&
      !includedMemories.has(summary.source.id) &&
      cost(summary, candidates.length) < size
        ? summary
        : undefined;
    candidates.push({ full, compact });
  }
  let reserve = candidates.reduce(
    (sum, c, i) => sum + (c.compact ? cost(c.compact, i) : 0),
    0,
  );
  for (const { full, compact } of candidates) {
    const n = chosen.length,
      bytes = cost(full, n),
      short = compact ? cost(compact, n) : 0;
    reserve -= short;
    const title = full.source.title;
    if (bytes <= room && (!n || !compact || room - bytes >= reserve)) {
      chosen.push(full);
      room -= bytes;
      notes.push(title + " · 完整正文");
      continue;
    }
    if (compact && short <= room) {
      chosen.push(compact);
      room -= short;
      notes.push(title + " · 已确认摘要");
      continue;
    }
    if (includedMemories.has("memory:" + full.source.id)) {
      notes.push(title + " · 使用已选章节记忆");
      continue;
    }
    if (!n && room > 160) {
      const tail = {
        source: { ...full.source, kind: "前章正文结尾" },
        body: "",
      };
      let lo = 0,
        hi = Math.min(full.body.length, room);
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        tail.body = full.body.slice(-mid);
        if (cost(tail, n) > room) hi = mid - 1;
        else lo = mid;
      }
      if (lo > 0) {
        tail.body = full.body.slice(-lo).replace(/^[\uDC00-\uDFFF]/, "");
        if (tail.body.trim()) {
          chosen.push(tail);
          room -= cost(tail, n);
          notes.push(`${title} · 截取结尾 ${tail.body.length} 字符`);
          continue;
        }
      }
    }
    notes.push(
      title + (compact ? " · 预算不足，省略" : " · 无可用的精简摘要，省略"),
    );
  }
  return { chosen, notes };
}
