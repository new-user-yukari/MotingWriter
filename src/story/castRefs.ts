import type { Book } from "../library/shelf";
import type { Entry } from "../tools/plugins";
import { referencesFor } from "../tools/toolData";
import {
  aliases,
  castChapters,
  changeKey,
  snapshot,
  validCast,
  type Change,
} from "./cast";

export const castDirection =
  "人物取材顺序：本次作者要求优先，其次是本章粗稿、细纲和所选大纲的具体场景安排。动态档案仅补充相关背景。若有出入，遵循本次安排，保留变化之前的旧认知。章初和本章变化严格区分，章内新获知的信息不能用于此前场景。仅在提纲出现、在场或被提及均不代表知情。区分亲历、转述、推测、误解和隐瞒，不把误解当作事实，不从单向态度推断对方立场。未记录表示缺乏依据。";
export function focusSources(
  b: Book,
  rough: boolean,
  refs: string[],
  requirement: string,
) {
  const c = b.chapters[b.index],
    o = b.tools ?? {};
  return [
    ["作者要求", requirement],
    ["本章粗稿", rough ? (c.rough?.text ?? "") : ""],
    ["本章细纲", o["outline-" + c.id] ?? ""],
    [
      "本卷大纲",
      refs.includes("本卷大纲") ? (o["outline-" + c.volume] ?? "") : "",
    ],
    ["全书大纲", refs.includes("全书大纲") ? (o.outline ?? "") : ""],
    ["本章正文", c.text],
  ] as const;
}
export function relevance(p: Entry, sources: ReturnType<typeof focusSources>) {
  const names = aliases(p).map((n) => n.toLowerCase());
  const i = sources.findIndex(
    ([, text]) => text && names.some((n) => text.toLowerCase().includes(n)),
  );
  return i === -1 ? sources.length : i;
}
export type PersonRef = {
  人物: string;
  取材依据: string;
  阶段: string;
  记录: string;
  依据: string;
};
export function castReferences(
  b: Book,
  rough: boolean,
  refs: string[],
  picked: string[],
  requirement: string,
  excerpt?: [string, string],
) {
  if (!b.cast || !validCast(b.cast)) return [];
  const people = b.collections?.people ?? [],
    sources = focusSources(b, rough, refs, requirement),
    selected = new Set(picked);
  const rankedSources: ReturnType<typeof focusSources> = excerpt
    ? [
        sources[0],
        ["本章粗稿", rough ? excerpt[0] : ""],
        ["本章细纲", excerpt[1]],
        ["本卷大纲", ""],
        ["全书大纲", ""],
        ["本章正文", rough ? "" : excerpt[0]],
      ]
    : sources;
  const allowed = referencesFor(
    people,
    rankedSources.map((s) => s[1]).join("\n"),
  );
  const current = b.chapters[b.index].id!,
    chapters = castChapters(b),
    labels = new Map(chapters.map((c) => [c.id, c.name]));
  const names = new Map(
    people
      .filter((p) => p.rules?.enabled !== false)
      .map((p) => [p.id, p.title]),
  );
  const ranked = people
    .filter(
      (p) =>
        p.title.trim() &&
        p.rules?.enabled !== false &&
        (allowed[p.id] || selected.has("people:" + p.id)),
    )
    .map((p) => ({ p, rank: relevance(p, rankedSources) }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        (b.p.rules?.priority ?? 50) - (a.p.rules?.priority ?? 50),
    );
  const state = snapshot(b.cast, people, chapters, current);
  const prior = new Map<string, Change>();
  const now: Change[] = [];
  for (const c of state.history) {
    if (c.chapter === current) now.push(c);
    else prior.set(changeKey(c), c);
  }
  const result: PersonRef[] = [];
  for (const { p, rank } of ranked) {
    const rows = [...[...prior.values()].reverse(), ...now].filter(
      (c) =>
        c.person === p.id &&
        (!c.target ||
          (names.has(c.target) &&
            (people.find((x) => x.id === c.target)?.rules?.mode !== "manual" ||
              !!allowed[c.target] ||
              selected.has("people:" + c.target)))),
    );
    for (const c of rows) {
      const title = c.kind === "关系" ? `对${names.get(c.target)}` : c.key;
      result.push({
        人物: p.title,
        取材依据:
          sources[rank]?.[0] ??
          (selected.has("people:" + p.id) ? "手选人物" : "档案规则"),
        阶段:
          c.chapter === current
            ? `本章变化 · 顺序 ${c.scene}，发生后才生效`
            : "章初参考",
        记录: `${c.kind} · ${title}${c.kind === "认知" ? " · " + c.way : ""}：${c.value}`,
        依据: [
          labels.get(c.chapter),
          c.day ? "故事第 " + c.day + " 天" : "",
          c.source,
        ]
          .filter(Boolean)
          .join(" · "),
      });
    }
  }
  return result;
}
export function reviewCast(
  b: Book,
  rough: boolean,
  refs: string[],
  requirement: string,
  rows: PersonRef[],
) {
  const selected = focusSources(b, rough, refs, requirement).slice(0, 5);
  const attention = new Set<string>();
  for (const r of rows) {
    if (!r.记录.startsWith("认知")) continue;
    const p = b.collections?.people.find((e) => e.title === r.人物);
    if (!p) continue;
    const topic = r.记录.split(" · ")[1];
    if (
      selected.some(([, s]) =>
        s
          .split(/[。！？\n]/)
          .some(
            (line) =>
              aliases(p).some((n) => line.includes(n)) &&
              (/得知|才知|知晓|隐瞒|不知|知道|误以为|告知|以为|发现|揭露|读信|真相|仍信|听说|获悉|明白|瞒着|尚未|秘密|透露/.test(
                line,
              ) ||
                (!!topic && line.includes(topic))),
          ),
      )
    )
      attention.add(p.title);
  }
  return attention.size
    ? [
        `请核对 ${[...attention].join("、")} 的知情时点。若与历史记录有出入，按本次要求和场景安排写作，账本保持原样。`,
      ]
    : [];
}
