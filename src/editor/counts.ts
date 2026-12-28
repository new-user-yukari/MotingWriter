import { useEffect, useState } from "react";
import type { Book, Chapter, Manuscript } from "../library/shelf";

export const count = (text: string) => text.replace(/\s/g, "").length;
// Only rescan changed chapters while the author types. Never serialize this cache.
const lengths = new WeakMap<Manuscript, { text: string; words: number }>();
export function chapterWords(c: Chapter, rough = false) {
  const chapter = rough ? c.rough : c;
  if (!chapter) return 0;
  const cached = lengths.get(chapter);
  if (cached && cached.text === chapter.text) return cached.words;
  const words = count(chapter.text);
  lengths.set(chapter, { text: chapter.text, words });
  return words;
}
export function bookWords(book: Book, rough = false) {
  return book.chapters.reduce((sum, c) => sum + chapterWords(c, rough), 0);
}
export function localDay(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");
}
export function useDayRollover() {
  const [day, setDay] = useState(() => localDay());
  useEffect(() => {
    const check = () => setDay(localDay());
    const timer = setInterval(check, 1000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);
  return day;
}
