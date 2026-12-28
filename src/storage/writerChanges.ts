import type { Book, Chapter } from "../library/shelf";

// Changes are cumulative since the last full save. Replacing the journal is
// atomic and doesn't depend on replaying a chain of individual transactions.
export type BookDelta = {
  version: 1;
  id: string;
  count: number;
  index: number;
  writing: Book["writing"];
  lastWrittenAt?: number;
  chapters: { index: number; chapter: Chapter }[];
};
export const maxDeltaChapters = 32;
export const maxDeltaChars = 2 * 1024 * 1024;
export class WriterChanges {
  private full: boolean;
  private touched = new Set<Chapter>();
  constructor(book: Book) {
    // prepare() may populate previously missing volume and chapter identifiers.
    const known = new Set(book.volumes?.map((v) => v.id));
    this.full =
      !known.size ||
      book.chapters.some((c) => !c.id || !c.volume || !known.has(c.volume));
  }
  edit(chapter: Chapter) {
    this.touched.add(chapter);
  }
  requireFull() {
    this.full = true;
  }
  checkpoint() {
    this.touched.clear();
    this.full = false;
  }
  encode(book: Book) {
    if (this.full || this.touched.size > maxDeltaChapters || !book.writing)
      return;
    const chapters: BookDelta["chapters"] = [];
    for (const chapter of this.touched) {
      const index = book.chapters.indexOf(chapter);
      if (index < 0 || !chapter.id) return;
      chapters.push({ index, chapter });
    }
    const payload = JSON.stringify({
      version: 1,
      id: book.id,
      count: book.chapters.length,
      index: book.index,
      writing: book.writing,
      lastWrittenAt: book.lastWrittenAt,
      chapters,
    } satisfies BookDelta);
    return payload.length <= maxDeltaChars ? payload : undefined;
  }
}
