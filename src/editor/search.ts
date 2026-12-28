import { getText, getTextSerializersFromSchema } from "@tiptap/core";
import { Fragment, type Schema, type Node, type Mark } from "@tiptap/pm/model";
import type { Book, Chapter } from "../library/shelf";
import { pageSize, type Query, type SearchView } from "../revision/revisions";

export function chapterLabel(book: Book, c: Chapter) {
  return `${book.volumes?.find((v) => v.id === c.volume)?.title || "未命名卷"} · ${c.title || "未命名章节"}`;
}
function scope(book: Book, query: Query) {
  const current = book.chapters[book.index];
  return book.chapters.filter(
    (c) =>
      query.scope === "book" ||
      (query.scope === "volume" ? c.volume === current.volume : c === current),
  );
}
type Match = {
  chapter: Chapter;
  pos: number;
  start: number;
  end: number;
  line: string;
  marks: readonly Mark[];
  notes: Mark[];
};
export function literalPattern(term: string, exact: boolean) {
  return new RegExp(
    term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    exact ? "gu" : "giu",
  );
}
// Positions are ProseMirror offsets, even when a word straddles styled text or a note.
export function scan(book: Book, schema: Schema, query: Query, rough = false) {
  const token = crypto.randomUUID();
  const snapshot = scope(book, query).map((c) => ({
    c,
    body: rough ? c.rough?.body : c.body,
    volume: c.volume,
    locked: !!c.sealed,
    label: chapterLabel(book, c),
  }));
  const hits: Match[] = [];
  const docs = new Map<Chapter, Node>();
  const regex = literalPattern(query.term, query.exact);
  // Reject a plain-text miss before hydrating a ProseMirror document.
  const contains = new RegExp(regex.source, query.exact ? "u" : "iu");
  if (query.term && !/[\r\n]/.test(query.term))
    for (const { c, body } of snapshot) {
      if (!body) continue;
      if (
        body.type === "doc" &&
        body.content?.every(
          (block) =>
            block.type === "paragraph" &&
            (!block.content?.length ||
              (block.content.length === 1 &&
                block.content[0].type === "text" &&
                typeof block.content[0].text === "string" &&
                !contains.test(block.content[0].text))),
        )
      )
        continue;
      const doc = schema.nodeFromJSON(body);
      doc.forEach((block, pos) => {
        const line = block.textBetween(0, block.content.size, "", "\n");
        for (const m of line.matchAll(regex)) {
          const start = m.index,
            end = start + m[0].length;
          const marks = block.childAfter(start).node?.marks ?? [];
          const notes: Mark[] = [];
          block.nodesBetween(start, end, (node) => {
            for (const mark of node.marks)
              if (
                mark.type.name === "note" &&
                !notes.some((prev) => prev.eq(mark))
              )
                notes.push(mark);
          });
          hits.push({ chapter: c, pos, start, end, line, marks, notes });
          docs.set(c, doc);
        }
      });
    }
  function valid() {
    const current = scope(book, query);
    return (
      current.length === snapshot.length &&
      snapshot.every(
        ({ c, body, volume, label, locked }, i) =>
          c === current[i] &&
          (rough ? c.rough?.body : c.body) === body &&
          !!c.sealed === locked &&
          c.volume === volume &&
          chapterLabel(book, c) === label,
      )
    );
  }
  function page(n = 0): SearchView {
    const page = Math.max(
      0,
      Math.min(Math.floor(n), Math.ceil(hits.length / pageSize) - 1),
    );
    const rows = hits
      .slice(page * pageSize, (page + 1) * pageSize)
      .map(({ chapter, start, end, line, notes }) => ({
        label: chapterLabel(book, chapter),
        before:
          (start > 35 ? "…" : "") + line.slice(Math.max(0, start - 35), start),
        hit: line.slice(start, end),
        after: line.slice(end, end + 35) + (end + 35 < line.length ? "…" : ""),
        note: !!notes.length,
        locked: !!chapter.sealed,
      }));
    return {
      rough,
      query,
      token,
      total: hits.length,
      locked: hits.filter((h) => h.chapter.sealed).length,
      chapters: docs.size,
      page,
      rows,
    };
  }
  function replace(value: string, indices: Set<number>, only: boolean) {
    const updates = new Map<Chapter, Map<number, Match[]>>();
    let count = 0;
    hits.forEach((hit, i) => {
      if (
        hit.chapter.sealed ||
        indices.has(i) !== only ||
        hit.line.slice(hit.start, hit.end) === value
      )
        return;
      if (hit.notes.length > 1)
        throw Error("有匹配项跨越多条批注，请取消勾选该项后再替换。");
      const blocks = updates.get(hit.chapter) ?? new Map<number, Match[]>();
      const group = blocks.get(hit.pos) ?? [];
      group.push(hit);
      blocks.set(hit.pos, group);
      updates.set(hit.chapter, blocks);
      count++;
    });
    if (!count) throw Error("所选内容没有变化。");
    const chapters = book.chapters.map((c) => {
      const blocks = updates.get(c);
      if (!blocks) return c;
      const doc = docs.get(c)!;
      const children: Node[] = [];
      doc.forEach((block, pos) => {
        const group = blocks.get(pos);
        if (!group) {
          children.push(block);
          return;
        }
        let cursor = 0;
        const pieces: Node[] = [];
        for (const { start, end, marks, notes } of group) {
          pieces.push(...block.content.cut(cursor, start).content);
          if (value)
            pieces.push(schema.text(value, notes[0]?.addToSet(marks) ?? marks));
          cursor = end;
        }
        pieces.push(...block.content.cut(cursor).content);
        children.push(block.copy(Fragment.fromArray(pieces)));
      });
      const changed = doc.copy(Fragment.fromArray(children));
      changed.check();
      const manuscript = {
        body: changed.toJSON(),
        text: getText(changed, {
          blockSeparator: "\n",
          textSerializers: getTextSerializersFromSchema(schema),
        }),
      };
      return rough ? { ...c, rough: manuscript } : { ...c, ...manuscript };
    });
    return { chapters, count };
  }
  return { query, rough, token, hits, valid, page, replace };
}
