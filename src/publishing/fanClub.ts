import { validUsage, type Usage } from "../ai/models/usage";
import type { Serial } from "./serials";

// IDs are persisted in v1 threads. Keep these assignments stable across releases.
export const fans = [
  {
    name: "剑来一壶酒",
    tag: "爽点派",
    voice: "直爽、短句，关心主角的选择与输赢。憋屈了会吐槽，痛快了会喝彩。",
  },
  {
    name: "考据党老陈",
    tag: "伏笔党",
    voice:
      "爱对照前文的物件、时间和原话，发现矛盾先提出疑问，没读过的内容绝不杜撰。",
  },
  {
    name: "月下吃瓜",
    tag: "关系党",
    voice: "喜欢琢磨人物之间没说出口的话，语气俏皮。可以磕关系，但别硬凑。",
  },
  {
    name: "一只鸽子",
    tag: "潜水党",
    voice: "平时潜水，只在被某个细节打动时冒泡，留言很短，偶尔借情节催更。",
  },
  {
    name: "理性分析员",
    tag: "推理派",
    voice:
      "把不同解释摆在一起，会修正之前的猜测。用具体线索支撑推理，明确区分事实和猜测。",
  },
  {
    name: "雪落无声",
    tag: "角色粉",
    voice:
      "容易偏心配角，重视人物感受、命运和动机，对前面喜欢过的人有持续的牵挂。",
  },
] as const;
export type FanPost = {
  fan: number;
  text: string;
  replyTo: number;
  memory: string;
};
export type WriterReply = { to: number; text: string };
export type Discussion = {
  version: 1;
  at: number;
  model: string;
  usage: Usage;
  posts: FanPost[];
  replies: WriterReply[];
};
export type FanRef = { book: string; chapter: string };
export type FanRequest = FanRef &
  (
    | { op: "preview"; profile: string; previous: boolean }
    | { op: "generate" | "cancel"; ticket: string }
    | { op: "reply"; to: number; text: string }
    | { op: "save" }
  );
export type FanPreview = {
  ticket: string;
  model: string;
  endpoint: string;
  input: number;
  output: number;
  truncated: boolean;
  previous: number;
  skipped: number;
  memories: number;
  prompt: string;
};
export type FanResponse = {
  error?: string;
  preview?: FanPreview;
  updated?: boolean;
  retrySave?: boolean;
};
const clean = (x: unknown, n: number): x is string =>
  typeof x === "string" &&
  x.trim().length > 0 &&
  x.length <= n &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x);
function validPosts(posts: FanPost[]) {
  if (!Array.isArray(posts) || posts.length < 2 || posts.length > 8)
    return false;
  const identities = new Set<number>();
  for (const [i, p] of posts.entries()) {
    if (
      !Number.isInteger(p?.fan) ||
      p.fan < 1 ||
      p.fan > fans.length ||
      !clean(p.text, 480) ||
      !clean(p.memory, 200) ||
      !Number.isInteger(p.replyTo) ||
      p.replyTo < 0 ||
      p.replyTo > i ||
      (p.replyTo && posts[p.replyTo - 1].fan === p.fan)
    )
      return false;
    identities.add(p.fan);
  }
  return identities.size >= 2;
}
export function validDiscussion(d: Discussion) {
  return (
    d?.version === 1 &&
    Number.isSafeInteger(d.at) &&
    Math.abs(d.at) <= 8.64e15 &&
    clean(d.model, 500) &&
    validUsage(d.usage) &&
    validPosts(d.posts) &&
    Array.isArray(d.replies) &&
    d.replies.length <= 100 &&
    d.replies.every(
      (r) =>
        Number.isInteger(r?.to) &&
        r.to > 0 &&
        r.to <= d.posts.length &&
        clean(r.text, 600),
    )
  );
}
export function parseFanPosts(raw: string): FanPost[] {
  const bad = () =>
    Error(
      "模型没有返回有效的多读者评论。请检查所选模型是否支持 JSON 或提高输出上限后手动重试。",
    );
  if (typeof raw !== "string" || raw.length > 24000) throw bad();
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    const values = JSON.parse(text)?.comments;
    if (!Array.isArray(values)) throw bad();
    const posts = values.map((p) => ({
      fan: p.fan,
      text: p.text.trim(),
      replyTo: p.replyTo ?? 0,
      memory: (p.memory ?? p.text.slice(0, 160)).trim(),
    }));
    if (!validPosts(posts)) throw bad();
    return posts;
  } catch {
    throw bad();
  }
}
// One last recorded impression per reader and their most recent earlier words.
// No replies by the author enter prompts, even when written under an old episode.
export function impressions(s: Serial, through: number) {
  const result = new Map<
    number,
    { chapter: string; number: number; memory: string; comment: string }
  >();
  for (let i = through; i >= 0 && result.size < fans.length; i--) {
    const e = s.episodes[i],
      posts = e?.discussion?.posts;
    if (!posts) continue;
    for (let j = posts.length - 1; j >= 0; j--) {
      const p = posts[j];
      if (!result.has(p.fan))
        result.set(p.fan, {
          chapter: e.title,
          number: i + 1,
          memory: p.memory,
          comment: p.text.slice(0, 160),
        });
    }
  }
  return result;
}
