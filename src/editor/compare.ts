import type { Book, Chapter } from "../library/shelf";
export const sources = {
  pair: "粗稿与正文",
  outline: "本章细纲",
  previous: "上一章",
  chapter: "指定章节",
  history: "历史版本",
  draft: "AI 草稿",
} as const;
export type CompareSource = keyof typeof sources;
export function validSource(value: string | null): CompareSource {
  return value && Object.hasOwn(sources, value)
    ? (value as CompareSource)
    : "pair";
}
export function comparisonChapter(
  book: Book,
  source: CompareSource,
  pin: string,
): Chapter | undefined {
  const current = book.chapters[book.index];
  if (source === "previous") return book.chapters[book.index - 1];
  if (source === "chapter")
    return book.chapters.find((c) => c.id === pin && c !== current);
  return current;
}
export function preferredPin(book: Book) {
  return (
    (book.chapters[book.index - 1] ?? book.chapters[book.index + 1])?.id ?? ""
  );
}
export function splitRatio(percent: number) {
  return Number.isFinite(percent)
    ? Math.max(27, Math.min(73, Math.round(percent)))
    : 50;
}
export function historicalChapter(book: Book | null, id: string) {
  return book?.chapters?.find((c) => c.id === id);
}
