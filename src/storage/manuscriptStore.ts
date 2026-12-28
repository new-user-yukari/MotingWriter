import { validRevisionDesk } from "../revision/reviewDesk";
import fs from "node:fs";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { bookId, validChapter } from "./archive";
import { validWriting } from "../editor/writingStats";
import {
  maxDeltaChapters,
  maxDeltaChars,
  type BookDelta,
} from "./writerChanges";
import type { Book } from "../library/shelf";

function checksum(raw: string) {
  return createHash("sha256").update(raw).digest("hex");
}
function revision(file: string) {
  const stat = fs.lstatSync(file, { bigint: true });
  if (!stat.isFile()) throw Error("书稿路径无效。");
  return `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.birthtimeNs}`;
}
function parseDelta(id: string, raw: string): BookDelta {
  if (typeof raw !== "string" || raw.length > maxDeltaChars)
    throw Error("增量过大。");
  const d: BookDelta = JSON.parse(raw);
  if (
    d?.version !== 1 ||
    d.id !== id ||
    !Number.isSafeInteger(d.count) ||
    !Number.isSafeInteger(d.index) ||
    d.index < 0 ||
    d.index >= d.count ||
    !d.writing ||
    !validWriting(d.writing) ||
    (d.lastWrittenAt !== undefined &&
      (!Number.isSafeInteger(d.lastWrittenAt) || d.lastWrittenAt < 0)) ||
    !Array.isArray(d.chapters) ||
    d.chapters.length > maxDeltaChapters
  )
    throw Error("增量记录无效。");
  const seen = new Set<number>();
  for (const row of d.chapters) {
    if (
      !Number.isSafeInteger(row?.index) ||
      row.index < 0 ||
      row.index >= d.count ||
      seen.has(row.index) ||
      !validChapter(row.chapter) ||
      typeof row.chapter.id !== "string" ||
      !row.chapter.id ||
      typeof row.chapter.title !== "string"
    )
      throw Error("增量章节无效。");
    seen.add(row.index);
  }
  return d;
}
function atomic(file: string, data: string) {
  const tmp = file + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(tmp, data, { flag: "wx", flush: true });
    fs.renameSync(tmp, file);
  } catch (error) {
    try {
      fs.unlinkSync(tmp);
    } catch {}
    throw error;
  }
}
export function manuscriptStore(dir: string) {
  const base = (id: string) => {
    if (typeof id !== "string" || !bookId.test(id))
      throw Error("无效的作品编号。");
    return path.join(dir, id + ".json");
  };
  const journal = (id: string) => base(id) + ".pending";
  function discard(id: string) {
    try {
      fs.unlinkSync(journal(id));
    } catch {
      /* New base identity also invalidates a stale journal. */
    }
  }
  function save(id: string, data: string) {
    const file = base(id);
    atomic(file, data);
    discard(id);
  }
  function patch(id: string, raw: string) {
    parseDelta(id, raw);
    const stamp = revision(base(id));
    atomic(journal(id), stamp + " " + checksum(raw) + "\n" + raw);
  }
  // No partial JSON is ever used as a complete manuscript. Materialize before
  // an external snapshot, when reopening after a crash, or on a shelf read.
  function merge(id: string) {
    const file = base(id),
      pending = journal(id);
    const stat = fs.lstatSync(pending, { throwIfNoEntry: false });
    if (!stat) return false;
    if (!stat.isFile() || stat.size > maxDeltaChars * 4 + 256)
      throw Error("待合并文件无效。");
    const data = fs.readFileSync(pending, "utf8"),
      end = data.indexOf("\n");
    const [stamp, hash] = data.slice(0, end).split(" ");
    const raw = data.slice(end + 1);
    if (end < 1 || checksum(raw) !== hash) throw Error("增量内容校验失败。");
    if (stamp !== revision(file)) throw Error("书稿文件已变化，未自动覆盖。");
    const d = parseDelta(id, raw);
    const book: Book = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      (book.id && book.id !== id) ||
      !Array.isArray(book.chapters) ||
      book.chapters.length !== d.count ||
      !validRevisionDesk(book.revisionDesk) ||
      !book.chapters.every(validChapter)
    )
      throw Error("原书稿无法验证。");
    for (const { index, chapter } of d.chapters) {
      if (
        book.chapters[index].id !== chapter.id ||
        book.chapters[index].volume !== chapter.volume
      )
        throw Error("章节顺序已改变。");
      book.chapters[index] = chapter;
    }
    book.index = d.index;
    book.writing = d.writing;
    delete book.daily;
    delete book.roughDaily;
    if (d.lastWrittenAt !== undefined) book.lastWrittenAt = d.lastWrittenAt;
    if (revision(file) !== stamp) throw Error("原文件已改变。");
    save(id, JSON.stringify(book));
    return true;
  }
  function recover() {
    const warnings: string[] = [];
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith(".json.pending")) continue;
      const id = name.slice(0, -".json.pending".length);
      if (!bookId.test(id)) continue;
      try {
        merge(id);
      } catch (error) {
        const source = journal(id),
          conflict = source + "." + randomUUID() + ".conflict";
        // A valid journal must survive temporary write failures. Keep the book
        // unavailable until a retry can safely merge its latest edits.
        if ((error as NodeJS.ErrnoException).code)
          throw Error(
            `无法合并上次自动保存的书稿，请检查磁盘空间或文件占用后重试。${source}`,
          );
        fs.renameSync(source, conflict);
        warnings.push(
          `上次自动保存与原书稿不一致，已保留待核对文件 ${conflict}`,
        );
      }
    }
    return warnings.join("\n");
  }
  return { save, patch, merge, recover };
}
