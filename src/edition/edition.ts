export const readerLookKey = "loreweaver.reader.appearance";
import type { Book, Chapter } from "../library/shelf";
import type { Schema } from "@tiptap/pm/model";
import { readMarks } from "../editor/notesData";

export type ReadingRange = {
  picked?: string[];
  scope: "book" | "volume" | "range" | "chapter";
  volume: string;
  first: string;
  last: string;
  rough: boolean;
  finals: boolean;
};
export const formats = {
  txt: "纯文本 TXT",
  md: "Markdown",
  html: "网页 HTML",
  docx: "Word 文档",
  epub: "EPUB 电子书",
} as const;
export type FileFormat = keyof typeof formats;
export type OutputSettings = {
  format: FileFormat;
  split: boolean;
  headings: boolean;
  volumes: boolean;
  notes: boolean;
};
export const initialOutput: OutputSettings = {
  format: "txt",
  split: false,
  headings: true,
  volumes: true,
  notes: false,
};
export type PublishedChapter = {
  title: string;
  volume: string;
  newVolume: boolean;
  text: string;
  notes: string[];
};
export type Publication = {
  title: string;
  rough: boolean;
  settings: OutputSettings;
  chapters: PublishedChapter[];
};
export function initialRange(book: Book, rough: boolean): ReadingRange {
  const current = book.chapters[book.index];
  return {
    scope: "book",
    rough,
    finals: false,
    volume: current.volume ?? "",
    first: current.id!,
    last: book.chapters.at(-1)!.id!,
  };
}
export function selectChapters(b: Book, r: ReadingRange) {
  const start = b.chapters.findIndex((c) => c.id === r.first),
    end = b.chapters.findIndex((c) => c.id === r.last);
  const chosen =
    r.scope === "chapter"
      ? b.chapters.filter((c) => c.id === r.first)
      : r.scope === "volume"
        ? b.chapters.filter((c) => c.volume === r.volume)
        : r.scope === "range"
          ? start >= 0 && end >= start
            ? b.chapters.slice(start, end + 1)
            : []
          : b.chapters;
  const ids = r.picked ? new Set(r.picked) : undefined;
  return chosen.filter(
    (c) => (!ids || ids.has(c.id!)) && (!r.finals || c.stage === "已定稿"),
  );
}
export function manuscript(c: Chapter, rough: boolean) {
  return rough ? c.rough : c;
}
export function rangeInfo(book: Book, range: ReadingRange) {
  const selected = selectChapters(book, range);
  let words = 0,
    empty = 0;
  for (const c of selected) {
    const text = manuscript(c, range.rough)?.text ?? "";
    const n = text.replace(/\s/g, "").length;
    words += n;
    if (!n) empty++;
  }
  return { selected, words, empty };
}
// Only selected manuscript text and explicitly requested annotations cross the export bridge.
export function publication(
  book: Book,
  range: ReadingRange,
  settings: OutputSettings,
  schema: Schema,
): Publication {
  const list = selectChapters(book, range);
  if (!list.length) throw Error("请先选择有效的章节范围。");
  const volumes = new Map(book.volumes?.map((v) => [v.id, v.title]));
  return {
    title: book.title || "未命名作品",
    rough: range.rough,
    settings,
    chapters: list.map((c, i) => {
      const ms = manuscript(c, range.rough),
        notes: string[] = [];
      if (settings.notes && ms) {
        const doc = schema.nodeFromJSON(ms.body);
        for (const n of readMarks(doc)) {
          const excerpt = doc.textBetween(n.from, n.to, "\n", "\n");
          notes.push(
            `【${n.kind ?? "批注"}${n.done ? " · 已处理" : ""}】「${excerpt}」${n.memo ? "　" + n.memo : ""}`,
          );
        }
      }
      return {
        title: settings.headings ? c.title || "未命名章节" : "",
        volume: settings.volumes
          ? volumes.get(c.volume ?? "") || "未命名卷"
          : "",
        newVolume: !i || list[i - 1].volume !== c.volume,
        text: ms?.text ?? "",
        notes,
      };
    }),
  };
}
export function validPublication(item: Publication) {
  const s = item?.settings;
  return (
    !!s &&
    typeof s.format === "string" &&
    Object.hasOwn(formats, s.format) &&
    [item.rough, s.split, s.headings, s.volumes, s.notes].every(
      (x) => typeof x === "boolean",
    ) &&
    typeof item.title === "string" &&
    Array.isArray(item.chapters) &&
    !!item.chapters.length &&
    item.chapters.every(
      (c) =>
        c &&
        typeof c.newVolume === "boolean" &&
        [c.title, c.volume, c.text].every((v) => typeof v === "string") &&
        Array.isArray(c.notes) &&
        c.notes.every((n) => typeof n === "string") &&
        (s.notes || !c.notes.length),
    )
  );
}
export type ReadingSpot = {
  chapter: string;
  paragraph: number;
  fraction: number;
};
export type ReadingPrefs = {
  font: string;
  size: number;
  line: number;
  theme: "纸白" | "暖黄" | "夜间";
  notes: boolean;
};
export const readingFonts = ["宋体", "微软雅黑", "楷体", "仿宋"];
export const readerDefault: ReadingPrefs = {
  font: "宋体",
  size: 21,
  line: 1.95,
  theme: "纸白",
  notes: true,
};
export function readAppearance(raw: string | null): ReadingPrefs {
  try {
    const x = JSON.parse(raw ?? "null");
    if (
      x &&
      readingFonts.includes(x.font) &&
      Number.isInteger(x.size) &&
      x.size >= 14 &&
      x.size <= 36 &&
      Number.isFinite(x.line) &&
      x.line >= 1.25 &&
      x.line <= 3 &&
      ["纸白", "暖黄", "夜间"].includes(x.theme) &&
      typeof x.notes === "boolean"
    )
      return x;
  } catch {}
  return readerDefault;
}
export function progressKey(bookId: string, range: ReadingRange) {
  return (
    "loreweaver.read." +
    JSON.stringify([
      bookId,
      range.rough,
      range.scope,
      range.scope === "volume"
        ? range.volume
        : range.scope === "range"
          ? [range.first, range.last]
          : range.scope === "chapter"
            ? range.first
            : null,
      range.finals,
    ])
  );
}
export function restoreSpot(
  raw: string | null,
  chapters: Chapter[],
): ReadingSpot | undefined {
  try {
    const spot = JSON.parse(raw ?? "null");
    if (
      spot &&
      chapters.some((c) => c.id === spot.chapter) &&
      Number.isSafeInteger(spot.paragraph) &&
      spot.paragraph >= -1 &&
      Number.isFinite(spot.fraction) &&
      spot.fraction >= 0 &&
      spot.fraction <= 1
    )
      return spot;
  } catch {}
}
