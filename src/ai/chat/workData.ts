import { guardChapter } from "../../editor/chapterProgress";
import type { Book } from "../../library/shelf";
import { matchingEntries, acceptLore } from "../../story/analysisReview";
import { fingerprint } from "../../story/memory";
import {
  applyCast,
  castChapters,
  emptyChange,
  validCast,
  peopleIndex,
  changeKey,
} from "../../story/cast";
import {
  emptyPlot,
  applyPlot,
  emptyEvent,
  hues,
  plotChapters,
  validPlot,
} from "../../story/plot";
import { validUsage, type Usage } from "../models/usage";
import type { EntryKind } from "../../tools/plugins";

export const workKinds = [
  "人物",
  "世界观",
  "随笔",
  "全书大纲",
  "卷纲",
  "细纲",
  "剧情线",
  "计划节点",
  "伏笔",
  "事件",
  "状态",
  "认知",
  "关系",
  "章名",
  "卷名",
  "移章",
] as const;
type Kind = (typeof workKinds)[number];
export type Operation = {
  match?: string;
  kind: Kind;
  name: string;
  text: string;
  reason: string;
  field: string;
  target: string;
  chapter?: number;
  volume?: number;
  line: string;
  stage: string;
  key: string;
};
export type WorkRow = {
  guard: string;
  context?: { left: string; right: string };
  index: number;
  label: string;
  before: string;
  after: string;
  reason: string;
  fixed: boolean;
  requires: number[];
};
export type WorkPlan = {
  id: string;
  thread: string;
  stamp: string;
  actions: Operation[];
  rows: WorkRow[];
  skipped: string[];
};
export type Selection = { index: number; text: string };
type Group = EntryKind | "plot" | "cast" | "directory" | "outline";
export type WorkLog = {
  id: string;
  at: number;
  backup: string;
  items: string[];
  groups: Group[];
  before: string;
  after: string;
  undone?: number;
  usage: Usage;
  calls: number;
};
const groups: Group[] = [
  "people",
  "world",
  "ideas",
  "plot",
  "cast",
  "directory",
  "outline",
];
export function validWorkLog(log?: WorkLog[]) {
  return (
    log === undefined ||
    (Array.isArray(log) &&
      log.length <= 30 &&
      log.every(
        (l) =>
          l &&
          typeof l.id === "string" &&
          Number.isSafeInteger(l.at) &&
          typeof l.backup === "string" &&
          Array.isArray(l.items) &&
          l.items.every((i) => typeof i === "string") &&
          Array.isArray(l.groups) &&
          l.groups.every((g) => groups.includes(g)) &&
          typeof l.before === "string" &&
          typeof l.after === "string" &&
          (l.undone === undefined || Number.isSafeInteger(l.undone)) &&
          Number.isSafeInteger(l.calls) &&
          validUsage(l.usage),
      ))
  );
}
const directory = (book: Book) => [
  book.volumes,
  book.chapters.map((c) => [c.id, c.volume, c.title]),
];
const outlines = (b: Book) =>
  Object.entries(b.tools ?? {})
    .filter(([k]) => k === "outline" || k.startsWith("outline-"))
    .sort(([a], [b]) => a.localeCompare(b));
