import { getText, getTextSerializersFromSchema } from "@tiptap/core";
import { type Node as Doc, type Schema } from "@tiptap/pm/model";
import { Transform } from "@tiptap/pm/transform";
import { detached } from "../ai/creation/aiEdits";
import { readMarks } from "./notesData";
import { guardChapter, protectExisting } from "./chapterProgress";
import { bookWords, chapterWords, count } from "./counts";
import type { Book, Chapter, Manuscript } from "../library/shelf";
import type { Deleted } from "../revision/revisions";
import { stageWriting } from "./writingStats";

export type ChapterCommand =
  | {
      type: "number";
      start: number;
      chinese: boolean;
      perVolume: boolean;
      skip: boolean;
    }
  | { type: "insert"; before: boolean; title: string }
  | { type: "merge"; title: string }
  | { type: "move"; volume: string; anchor: string; before: boolean }
  | { type: "delete" }
  | {
      type: "split";
      at: number;
      rough: boolean;
      title: string;
      other: boolean;
      outline: "keep" | "move" | "copy";
      follow: boolean;
    }
  | {
      type: "excerpt";
      from: number;
      to: number;
      rough: boolean;
      destination: string;
      front: boolean;
      follow: boolean;
    };
export type ChapterPlan = {
  next: Book;
  summary: string;
  rows: string[];
  warning: string;
  deleted?: Deleted;
  focusRough?: boolean;
};
export type ChapterCommit = (plan: ChapterPlan) => void;
export const blankManuscript = (): Manuscript => ({
  text: "",
  body: { type: "doc", content: [{ type: "paragraph" }] },
});
const prefix =
  /^\s*第\s*(?:[0-9０-９]+(?:[.．][0-9０-９]+)?|[零〇一二三四五六七八九十百千万两]+)\s*章/;
const special =
  /^(?:序章|序幕|序言|楔子|前言|引子|番外|外传|间章|尾声|终章|后记|附录)/;
