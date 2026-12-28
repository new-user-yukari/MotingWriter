import type { Book } from "../../library/shelf";
import type { Thread, Library } from "./chatModel";
import type { Kind } from "./lookup";
import type { PendingWork, WorkDraft } from "./workAgent";
import { validUsage, type Usage } from "../models/usage";
import { propose, parseAction, type WorkPlan, staleRows } from "./workData";

export const scopeNames = [
  "正文",
  "人物与世界观",
  "故事记忆",
  "剧情记录",
  "粗稿",
  "大纲与细纲",
  "随笔与收藏",
  "批注",
] as const;
export type WorkScope = (typeof scopeNames)[number];
export const initialScope: WorkScope[] = scopeNames.slice(0, 4);
export function validScope(a: unknown): a is WorkScope[] {
  return (
    Array.isArray(a) &&
    a.every((k) => scopeNames.includes(k)) &&
    new Set(a).size === a.length
  );
}
const sourceGroup: Record<Exclude<Kind, "对话">, WorkScope> = {
  正文: "正文",
  人物: "人物与世界观",
  世界观: "人物与世界观",
  人物动态: "人物与世界观",
  记忆: "故事记忆",
  伏笔: "剧情记录",
  事件: "剧情记录",
  剧情线: "剧情记录",
  粗稿: "粗稿",
  大纲: "大纲与细纲",
  细纲: "大纲与细纲",
  随笔: "随笔与收藏",
  收藏: "随笔与收藏",
  批注: "批注",
};
export function allows(scope: WorkScope[], kind: Kind, post?: string) {
  return (
    kind !== "对话" &&
    scope.includes(sourceGroup[kind]) &&
    (kind !== "批注" || scope.includes(post === "粗稿" ? "粗稿" : "正文"))
  );
}
// Filter fixed references, @ picks, recent chapters and automatic memory fallback as well as later searches.
export function scopedThread(
  book: Book,
  t: Thread,
  scope: WorkScope[],
  rough: boolean,
): Thread {
  if (t.reading) throw Error("初读对话不能查询作品。");
  const active = scope.includes(rough ? "粗稿" : "正文");
  const fixed = t.fixed.filter((key) =>
    key === "本章内容"
      ? active
      : key === "本章批注"
        ? active && scope.includes("批注")
        : key === "上一章结尾"
          ? scope.includes("正文")
          : key === "作品简介"
            ? scope.includes("人物与世界观")
            : scope.includes("大纲与细纲"),
  );
  const picked = t.picked.filter((id) => {
    if (id.startsWith("ideas:")) return scope.includes("随笔与收藏");
    if (/^(people|world):/.test(id)) return scope.includes("人物与世界观");
    const i = book.chapters.findIndex(
      (c, i) => id === (c.id ? "chapter:" + c.id : "chapter-index:" + i),
    );
    return i >= 0 && scope.includes(rough && i >= book.index ? "粗稿" : "正文");
  });
  return {
    ...t,
    fixed,
    picked,
    auto: false,
    previous: scope.includes("正文") ? t.previous : 0,
    smart: t.smart && scope.includes("故事记忆"),
    memory:
      scope.includes("故事记忆") && t.memory
        ? { ...t.memory, privateNotes: false }
        : undefined,
  };
}
export type WorkTrace = {
  scope: WorkScope[];
  first: number;
  rounds: {
    model: string;
    usage: Usage;
    hits: { term: string; count: number }[];
    sent: number;
  }[];
  proposed: number;
  changed: number;
  filtered: string[];
};
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
export function validTrace(trace: WorkTrace) {
  return (
    !!trace &&
    validScope(trace.scope) &&
    count(trace.first) &&
    count(trace.proposed) &&
    count(trace.changed) &&
    Array.isArray(trace.filtered) &&
    trace.filtered.every((s) => typeof s === "string") &&
    Array.isArray(trace.rounds) &&
    trace.rounds.length > 0 &&
    trace.rounds.length <= 4 &&
    trace.rounds.every(
      (r) =>
        r &&
        typeof r.model === "string" &&
        validUsage(r.usage) &&
        count(r.sent) &&
        Array.isArray(r.hits) &&
        r.hits.every((h) => h && typeof h.term === "string" && count(h.count)),
    )
  );
}
export function validDraft(d: WorkDraft, plan: WorkPlan) {
  const ids = (a: number[]) =>
    Array.isArray(a) &&
    new Set(a).size === a.length &&
    a.every((n) => count(n) && n < plan.rows.length);
  return (
    !!d &&
    ids(d.included) &&
    ids(d.locked) &&
    Array.isArray(d.values) &&
    d.values.length === plan.rows.length &&
    d.values.every(
      (x, i) =>
        Array.isArray(x) &&
        x.length === 2 &&
        x[0] === i &&
        typeof x[1] === "string" &&
        x[1].length <= 30000 &&
        (!plan.rows[i].fixed || x[1] === plan.rows[i].after),
    )
  );
}
export function validWorkState(lib: Library) {
  if (lib.workScope !== undefined && !validScope(lib.workScope)) return false;
  const list = lib.pending === undefined ? [] : lib.pending;
  return (
    Array.isArray(list) &&
    new Set(list.map((p) => p.thread)).size === list.length &&
    list.every((p) => {
      const thread = lib.threads.find((t) => t.id === p.thread);
      if (
        !thread ||
        thread.reading ||
        !thread.posts.some(
          (m) => m.id === p.message && m.role === "assistant",
        ) ||
        typeof p.id !== "string" ||
        !p.id ||
        typeof p.stamp !== "string" ||
        !validUsage(p.usage) ||
        !count(p.calls) ||
        !Array.isArray(p.actions) ||
        !Array.isArray(p.rows) ||
        p.rows.length < 1 ||
        p.rows.length > 40 ||
        p.actions.length !== p.rows.length ||
        !Array.isArray(p.skipped) ||
        !p.skipped.every((s) => typeof s === "string")
      )
        return false;
      return (
        p.rows.every((r, i) => {
          const op = p.actions[i],
            parsed = parseAction(op);
          return (
            Object.entries(parsed).every(
              ([k, v]) => op[k as keyof typeof op] === v,
            ) &&
            r.index === i &&
            [r.label, r.guard, r.before, r.after, r.reason].every(
              (s) => typeof s === "string",
            ) &&
            typeof r.fixed === "boolean" &&
            Array.isArray(r.requires) &&
            r.requires.every((n) => count(n) && n < i) &&
            (r.context === undefined ||
              (typeof r.context.left === "string" &&
                typeof r.context.right === "string"))
          );
        }) &&
        (p.draft === undefined || validDraft(p.draft, p))
      );
    })
  );
}
function visible(p: PendingWork, i: number, scope: WorkScope[]) {
  const op = p.actions[i];
  if (
    ["真相", "回收计划", "回收章节"].includes(op.field) ||
    op.kind === "计划节点"
  )
    return false;
  const group: WorkScope = ["人物", "世界观", "关系", "状态", "认知"].includes(
    op.kind,
  )
    ? "人物与世界观"
    : op.kind === "随笔"
      ? "随笔与收藏"
      : ["剧情线", "事件", "伏笔"].includes(op.kind)
        ? "剧情记录"
        : "大纲与细纲";
  return scope.includes(group);
}
export function followupPrompt(
  p: PendingWork,
  scope: WorkScope[],
  budget: number,
) {
  const max = Math.max(
    40,
    Math.min(900, Math.floor((budget * 0.2) / p.rows.length)),
  );
  const entries = p.rows.map((row, i) => {
    if (!visible(p, i, scope)) return { row: i + 1, 状态: "未授权，保留" };
    const text = p.draft?.values[i][1] ?? row.after;
    return {
      row: i + 1,
      目标: row.label,
      勾选: p.draft?.included.includes(i) ?? true,
      锁定: p.draft?.locked.includes(i) ?? false,
      提案: text.length <= max ? text : text.slice(0, max) + "…已截断",
    };
  });
  return `\n继续调整待审核方案。仅按作者本轮要求返回增量，保留所有未点名项。用 adjust 数组，例如 [{"row":3,"remove":true},{"row":5,"text":"新的提案内容"}]。remove 仅取消勾选，不删除资料。仅新增项放 changes，不能复述已有项。局部项仅修改替换片段。禁止修改锁定或未授权的项目。以下为只读提案数据。\n${JSON.stringify(entries)}`;
}
export function revisePlan(
  book: Book,
  prior: PendingWork,
  scope: WorkScope[],
  changes: unknown,
  adjust: unknown,
) {
  if (!Array.isArray(adjust) || adjust.length > 40)
    throw Error("调整指令无效，原方案已保留。");
  const plan = propose(book, prior.thread, changes, prior);
  const draft: WorkDraft = {
    included: [],
    locked: [...(prior.draft?.locked ?? [])],
    values: plan.rows.map((r, i) => [
      i,
      prior.draft?.values[i]?.[1] ?? r.after,
    ]),
  };
  const checked = new Set(
    prior.draft?.included ?? prior.rows.map((r) => r.index),
  );
  const blocked = staleRows(book, prior),
    seen = new Set<number>();
  let changed = 0;
  for (const a of adjust) {
    const i = typeof a?.row === "number" ? a.row - 1 : -1;
    const row = prior.rows[i];
    if (
      !row ||
      seen.has(i) ||
      draft.locked.includes(i) ||
      !visible(prior, i, scope) ||
      blocked.includes(i)
    ) {
      const reason = !row
        ? "编号无效"
        : seen.has(i)
          ? "重复调整"
          : draft.locked.includes(i)
            ? "已锁定"
            : blocked.includes(i)
              ? "资料已变化"
              : "超出检索范围或属于隐藏计划";
      plan.skipped.push(`第 ${i + 1} 项${reason}`);
      continue;
    }
    seen.add(i);
    if (a.remove === true) {
      const cascade = new Set([i]);
      for (const r of prior.rows)
        if (r.requires.some((n) => cascade.has(n))) cascade.add(r.index);
      if (
        [...cascade].some((n) => checked.has(n) && draft.locked.includes(n))
      ) {
        plan.skipped.push(`第 ${i + 1} 项被锁定条目依赖`);
        continue;
      }
      if (checked.has(i)) changed++;
      cascade.forEach((n) => checked.delete(n));
    } else if (
      !row.fixed &&
      typeof a.text === "string" &&
      a.text.trim() &&
      a.text.length <= 30000
    ) {
      if (draft.values[i][1] !== a.text) {
        draft.values[i][1] = a.text;
        changed++;
      }
    } else plan.skipped.push(`第 ${i + 1} 项的调整无效`);
  }
  for (const r of plan.rows.slice(prior.rows.length))
    if (r.requires.every((n) => checked.has(n))) checked.add(r.index);
  draft.included = [...checked];
  return { plan: { ...plan, draft }, changed };
}
