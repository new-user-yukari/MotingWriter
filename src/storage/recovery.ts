import { chapterWords } from "../editor/counts";
import type { Book, Chapter } from "../library/shelf";
import { chapterLabel } from "../editor/search";
import type { Deleted, HistoryView, RevisionAction } from "../revision/revisions";
import { collectionsFor } from "../tools/toolData";

function missingChapters(book: Book, old: Book | null) {
  const live = new Set(book.chapters.map((c) => c.id)),
    removed = new Set(Array.isArray(old?.removedIds) ? old.removedIds : []);
  return (
    old?.chapters.filter((c) => removed.has(c.id!) && !live.has(c.id)) ?? []
  );
}
function missing(book: Book, { kind, id }: Deleted, key: string) {
  if (kind === "batch")
    return !!missingChapters(book, window.desk.version(book.id, key)).length;
  if (kind === "volume" || kind === "empty")
    return !book.volumes!.some((v) => v.id === id);
  if (kind === "chapter") return !book.chapters.some((c) => c.id === id);
  return !collectionsFor(book)[kind].some((e) => e.id === id);
}
export function preview(
  book: Book,
  recycle = false,
  key?: string,
  chapterId?: string,
): HistoryView {
  const versions = window.desk.versions(book.id);
  if (!versions) return { list: [], recycle, error: "无法读取版本目录。" };
  const seen = new Set<string>();
  const list = versions.filter((v) => {
    if (!recycle) return true;
    const t = v.target;
    if (!t || seen.has(t.id) || !missing(book, t, v.key)) return false;
    seen.add(t.id);
    return true;
  });
  const chosen = list.find((v) => v.key === key) ?? list[0];
  if (!chosen) return { list, recycle };
  const state: HistoryView = { list, recycle, key: chosen.key };
  const old = window.desk.version(book.id, chosen.key);
  if (!old) return { ...state, error: "无法读取这个版本，请选择其他备份。" };
  const target = recycle ? chosen.target : undefined;
  let chapters = old.chapters;
  if (target) {
    const { kind, id } = target;
    if (kind === "batch") chapters = missingChapters(book, old);
    else if (kind === "chapter") chapters = chapters.filter((c) => c.id === id);
    else if (kind === "volume" || kind === "empty")
      chapters = chapters.filter(
        (c) =>
          kind === "volume" &&
          c.volume === id &&
          !book.chapters.some((now) => now.id === c.id),
      );
    else {
      const entry = collectionsFor(old)[kind].find((e) => e.id === id);
      if (!entry) return { ...state, error: "此条目已不可用。" };
      const text = entry.draft ?? entry;
      return { ...state, caption: text.title || "未命名", text: text.content };
    }
  }
  const words = (rough: boolean) =>
    chapters.reduce((n, c) => n + chapterWords(c, rough), 0).toLocaleString();
  const title = target ? target.title || "未命名" : old.title || "未命名小说";
  state.caption = `${title}　${chapters.length} 章 · 正文 ${words(false)} 字 · 粗稿 ${words(true)} 字`;
  const selected =
    chapters.find(
      (c) => c.id === (chapterId ?? book.chapters[book.index].id),
    ) ?? chapters[0];
  return {
    ...state,
    chapters: chapters.map((c) => ({ id: c.id!, label: chapterLabel(old, c) })),
    chapterId: selected?.id,
    text: selected?.text ?? "仅恢复卷目录，现有章节不会移动。",
    roughText: selected?.rough?.text,
  };
}
// Construct the next manuscript separately. The live editor changes only after disk commit.
export function recover(
  book: Book,
  action: Extract<RevisionAction, { type: "restore" }>,
): Book {
  const { mode, key, chapterId } = action;
  const old = window.desk.version(book.id, key);
  if (!old) throw Error("无法读取这个版本，请选择其他备份。");
  if (mode === "book") {
    delete old.removedIds;
    return old;
  }
  const next: Book = {
    ...book,
    chapters: [...book.chapters],
    volumes: [...book.volumes!],
    tools: { ...book.tools },
  };
  if (mode === "rough") {
    const rough = old.chapters.find((c) => c.id === chapterId)?.rough;
    const index = next.chapters.findIndex((c) => c.id === chapterId);
    if (index < 0 || !rough) throw Error("找不到对应章节或粗稿。");
    next.chapters[index] = { ...next.chapters[index], rough };
    next.index = index;
    return next;
  }
  const target =
    mode === "recycle"
      ? window.desk.versions(book.id)?.find((v) => v.key === key)?.target
      : undefined;
  if (mode === "recycle" && (!target || !missing(book, target, key)))
    throw Error("此项目已恢复或不再可用。");
  function outline(id: string) {
    const k = "outline-" + id;
    if (old!.tools?.[k] === undefined) delete next.tools![k];
    else next.tools![k] = old!.tools[k];
  }
  function ensureVolume(id: string) {
    if (next.volumes!.some((v) => v.id === id)) return;
    const pos = old!.volumes!.findIndex((v) => v.id === id);
    if (pos < 0) throw Error("找不到原卷。");
    next.volumes!.splice(pos, 0, old!.volumes![pos]);
    outline(id);
  }
  function insert(chapter: Chapter) {
    const pos = next.chapters.findIndex((c) => c.id === chapter.id);
    if (pos !== -1) {
      next.chapters[pos] = { ...chapter, volume: next.chapters[pos].volume };
    } else {
      ensureVolume(chapter.volume!);
      const i = old!.chapters
        .filter((c) => c.volume === chapter.volume)
        .indexOf(chapter);
      next.chapters = next.volumes!.flatMap((v) => {
        const group = next.chapters.filter((c) => c.volume === v.id);
        if (v.id === chapter.volume) group.splice(i, 0, chapter);
        return group;
      });
    }
    outline(chapter.id!);
  }
  let focus = book.chapters[book.index].id;
  if (target && target.kind !== "chapter") {
    const { kind, id } = target;
    if (kind === "batch") {
      const lost = missingChapters(book, old);
      lost.forEach(insert);
      focus = lost[0]?.id ?? focus;
    } else if (kind === "empty" || kind === "volume") {
      ensureVolume(id);
      const lost = old.chapters.filter(
        (c) =>
          kind === "volume" &&
          c.volume === id &&
          !next.chapters.some((now) => now.id === c.id),
      );
      lost.forEach(insert);
      focus = lost[0]?.id ?? focus;
    } else {
      const entry = collectionsFor(old)[kind].find((e) => e.id === id);
      if (!entry) throw Error("找不到原条目。");
      const collections = collectionsFor(book);
      next.collections = {
        ...collections,
        [kind]: [entry, ...collections[kind]],
      };
    }
  } else {
    const c = old.chapters.find((c) => c.id === (target?.id ?? chapterId));
    if (!c) throw Error("找不到原章节。");
    insert(c);
    focus = c.id;
  }
  next.index = next.chapters.findIndex((c) => c.id === focus);
  return next;
}