export function chineseNumber(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 99999)
    throw Error("编号需在 1 到 99999 之间。");
  const digits = "零一二三四五六七八九";
  let result = "",
    zero = false;
  for (let i = 4; i >= 0; i--) {
    const v = Math.floor(n / 10 ** i) % 10;
    if (!v) {
      if (result) zero = true;
      continue;
    }
    if (zero) result += "零";
    if (v !== 1 || i !== 1 || result) result += digits[v];
    result += ["", "十", "百", "千", "万"][i];
    zero = false;
  }
  return result;
}
export function numbered(title: string, n: number, chinese: boolean) {
  if (!Number.isInteger(n) || n < 1 || n > 99999)
    throw Error("编号需在 1 到 99999 之间。");
  const header = `第${chinese ? chineseNumber(n) : n}章`;
  return prefix.test(title)
    ? title.replace(prefix, header)
    : header + (title.trim() ? "　" + title.trim() : "");
}
function docOf(ms: Manuscript | undefined, schema: Schema) {
  const doc = schema.nodeFromJSON((ms ?? blankManuscript()).body);
  doc.check();
  return doc;
}
function manuscript(doc: Doc): Manuscript {
  doc.check();
  return {
    text: getText(doc, {
      blockSeparator: "\n",
      textSerializers: getTextSerializersFromSchema(doc.type.schema),
    }),
    body: doc.toJSON(),
  };
}
function edges(doc: Doc, from: number, to: number) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < from ||
    to > doc.content.size
  )
    throw Error("选区位置已改变，请重新选择。");
  const marks = readMarks(doc);
  for (const pos of [from, to]) {
    if (marks.some((n) => n.from < pos && n.to > pos))
      throw Error("这个位置会拆开批注或书签，请保留完整的标记范围。");
    const ch = doc.textBetween(
      Math.max(0, pos - 1),
      Math.min(doc.content.size, pos + 1),
      "\n",
    );
    if (/^[\ud800-\udbff][\udc00-\udfff]$/.test(ch))
      throw Error("请把位置移到完整字符之间。");
  }
}
// Drop only the empty edge created by cutting at a paragraph boundary.
function portion(doc: Doc, from: number, to: number, keepLoose: boolean) {
  const a = doc.resolve(from),
    b = doc.resolve(to);
  if (
    a.depth === 1 &&
    a.parentOffset === a.parent.content.size &&
    a.parentOffset
  )
    from = a.after(1);
  if (b.depth === 1 && !b.parentOffset && b.parent.content.size)
    to = b.before(1);
  const content = doc.content.cut(from, Math.max(from, to));
  return doc.type.create(
    { ...doc.attrs, detached: keepLoose ? doc.attrs.detached : null },
    content.size ? content : doc.type.schema.nodes.paragraph.create(),
  );
}
function combine(docs: Doc[]) {
  const first = docs[0];
  const loose = docs.flatMap((d) => detached(d));
  const nodes = docs.flatMap((d) =>
    d.childCount === 1 && !d.firstChild?.content.size
      ? []
      : [...d.content.content],
  );
  return first.type.create(
    { ...first.attrs, detached: loose.length ? loose : null },
    nodes.length ? nodes : first.type.schema.nodes.paragraph.create(),
  );
}
function setText(c: Chapter, rough: boolean, ms: Manuscript): Chapter {
  const out = rough ? { ...c, rough: ms } : { ...c, ...ms };
  if (out.stage && out.stage !== "写作中" && out.stage !== "修订中")
    out.stage = out.stage === "未写" ? "写作中" : "修订中";
  if (!out.text.trim() && !out.rough?.text.trim()) delete out.stage;
  return out;
}
function label(c: Chapter) {
  return `《${c.title || "未命名章节"}》`;
}
function unique(text: string, q: string) {
  return (
    !!q.trim() && text.includes(q) && text.indexOf(q) === text.lastIndexOf(q)
  );
}
// Historical analyses, chat transcripts and source snapshots are never rewritten.
function relink(
  next: Book,
  source: Set<string>,
  dest: Chapter,
  merge: boolean,
  follow: boolean,
  part?: { rough: boolean; text: string },
) {
  let changes = 0,
    events = 0,
    retained = 0,
    links = 0;
  const originals = new Map(next.chapters.map((c) => [c.id!, c]));
  function shouldMove(id: string, quote: string, rough: boolean) {
    if (!source.has(id)) return false;
    if (merge) return true;
    const left = originals.get(id)!;
    const text = (rough ? left.rough : left)?.text ?? "";
    const target = (rough ? dest.rough : dest)?.text ?? "";
    return (
      follow &&
      (!part || (part.rough === rough && part.text.includes(quote))) &&
      unique(target, quote) &&
      !text.includes(quote)
    );
  }
  if (next.cast) {
    next.cast = structuredClone(next.cast);
    for (const item of [...next.cast.changes, ...next.cast.pending]) {
      if (!source.has(item.chapter)) continue;
      if (shouldMove(item.chapter, item.quote, false)) {
        item.chapter = dest.id!;
        changes++;
      } else retained++;
    }
  }
  if (next.plot) {
    next.plot = structuredClone(next.plot);
    const moved = new Set<string>();
    for (const item of [
      ...next.plot.events,
      ...next.plot.proposals.map((p) => p.event),
    ]) {
      if (source.has(item.chapter)) {
        if (shouldMove(item.chapter, item.quote, item.rough)) {
          item.chapter = dest.id!;
          events++;
          moved.add(item.id);
        } else retained++;
      }
      if (merge && source.has(item.due)) {
        item.due = dest.id!;
        links++;
      }
    }
    for (const line of next.plot.lines)
      for (const stage of line.stages ?? [])
        for (const node of stage.nodes) {
          if (source.has(node.chapter) && (merge || moved.has(node.event))) {
            node.chapter = dest.id!;
            links++;
          }
        }
  }
  if (next.studio) {
    next.studio = structuredClone(next.studio);
    for (const card of next.studio.cards) {
      const o = card.origin;
      if (o?.chapter && shouldMove(o.chapter, o.quote ?? "", !!o.rough))
        o.chapter = dest.id!;
    }
    for (const f of next.studio.findings)
      if (shouldMove(f.chapter, f.quote, false)) f.chapter = dest.id!;
  }
  return `人物动态 ${changes} 条、剧情与伏笔 ${events} 条、计划关联 ${links} 处随稿移动。${retained ? `其余 ${retained} 条仍在原章。` : ""}`;
}
export function planChapters(
  book: Book,
  ids: string[],
  cmd: ChapterCommand,
  schema: Schema,
): ChapterPlan {
  const wanted = new Set(ids),
    all = book.chapters;
  const selected = all.filter((c) => wanted.has(c.id!));
  if (
    !selected.length ||
    selected.length !== ids.length ||
    wanted.size !== ids.length
  )
    throw Error("请核对所选章节，目录可能已改变。");
  const first = selected[0],
    index = all.indexOf(first),
    last = selected.at(-1)!;
  const next = { ...book, chapters: [...all] },
    rows: string[] = [];
  let summary = "",
    warning = "",
    deleted: Deleted | undefined,
    focus = all[book.index].id,
    focusRough: boolean | undefined;
  const id = () => crypto.randomUUID();
  const tools = () => (next.tools = { ...next.tools });
  const outline = (c: Chapter) => book.tools?.["outline-" + c.id] ?? "";
  if (cmd.type !== "insert" && cmd.type !== "number")
    for (const c of selected) guardChapter(c);
  if ("title" in cmd && !cmd.title.trim()) throw Error("请填写章名。");
  if (cmd.type === "number") {
    let n = cmd.start,
      volume: string | undefined,
      skipped = 0;
    const changed = new Map<Chapter, Chapter>();
    for (const c of selected) {
      if (cmd.perVolume && c.volume !== volume) n = cmd.start;
      volume = c.volume;
      if (
        cmd.skip &&
        special.test(c.title.replace(prefix, "").replace(/^[\s·:：、.-]+/, ""))
      ) {
        skipped++;
        continue;
      }
      const title = numbered(c.title, n++, cmd.chinese);
      if (title === c.title) continue;
      guardChapter(c);
      changed.set(c, { ...c, title });
      rows.push(`${c.title || "未命名章节"}  →  ${title}`);
    }
    if (!rows.length)
      throw Error("所选章节编号无需修改。可调整起始编号或选择范围。");
    next.chapters = all.map((c) => changed.get(c) ?? c);
    summary = `更新 ${rows.length} 个章名，跳过 ${skipped} 个特殊章节`;
  } else if (cmd.type === "move") {
    const volume = book.volumes?.find((v) => v.id === cmd.volume);
    if (!volume) throw Error("目标卷不存在。");
    const grouped = new Map(book.volumes!.map((v) => [v.id, [] as Chapter[]]));
    for (const c of all)
      if (!wanted.has(c.id!)) grouped.get(c.volume!)!.push(c);
    const group = grouped.get(volume.id)!;
    const at = cmd.anchor
      ? group.findIndex((c) => c.id === cmd.anchor)
      : cmd.before
        ? 0
        : group.length;
    if (at < 0) throw Error("请选择一个未被移动的目标章节。");
    group.splice(
      at + Number(!!cmd.anchor && !cmd.before),
      0,
      ...selected.map((c) =>
        c.volume === volume.id ? c : { ...c, volume: volume.id },
      ),
    );
    next.chapters = [...grouped.values()].flat();
    if (all.every((c, i) => c === next.chapters[i]))
      throw Error("章节已在这个位置。");
    summary = `移动 ${selected.length} 章至《${volume.title}》`;
    const positions = new Map(next.chapters.map((c, i) => [c.id, i + 1]));
    all.forEach((c, i) => {
      if (wanted.has(c.id!))
        rows.push(`${i + 1} → ${positions.get(c.id)}　${c.title}`);
    });
    warning = "按原目录顺序一起移动。章名不变，请复核跨章剧情顺序。";
  } else if (cmd.type === "delete") {
    if (selected.length === all.length)
      throw Error("请至少保留一章。可先插入一个空章。");
    next.chapters = all.filter((c) => !wanted.has(c.id!));
    if (wanted.has(focus!))
      focus = next.chapters[Math.min(index, next.chapters.length - 1)].id;
    rows.push(
      ...selected.map(
        (c) =>
          `${c.title}　正文 ${chapterWords(c)} 字 · 粗稿 ${chapterWords(c, true)} 字`,
      ),
    );
    summary = `移入回收站 · ${selected.length} 章`;
    warning =
      "将同时移除正文、粗稿和批注。人物与剧情记录保留，恢复章节后可重新定位。";
    deleted =
      selected.length === 1
        ? { kind: "chapter", id: first.id!, title: first.title }
        : {
            kind: "batch",
            id: id(),
            title: `${selected.length} 章 · ${first.title}`,
            ids,
          };
    stageWriting(book, next);
  } else if (cmd.type === "merge") {
    if (
      selected.length < 2 ||
      all.indexOf(last) - index !== selected.length - 1
    )
      throw Error("合并需要选择至少两个相邻章节。");
    const joined = (rough: boolean) =>
      manuscript(
        combine(selected.map((c) => docOf(rough ? c.rough : c, schema))),
      );
    let merged = setText(
      { ...first, title: cmd.title.trim() },
      false,
      joined(false),
    );
    if (selected.some((c) => c.rough))
      merged = setText(merged, true, joined(true));
    next.chapters.splice(index, selected.length, merged);
    focus = merged.id;
    const outlines = tools();
    const text = [
      ...new Set(selected.map(outline).filter((t) => t.trim())),
    ].join("\n\n");
    if (text) outlines["outline-" + first.id] = text;
    for (const c of selected.slice(1)) delete outlines["outline-" + c.id];
    rows.push(
      `合并至 ${label(merged)}，保留首章所属卷。`,
      `正文 ${chapterWords(merged)} 字 · 粗稿 ${chapterWords(merged, true)} 字，细纲按原顺序合并，相同内容只保留一份。`,
      relink(
        next,
        new Set(selected.slice(1).map((c) => c.id!)),
        merged,
        true,
        true,
      ),
    );
    summary = `合并相邻的 ${selected.length} 章`;
    warning =
      "原章摘要、历史分析和未采纳的 AI 草稿仍按原章保存。要找回原章节，可从版本历史恢复全书。";
  } else {
    if (selected.length !== 1) throw Error("请只选择一个章节。");
    if (cmd.type === "insert") {
      const added = {
        ...blankManuscript(),
        title: cmd.title.trim(),
        volume: first.volume,
        id: id(),
      };
      next.chapters.splice(index + Number(!cmd.before), 0, added);
      focus = added.id;
      summary = `插入 ${label(added)}`;
      rows.push(
        `位于 ${label(first)} ${cmd.before ? "之前" : "之后"}，其他章节编号不变。`,
      );
    } else {
      const rough = cmd.rough,
        source = docOf(rough ? first.rough : first, schema),
        kind = rough ? "粗稿" : "正文";
      if (cmd.type === "split") {
        edges(source, cmd.at, cmd.at);
        const head = manuscript(portion(source, 0, cmd.at, true)),
          tail = manuscript(
            portion(source, cmd.at, source.content.size, false),
          );
        if (!head.text.trim() || !tail.text.trim())
          throw Error(
            "请在两段有文字的内容之间拆分，原章与新章都需要保留文字。",
          );
        let left = setText(first, rough, head),
          right = setText(
            {
              ...blankManuscript(),
              title: cmd.title.trim(),
              volume: first.volume,
              id: id(),
            },
            rough,
            tail,
          );
        const other = rough ? first : first.rough;
        if (cmd.other && other) {
          right = setText(right, !rough, {
            body: other.body,
            text: other.text,
          });
          left = setText(left, !rough, blankManuscript());
        }
        if (outline(first) && cmd.outline !== "keep") {
          const data = tools();
          data["outline-" + right.id] = outline(first);
          if (cmd.outline === "move") delete data["outline-" + first.id];
        }
        next.chapters.splice(index, 1, left, right);
        focus = right.id;
        focusRough = rough;
        summary = `从光标拆分${kind} · ${count(head.text)} + ${count(tail.text)} 字`;
        rows.push(
          `${label(left)}　…${head.text.trimEnd().slice(-50)}`,
          `${label(right)}　${tail.text.trimStart().slice(0, 50)}…`,
          `${rough ? "正文" : "粗稿"} ${count(other?.text ?? "")} 字${cmd.other ? "移至新章" : "留在原章"}，细纲${{ keep: "留在原章", copy: "两章保留", move: "移至新章" }[cmd.outline]}。`,
          relink(next, wanted, right, false, cmd.follow),
        );
      } else {
        const dest = all.find((c) => c.id === cmd.destination);
        if (!dest || dest === first) throw Error("请选择另一个目标章节。");
        guardChapter(dest);
        const { from, to } = cmd;
        edges(source, from, to);
        const piece = portion(source, from, to, false),
          text = manuscript(piece).text;
        if (!text.trim()) throw Error("请先选中需要移动的文字。");
        const rest = new Transform(source).delete(from, to).doc;
        const target = docOf(rough ? dest.rough : dest, schema);
        const appended = manuscript(
          combine(cmd.front ? [piece, target] : [target, piece]),
        );
        next.chapters[index] = setText(first, rough, manuscript(rest));
        const updated = setText(dest, rough, appended);
        next.chapters[all.indexOf(dest)] = updated;
        summary = `移动${kind}选段 · ${count(text)} 字`;
        rows.push(
          `${label(first)} → ${label(dest)}${cmd.front ? "开头" : "末尾"}`,
          text.slice(0, 120),
          relink(next, wanted, updated, false, cmd.follow, { rough, text }),
        );
      }
      warning =
        "完整批注和书签随文字移动。原章摘要可能过期，请按需要手动更新。";
    }
  }
  protectExisting(book, next);
  next.index = next.chapters.findIndex((c) => c.id === focus);
  if (
    next.index < 0 ||
    (!deleted &&
      [false, true].some((r) => bookWords(book, r) !== bookWords(next, r)))
  )
    throw Error("目录或字数核对失败，未修改书稿。");
  return { next, summary, rows, warning, deleted, focusRough };
}