function groupStamp(b: Book, affected: Group[]) {
  return fingerprint(
    JSON.stringify([
      b.workOrigin ?? b.id,
      ...affected.map((g) =>
        g === "outline"
          ? outlines(b)
          : g === "directory"
            ? directory(b)
            : g === "cast" || g === "plot"
              ? b[g]
              : (b.collections?.[g] ?? []),
      ),
    ]),
  );
}
// The request and review use the same immutable source version. Switching chapters alone is harmless.
export function workStamp(b: Book) {
  return fingerprint(
    JSON.stringify([
      groupStamp(b, groups),
      b.title,
      b.summary,
      b.memories,
      b.studio?.cards,
      b.chapters.map((c) => [c.text, c.body, c.rough]),
    ]),
  );
}
const kinds = new Set<string>(workKinds);
export function parseAction(raw: unknown): Operation {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("操作格式错误");
  const record = raw as Record<string, unknown>;
  function text(k: string, max = 100) {
    const x = record[k] ?? "";
    if (typeof x !== "string" || x.length > max) throw Error("字段无效或过长");
    return x.trim();
  }
  function number(k: string) {
    const x = record[k];
    if (x === undefined || x === null) return;
    if (typeof x !== "number" || !Number.isSafeInteger(x) || x < 1)
      throw Error("目录编号无效");
    return x;
  }
  const kind = text("kind");
  if (!kinds.has(kind)) throw Error("不支持的操作，正文和粗稿只能交给协同改稿");
  const chapter = number("chapter"),
    volume = number("volume");
  const match = record.match;
  if (
    match !== undefined &&
    (typeof match !== "string" ||
      !match.trim() ||
      match.length > 30000 ||
      !["人物", "世界观", "随笔", "全书大纲", "卷纲", "细纲"].includes(kind))
  )
    throw Error("局部修改需要有效的资料类型和原文片段");
  return {
    ...(typeof match === "string" && { match }),
    kind: kind as Kind,
    name: text("name"),
    field: text("field"),
    target: text("target"),
    line: text("line"),
    stage: text("stage"),
    key: text("key"),
    ...(chapter !== undefined && { chapter }),
    ...(volume !== undefined && { volume }),
    text:
      match && typeof record.text === "string" && record.text.length <= 30000
        ? record.text
        : text("text", 30000),
    reason: text("reason", 600),
  };
}
const fields = {
  身份: "identity",
  目标: "goal",
  关系: "relations",
  外貌: "appearance",
  习惯: "habits",
  语言风格: "voice",
  内心: "inner",
} as const;
const rank = (op: Operation) =>
  ["人物", "世界观", "剧情线"].includes(op.kind)
    ? 0
    : op.kind === "移章"
      ? 2
      : 1;
