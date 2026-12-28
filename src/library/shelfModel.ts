import type { Book } from "./shelf";
import { bookWords, localDay } from "../editor/counts";
import {
  dayDate,
  monthDates,
  startWriting,
  summarize,
  type Scope,
} from "../editor/writingStats";

export type BookPage = "home" | "recent" | "favorites" | "archive";
export type ShelfPage =
  | BookPage
  | "author"
  | "fishing"
  | "room"
  | "town"
  | "press"
  | "serial"
  | "stats"
  | "manage"
  | "resources"
  | "models"
  | "prompts"
  | "personas"
  | "imports"
  | "backups"
  | "settings";
export type ShelfPrefs = {
  author: boolean;
  notifyBadges: boolean;
  collapsed: boolean;
  list: boolean;
  summary: boolean;
  home: Exclude<BookPage, "archive">;
  sort: "original" | "time" | "name" | "length";
  favorites: string[];
};
export const shelfKey = "loreweaver.shelf.v1";
export const defaultShelf: ShelfPrefs = {
  author: true,
  notifyBadges: true,
  collapsed: false,
  list: false,
  summary: true,
  home: "home",
  sort: "original",
  favorites: [],
};
export function parseShelf(text: string | null): ShelfPrefs {
  try {
    const p = JSON.parse(text ?? "null");
    if (!p || typeof p !== "object") return defaultShelf;
    return {
      author: p.author !== false,
      notifyBadges: p.notifyBadges !== false,
      collapsed: p.collapsed === true,
      list: p.list === true,
      summary: p.summary !== false,
      home: ["home", "recent", "favorites"].includes(p.home) ? p.home : "home",
      sort: ["original", "time", "name", "length"].includes(p.sort)
        ? p.sort
        : "original",
      favorites: Array.isArray(p.favorites)
        ? Array.from(
            new Set<string>(
              p.favorites.filter((id: unknown) => typeof id === "string"),
            ),
          )
        : [],
    };
  } catch {
    return defaultShelf;
  }
}
export function lastWriting(b: Book) {
  if (b.broken) return 0;
  let at = Number.isSafeInteger(b.lastWrittenAt) ? b.lastWrittenAt! : 0;
  for (const [key, day] of Object.entries(b.writing?.days ?? {}))
    if (day.body || day.rough) {
      const date = dayDate(key);
      date.setHours(0, 0, 0, 0);
      at = Math.max(at, date.getTime());
    }
  if (!b.writing)
    for (const [rough, v] of [
      [false, b.daily],
      [true, b.roughDaily],
    ] as const)
      if (v?.date && v.baseline !== bookWords(b, rough)) {
        const date = dayDate(v.date);
        if (Number.isFinite(date.getTime())) at = Math.max(at, date.getTime());
      }
  return at;
}
export function shelfBooks(books: Book[], page: BookPage, prefs: ShelfPrefs) {
  const favorites = new Set(prefs.favorites);
  const current = books.filter((b) =>
    page === "archive"
      ? b.archived
      : !b.archived &&
        (page === "home" ||
          (page === "favorites" ? favorites.has(b.id) : !!lastWriting(b))),
  );
  const sort = page === "recent" ? "time" : prefs.sort;
  if (sort === "name")
    current.sort((a, b) =>
      (a.title ?? "").localeCompare(b.title ?? "", "zh-CN", { numeric: true }),
    );
  if (sort === "time" || sort === "length") {
    const values = new Map(
      current.map((b) => [
        b.id,
        b.broken ? 0 : sort === "time" ? lastWriting(b) : bookWords(b),
      ]),
    );
    current.sort((a, b) => values.get(b.id)! - values.get(a.id)!);
  }
  return current;
}
// Count a date once for the whole shelf, even if several books were edited that day.
export function shelfReport(books: Book[], month: Date, scope: Scope) {
  const dates = monthDates(month).map((d) => localDay(d));
  const daily = dates.map((date) => ({ date, net: 0, active: false }));
  const rows = books
    .filter((b) => !b.broken)
    .map((b) => {
      const log = b.writing ?? startWriting({ ...b });
      const entries = dates.map((date, i) => {
        const day = log.days[date];
        if (day) {
          const v = summarize([day], scope);
          daily[i].net += v.net;
          if (v.days) daily[i].active = true;
        }
        return day;
      });
      return { book: b, ...summarize(entries, scope) };
    });
  const sum = (key: "ms" | "net" | "added" | "removed" | "finalized") =>
    rows.reduce((n, r) => n + r[key], 0);
  return {
    daily,
    rows,
    net: sum("net"),
    ms: sum("ms"),
    added: sum("added"),
    removed: sum("removed"),
    finalized: sum("finalized"),
    days: daily.filter((d) => d.active).length,
  };
}
export function collectMaterials(books: Book[]) {
  const kinds = { world: "世界观", people: "人物", ideas: "随笔" } as const;
  return books
    .filter((b) => !b.broken)
    .flatMap((book) =>
      (Object.keys(kinds) as (keyof typeof kinds)[]).flatMap((kind) => {
        const legacy = book.tools?.[kind];
        const entries =
          book.collections?.[kind] ??
          (legacy
            ? [{ id: kind, title: "旧版" + kinds[kind], content: legacy }]
            : []);
        return entries.map((e) => ({
          id: JSON.stringify([book.id, kind, e.id]),
          book,
          kind: kinds[kind],
          title: e.title,
          content: e.content,
        }));
      }),
    );
}
