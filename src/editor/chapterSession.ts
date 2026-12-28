import type { Book } from "../library/shelf";

export type Place = {
  id: string;
  rough: boolean;
  from: number;
  to: number;
  top: number;
};
export type ChapterTab = {
  id: string;
  pinned: boolean;
  preview: boolean;
  rough: boolean;
};
export type OpenKind =
  "preview" | "keep" | "pin" | "tab" | "jump" | "structure" | "travel";
export type CloseKind = "one" | "others" | "right";
const locKey = (p: Pick<Place, "id" | "rough">) =>
  `${p.rough ? "r" : "b"}:${p.id}`;
const same = (a: Place, b: Place) =>
  a.id === b.id &&
  a.rough === b.rough &&
  a.from === b.from &&
  a.to === b.to &&
  Math.abs(a.top - b.top) < 2;
const clean = (p: Place) =>
  !!p &&
  typeof p.id === "string" &&
  typeof p.rough === "boolean" &&
  Number.isSafeInteger(p.from) &&
  p.from >= 1 &&
  Number.isSafeInteger(p.to) &&
  p.to >= p.from &&
  Number.isFinite(p.top) &&
  p.top >= 0;
function push(list: Place[], p: Place) {
  if (!list.length || !same(list.at(-1)!, p)) list.push(p);
  if (list.length > 100) list.shift();
}
// This state is local to one writer and contains no manuscript text or Tiptap objects.
export class ChapterSession {
  tabs: ChapterTab[] = [];
  positions = new Map<string, Place>();
  previous: Place[] = [];
  next: Place[] = [];
  last?: Place;
  restore?: Place;
  constructor(book: Book, raw?: string | null) {
    try {
      const saved = JSON.parse(raw ?? "null");
      if (saved?.version === 1 && Array.isArray(saved.tabs)) {
        let preview = false;
        for (const t of saved.tabs) {
          if (!t || typeof t.id !== "string" || this.tab(t.id)) continue;
          const temporary: boolean =
            !preview && t.preview === true && !t.pinned;
          preview ||= temporary;
          this.tabs.push({
            id: t.id,
            pinned: t.pinned === true,
            preview: temporary,
            rough: false,
          });
        }
        if (Array.isArray(saved.positions))
          for (const p of saved.positions.slice(-300))
            if (clean(p)) this.remember(p);
        if (clean(saved.last)) this.last = saved.last;
      }
    } catch {
      /* A damaged local layout must not stop the book from opening. */
    }
    this.reconcile(book);
  }
  tab(id: string) {
    return this.tabs.find((t) => t.id === id);
  }
  reconcile(book: Book) {
    const ids = new Set(book.chapters.map((c) => c.id));
    this.tabs = this.tabs.filter((t) => ids.has(t.id));
    this.previous = this.previous.filter((p) => ids.has(p.id));
    this.next = this.next.filter((p) => ids.has(p.id));
    for (const [k, p] of this.positions)
      if (!ids.has(p.id)) this.positions.delete(k);
    if (this.last && !ids.has(this.last.id)) this.last = undefined;
    const current = book.chapters[book.index]?.id;
    if (current && !this.tab(current)) this.open(current, "keep", false);
  }
  serialize() {
    return JSON.stringify({
      version: 1,
      tabs: this.tabs.map(({ id, pinned, preview }) => ({
        id,
        pinned,
        preview,
      })),
      positions: [...this.positions.values()].slice(-300),
      last: this.last,
    });
  }
  remember(p: Place) {
    const key = locKey(p);
    this.positions.delete(key);
    this.positions.set(key, p);
  }
  place(id: string, rough: boolean) {
    return this.positions.get(locKey({ id, rough }));
  }
  open(id: string, kind: OpenKind, rough: boolean) {
    let t = this.tab(id);
    if (!t) {
      const preview =
        kind === "preview" || kind === "jump" || kind === "travel";
      t = { id, pinned: false, preview, rough };
      const slot = preview ? this.tabs.findIndex((t) => t.preview) : -1;
      if (slot < 0) this.tabs.push(t);
      else this.tabs[slot] = t;
    }
    if (kind === "keep" || kind === "pin") t.preview = false;
    if (kind === "pin") t.pinned = true;
    t.rough = rough;
  }
  pin(id: string) {
    const t = this.tab(id);
    if (t) {
      t.pinned = !t.pinned;
      t.preview = false;
    }
  }
  retain(id: string) {
    const t = this.tab(id);
    if (t) t.preview = false;
  }
  move(id: string, target: string, after: boolean) {
    const t = this.tab(id);
    if (!t || id === target || !this.tab(target)) return;
    this.tabs = this.tabs.filter((t) => t.id !== id);
    this.tabs.splice(
      this.tabs.findIndex((t) => t.id === target) + Number(after),
      0,
      t,
    );
    t.preview = false;
  }
  close(id: string, how: CloseKind, current: string) {
    const at = this.tabs.findIndex((t) => t.id === id);
    if (at < 0) return current;
    const kept = this.tabs.filter(
      (t, i) =>
        t.pinned ||
        (how === "one" ? i !== at : how === "others" ? i === at : i <= at),
    );
    if (!kept.length) return current;
    this.tabs = kept;
    return this.tab(current)
      ? current
      : how === "one"
        ? kept[Math.min(at, kept.length - 1)].id
        : id;
  }
  record(p: Place) {
    this.remember(p);
    push(this.previous, p);
    this.next = [];
  }
  travel(direction: "previous" | "next", current: Place) {
    const stack = this[direction];
    while (stack.length) {
      const dest = stack.pop()!;
      if (same(current, dest)) continue;
      this.remember(current);
      push(direction === "previous" ? this.next : this.previous, current);
      return dest;
    }
  }
}
export function loadSession(book: Book) {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem("chapterTabs:" + book.id);
  } catch {}
  return new ChapterSession(book, raw);
}
export function chapterMatches(book: Book, query: string) {
  const q = query.normalize("NFKC").trim().toLowerCase();
  const n = /^#?([0-9]+)$/.exec(q);
  const terms = q.split(/\s+/);
  const names = new Map(book.volumes?.map((v) => [v.id, v.title]));
  return book.chapters.flatMap((c, index) => {
    const title = c.title || "未命名章节",
      volume = names.get(c.volume ?? "") || "未命名卷";
    const haystack = (volume + " " + title).normalize("NFKC").toLowerCase();
    return (
      n ? index + 1 === Number(n[1]) : terms.every((t) => haystack.includes(t))
    )
      ? [{ index, title, volume, id: c.id! }]
      : [];
  });
}