function batch(b: Book, actions: Operation[], selected?: Selection[]) {
  if (!validCast(b.cast) || !validPlot(b.plot) || !validWorkLog(b.workLog))
    throw Error("作品资料异常，已暂停写入。");
  const draft: Book = {
    ...b,
    collections: { people: [], world: [], ideas: [], ...b.collections },
    tools: { ...b.tools },
  };
  const rows: WorkRow[] = [],
    skipped: string[] = [];
  const patches = new Map<
    string,
    { original: string; parts: { start: number; end: number; text: string }[] }
  >();
  const touched = new Set<Group>(),
    keys = new Set<string>(),
    created = new Map<string, number>();
  const current = b.chapters[b.index];
  const catalog = actions.some((op) =>
      ["剧情线", "计划节点", "事件", "伏笔"].includes(op.kind),
    )
      ? plotChapters(b)
      : [],
    castList = actions.some((op) => ["状态", "认知", "关系"].includes(op.kind))
      ? castChapters(b)
      : [];
  for (const [index, op] of actions.entries()) {
    const edit = selected?.find((i) => i.index === index);
    if (selected && !edit) continue;
    const { kind, name, reason, field } = op;
    const chapter = b.chapters[(op.chapter ?? 0) - 1],
      volume = b.volumes?.[(op.volume ?? 0) - 1];
    const requires: number[] = [];
    const depends = (id: string) => {
      const n = created.get(id);
      if (n !== undefined) requires.push(n);
    };
    const location = chapter ? `第 ${op.chapter} 章 · ${chapter.title}` : "";
    try {
      let after =
        edit && field !== "回收章节"
          ? op.match
            ? edit.text
            : edit.text.trim()
          : op.text;
      if (kind !== "移章" && (!after.trim() || after.length > 30000))
        throw Error("请填写有效内容");
      if (field && !["人物", "伏笔", "事件", "世界观", "随笔"].includes(kind))
        throw Error("该类型不支持附加字段");
      if (
        ![
          "全书大纲",
          "卷纲",
          "细纲",
          "章名",
          "卷名",
          "移章",
          "计划节点",
        ].includes(kind) &&
        !name
      )
        throw Error("缺少名称");
      if (
        [
          "细纲",
          "章名",
          "移章",
          "事件",
          "伏笔",
          "状态",
          "认知",
          "关系",
        ].includes(kind) &&
        !chapter
      )
        throw Error("请指定有效章节");
      if (["卷纲", "卷名", "移章"].includes(kind) && !volume)
        throw Error("请指定有效卷号");
      function record(
        group: Group,
        key: string,
        label: string,
        before = "",
        fixed = false,
      ) {
        const token = group + ":" + key;
        if (keys.has(token)) throw Error("本批已有对同一位置的修改");
        let context: WorkRow["context"];
        const replacement = after;
        if (op.match) {
          const patch = patches.get(token) ?? { original: before, parts: [] };
          const raw = patch.original,
            start = raw.indexOf(op.match),
            end = start + op.match.length;
          if (start < 0 || raw.indexOf(op.match, start + 1) >= 0)
            throw Error("原文片段缺失或不唯一，请补充上下文");
          if (patch.parts.some((p) => start < p.end && end > p.start))
            throw Error("局部修改重叠");
          if (op.match === replacement) throw Error("内容没有变化");
          patch.parts.push({ start, end, text: replacement });
          patches.set(token, patch);
          after = raw;
          for (const p of patch.parts.sort((a, b) => b.start - a.start))
            after = after.slice(0, p.start) + p.text + after.slice(p.end);
          before = op.match;
          context = {
            left: raw.slice(Math.max(0, start - 45), start),
            right: raw.slice(end, end + 45),
          };
        } else {
          if (patches.has(token))
            throw Error("同一字段不能同时整段替换和局部修改");
          if (before.trim() === after) throw Error("内容没有变化");
          keys.add(token);
        }
        const stableId = (id?: string) => (id && created.has(id) ? "new" : id);
        const identity =
          group === "people" || group === "world" || group === "ideas"
            ? matchingEntries(b.collections?.[group] ?? [], name)[0]?.id
            : group === "plot"
              ? [
                  b.plot?.lines.find(
                    (l) => l.name === (kind === "剧情线" ? name : op.line),
                  )?.id,
                  b.plot?.events.find(
                    (e) =>
                      e.chapter === chapter?.id &&
                      e.title === name &&
                      e.kind === (kind === "事件" ? "事件" : "埋设"),
                  )?.id,
                ]
              : group === "cast"
                ? [name, op.target].map((n) =>
                    stableId(
                      matchingEntries(draft.collections!.people, n)[0]?.id,
                    ),
                  )
                : key;
        const guard = fingerprint(
          JSON.stringify([
            b.workOrigin ?? b.id,
            group,
            identity,
            chapter?.id,
            volume?.id,
            context,
            kind === "移章" ? directory(b) : null,
            field === "回收章节" ? b.chapters[Number(op.text) - 1]?.id : null,
            group === "cast" ? castList[op.chapter! - 1]?.stamp : null,
          ]),
        );
        touched.add(group);
        rows.push({
          guard,
          ...(context && { context }),
          index,
          label: `${kind} · ${label}`,
          before,
          after: replacement,
          reason,
          fixed,
          requires,
        });
      }
      const collections = draft.collections!;
      if (kind === "人物" || kind === "世界观" || kind === "随笔") {
        const group =
          kind === "人物" ? "people" : kind === "世界观" ? "world" : "ideas";
        const matches = matchingEntries(collections[group], name);
        const entry = matches[0];
        if (
          matches.length > 1 ||
          entry?.rules?.enabled === false ||
          entry?.draft
        )
          throw Error("同名、停用或存在编辑中的随笔，请手动核对");
        const prop =
          field && field !== "内容"
            ? fields[field as keyof typeof fields]
            : undefined;
        if (
          field &&
          field !== "内容" &&
          (kind !== "人物" || !Object.hasOwn(fields, field) || !entry)
        )
          throw Error("该字段只支持已有的人物档案");
        if (!entry) {
          if (op.match) throw Error("未找到要修改的资料");
          const next =
            group === "ideas"
              ? {
                  ...collections,
                  ideas: [
                    { id: crypto.randomUUID(), title: name, content: after },
                    ...collections.ideas,
                  ],
                }
              : acceptLore(collections, group, name, after);
          const id = next[group][0].id;
          record(group, id, name);
          created.set(id, index);
          draft.collections = next;
        } else {
          if (created.has(entry.id)) throw Error("同批同名条目，请合并为一项");
          const before = prop ? (entry.rules?.[prop] ?? "") : entry.content;
          record(
            group,
            entry.id + ":" + (prop ?? "content"),
            entry.title + (prop ? " · " + field : ""),
            before,
          );
          collections[group] = collections[group].map((e) =>
            e !== entry
              ? e
              : {
                  ...e,
                  mergeToken: crypto.randomUUID(),
                  ...(prop
                    ? { rules: { ...e.rules, [prop]: after } }
                    : { content: after }),
                },
          );
        }
      } else if (kind === "细纲" || kind === "卷纲" || kind === "全书大纲") {
        const key =
          kind === "全书大纲"
            ? "outline"
            : "outline-" + (kind === "细纲" ? chapter.id : volume!.id);
        record(
          "outline",
          key,
          kind === "细纲"
            ? location
            : kind === "卷纲"
              ? volume!.title
              : b.title,
          b.tools?.[key],
        );
        draft.tools![key] = after;
      } else if (kind === "状态" || kind === "认知" || kind === "关系") {
        function person(n: string) {
          const list = matchingEntries(collections.people, n);
          if (list.length !== 1 || list[0].rules?.enabled === false)
            throw Error(`请先确认人物「${n}」`);
          depends(list[0].id);
          return list[0];
        }
        const p = person(name),
          other = kind === "关系" ? person(op.target) : undefined;
        const c = {
          ...emptyChange(p.id, chapter.id!, kind),
          key: other ? "" : op.key,
          value: after,
          target: other?.id ?? "",
          stamp: castList[op.chapter! - 1].stamp,
        };
        if (!other && !op.key) throw Error("缺少状态或认知条目名称");
        const idx = peopleIndex(collections.people);
        const matches = (draft.cast?.changes ?? []).filter(
          (x) =>
            x.kind === kind &&
            x.chapter === c.chapter &&
            idx.get(x.person) === p &&
            (other ? idx.get(x.target) === other : x.key === c.key),
        );
        if (matches.length > 1)
          throw Error("同章有多次变化，请前往人物动态核对");
        const old = matches[0];
        const next = applyCast(draft, {
          type: "cast",
          op: "save",
          change: old ? { ...old, value: after } : c,
          previous: old ? fingerprint(JSON.stringify(old)) : undefined,
        });
        record(
          "cast",
          chapter.id + changeKey(c),
          `${p.title} · ${other?.title ?? c.key} · ${location}`,
          old?.value,
        );
        draft.cast = next;
      } else if (
        kind === "剧情线" ||
        kind === "计划节点" ||
        kind === "事件" ||
        kind === "伏笔"
      ) {
        const d = draft.plot ?? emptyPlot();
        const line = d.lines.find(
          (l) => l.name === (kind === "剧情线" ? name : op.line),
        );
        if (kind === "剧情线") {
          const l = line
            ? { ...line, note: after }
            : {
                name,
                note: after,
                id: crypto.randomUUID(),
                done: false,
                color: hues[d.lines.length % hues.length],
              };
          const next = applyPlot(
            d,
            { type: "plot", op: "line", line: l },
            catalog,
          );
          record("plot", "line:" + l.id, name, line?.note);
          if (!line) created.set(l.id, index);
          draft.plot = next;
        } else if (kind === "计划节点") {
          if (!line || !op.stage || (op.chapter && !chapter))
            throw Error("请核对剧情线、阶段和目标章节");
          depends(line.id);
          const stages = structuredClone(line.stages ?? []);
          const found = stages.filter((s) => s.title === op.stage);
          if (found.length > 1) throw Error("阶段重名");
          const stage = found[0] ?? {
            id: crypto.randomUUID(),
            title: op.stage,
            goal: "",
            nodes: [],
          };
          if (!found.length) stages.push(stage);
          if (stage.nodes.some((n) => n.title === after))
            throw Error("此阶段已有相同节点");
          stage.nodes.push({
            id: crypto.randomUUID(),
            title: after,
            event: "",
            chapter: chapter?.id ?? "",
          });
          const next = applyPlot(
            d,
            { type: "plot", op: "line", line: { ...line, stages } },
            catalog,
          );
          record(
            "plot",
            "node:" + index,
            `${line.name} / ${op.stage} · ${location || "未定章"}`,
          );
          draft.plot = next;
        } else {
          if (op.line && !line) throw Error(`请先确认剧情线「${op.line}」`);
          if (line) depends(line.id);
          const type = kind === "事件" ? "事件" : "埋设";
          const matches = d.events.filter(
            (e) =>
              e.chapter === chapter.id && e.title === name && e.kind === type,
          );
          if (matches.length > 1) throw Error("同章同名记录不唯一");
          const old = matches[0];
          if (old) depends(old.id);
          if (field === "回收章节") {
            if (
              kind !== "伏笔" ||
              !old ||
              !/^\d+$/.test(after) ||
              !b.chapters[Number(after) - 1]
            )
              throw Error("回收章节需要已有伏笔及有效章序号");
            const due = b.chapters[Number(after) - 1];
            const event = { ...old, due: due.id!, goal: "" };
            const next = applyPlot(
              d,
              { type: "plot", op: "event", event, newLines: [] },
              catalog,
            );
            const prev = old.due
              ? b.chapters.findIndex((c) => c.id === old.due) + 1
              : Number(old.goal);
            after = `第 ${Number(after)} 章 · ${due.title}`;
            record(
              "plot",
              "event:" + old.id + ":due",
              `${name} · ${location} · 回收章节`,
              prev
                ? `第 ${prev} 章 · ${b.chapters[prev - 1]?.title ?? "待定"}`
                : "未定",
              true,
            );
            draft.plot = next;
            continue;
          }
          const prop =
            field === "回收计划"
              ? "plan"
              : field === "真相"
                ? "truth"
                : "detail";
          if (
            (prop !== "detail" && kind !== "伏笔") ||
            (field && !["回收计划", "真相", "内容", "详情"].includes(field))
          )
            throw Error("不支持的剧情字段");
          const event = {
            ...(old ?? emptyEvent(chapter.id!, type)),
            title: name,
            [prop]: after,
          };
          if (line && !event.lines.includes(line.id))
            event.lines = [...event.lines, line.id];
          const next = applyPlot(
            d,
            { type: "plot", op: "event", event, newLines: [] },
            catalog,
          );
          record(
            "plot",
            "event:" + event.id + ":" + prop,
            `${name} · ${location} · ${field || "详情"}${line ? " · 关联" + line.name : ""}`,
            old?.[prop],
          );
          if (!old) created.set(event.id, index);
          draft.plot = next;
        }
      } else {
        if (kind !== "卷名") guardChapter(chapter);
        if (kind === "移章") {
          const last = draft.chapters.findLast(
            (c) => c.volume === volume!.id && c.id !== chapter.id,
          );
          const next = draft.chapters.filter((c) => c.id !== chapter.id);
          const at = last
            ? next.indexOf(last) + 1
            : next.filter(
                (c) =>
                  b.volumes!.findIndex((v) => v.id === c.volume) <
                  op.volume! - 1,
              ).length;
          next.splice(at, 0, {
            ...draft.chapters.find((c) => c.id === chapter.id)!,
            volume: volume!.id,
          });
          after = `第 ${op.volume} 卷 · ${volume!.title} 末尾`;
          if (
            next.every(
              (c, i) =>
                c.id === draft.chapters[i].id &&
                c.volume === draft.chapters[i].volume,
            )
          )
            throw Error("章节位置没有变化");
          record(
            "directory",
            "move:" + chapter.id,
            location,
            b.volumes?.find((v) => v.id === chapter.volume)?.title,
            true,
          );
          draft.chapters = next;
        } else {
          if (after.length > 120 || /[\r\n]/.test(after))
            throw Error("标题应为单行且不超过 120 字符");
          if (kind === "卷名") {
            record(
              "directory",
              "vol:" + volume!.id,
              `第 ${op.volume} 卷`,
              volume!.title,
            );
            draft.volumes = draft.volumes!.map((v) =>
              v.id === volume!.id ? { ...v, title: after } : v,
            );
          } else {
            record(
              "directory",
              "chapter:" + chapter.id,
              location,
              chapter.title,
            );
            draft.chapters = draft.chapters.map((c) =>
              c.id === chapter.id ? { ...c, title: after } : c,
            );
          }
        }
      }
    } catch (e) {
      const problem = `${kind} ${name} · ${e instanceof Error ? e.message : String(e)}`;
      if (selected) throw Error(problem);
      skipped.push(problem);
    }
  }
  draft.index = draft.chapters.findIndex((c) => c.id === current.id);
  return { draft, rows, skipped, affected: [...touched] };
}
export function propose(
  b: Book,
  thread: string,
  raw: unknown,
  prior?: WorkPlan,
): WorkPlan {
  if (!Array.isArray(raw) || raw.length > 40)
    throw Error("每批最多审核 40 项，请分批提交。");
  const actions: Operation[] = [],
    errors: string[] = [];
  for (const row of raw) {
    try {
      actions.push(parseAction(row));
    } catch (e) {
      errors.push(String(e));
    }
  }
  actions.sort((a, b) => rank(a) - rank(b));
  const old = prior?.actions ?? [];
  if (old.length + actions.length > 40)
    throw Error("每批最多 40 项，请先处理已有方案。");
  const combined = [...old, ...actions];
  const { rows, skipped } = batch(b, combined);
  const fresh = rows.filter((r) => r.index >= old.length);
  const retained = [...(prior?.rows ?? []), ...fresh];
  // Keep only reviewed actions. Invalid proposals must never become active after a later edit.
  const order = retained.map((r) => r.index);
  return {
    id: crypto.randomUUID(),
    thread,
    stamp: workStamp(b),
    actions: order.map((i) => combined[i]),
    rows: retained.map((r, index) => ({
      ...r,
      index,
      requires: r.requires.map((i) => order.indexOf(i)),
    })),
    skipped: [...errors, ...skipped],
  };
}
function sameTarget(a: WorkRow, b: WorkRow) {
  return (
    a.guard === b.guard &&
    a.before === b.before &&
    a.label === b.label &&
    a.fixed === b.fixed &&
    JSON.stringify(a.requires) === JSON.stringify(b.requires) &&
    (!a.fixed || a.after === b.after)
  );
}
export function staleRows(b: Book, plan: WorkPlan) {
  const invalid = new Set<number>();
  try {
    const fresh = batch(b, plan.actions).rows;
    for (const row of plan.rows) {
      const current = fresh.find((r) => r.index === row.index);
      if (
        !current ||
        !sameTarget(row, current) ||
        row.requires.some((i) => invalid.has(i))
      )
        invalid.add(row.index);
    }
  } catch {
    return plan.rows.map((r) => r.index);
  }
  return [...invalid];
}
export function prepareBatch(
  b: Book,
  plan: WorkPlan,
  selected: Selection[],
  calls: number,
  usage: Usage,
) {
  if (b.workLog?.some((l) => l.id === plan.id))
    throw Error("该方案已经应用过。");
  if (
    !selected.length ||
    new Set(selected.map((i) => i.index)).size !== selected.length
  )
    throw Error("请选择要应用的修改。");
  for (const item of selected) {
    const row = plan.rows.find((r) => r.index === item.index);
    if (
      !row ||
      typeof item.text !== "string" ||
      (row.fixed && item.text !== row.after)
    )
      throw Error("方案已变动，请重新核对。");
    if (row.requires.some((k) => !selected.some((i) => i.index === k)))
      throw Error("请同时选择所依赖的新增条目。");
  }
  const { draft, rows, affected } = batch(b, plan.actions, selected);
  for (const row of rows) {
    const origin = plan.rows.find((r) => r.index === row.index)!;
    if (!sameTarget(origin, row))
      throw Error(`「${origin.label}」资料已变化，请重新核对。`);
  }
  const log: WorkLog = {
    id: plan.id,
    at: Date.now(),
    items: rows.map((r) => r.label),
    groups: affected,
    before: groupStamp(b, affected),
    after: groupStamp(draft, affected),
    backup: "",
    calls,
    usage,
  };
  draft.workLog = [log, ...(b.workLog ?? [])].slice(0, 30);
  return draft;
}
export function undoBatch(b: Book, old: Book, id: string) {
  const log = b.workLog?.[0];
  if (
    !validWorkLog(b.workLog) ||
    !log ||
    log.id !== id ||
    log.undone ||
    old.id !== b.id ||
    !validCast(old.cast) ||
    !validPlot(old.plot) ||
    log.before !== groupStamp(old, log.groups)
  )
    throw Error("找不到匹配的原始备份。");
  if (log.after !== groupStamp(b, log.groups))
    throw Error("涉及的资料在应用后已变化，无法安全撤销，请到版本历史核对。");
  const next = {
    ...b,
    workLog: [{ ...log, undone: Date.now() }, ...b.workLog!.slice(1)],
  };
  for (const g of log.groups) {
    if (g === "directory") {
      const chapters = new Map(b.chapters.map((c) => [c.id, c]));
      next.volumes = old.volumes;
      next.chapters = old.chapters.map(({ id, title, volume }) => ({
        ...chapters.get(id)!,
        title,
        volume,
      }));
      next.index = next.chapters.findIndex(
        (c) => c.id === b.chapters[b.index].id,
      );
    } else if (g === "outline") {
      next.tools = { ...b.tools };
      for (const [key] of outlines(b)) delete next.tools[key];
      Object.assign(next.tools, Object.fromEntries(outlines(old)));
    } else if (g === "cast") next.cast = old.cast;
    else if (g === "plot") next.plot = old.plot;
    else
      next.collections = {
        ...next.collections!,
        [g]: old.collections?.[g] ?? [],
      };
  }
  if (log.groups.includes("people") && !log.groups.includes("cast")) {
    const idx = peopleIndex(next.collections!.people);
    if (
      [...(next.cast?.changes ?? []), ...(next.cast?.pending ?? [])].some(
        (c) => !idx.has(c.person) || (c.target && !idx.has(c.target)),
      )
    )
      throw Error("新人物已被人物动态引用，请先核对。");
  }
  return next;
}
