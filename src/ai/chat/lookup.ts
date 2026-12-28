import { peopleIndex, validCast, castChapters, outdated } from "../../story/cast";
import type { JSONContent } from "@tiptap/core";
import type { Book } from "../../library/shelf";
import { chosen, type Library } from "./chatModel";
import { memoryScopes, verified, fingerprint } from "../../story/memory";
import { moment, validPlot } from "../../story/plot";
export const resourceKinds = [
  "正文",
  "粗稿",
  "人物",
  "世界观",
  "随笔",
  "记忆",
  "伏笔",
  "事件",
  "剧情线",
  "批注",
  "大纲",
  "细纲",
  "人物动态",
  "收藏",
  "对话",
] as const;
export type Kind = (typeof resourceKinds)[number];
export type LookupQuery = { term: string; scope: string; kind: string };
export type Resource = {
  kind: Kind;
  id: string;
  post?: string;
  title: string;
  excerpt: string;
  key: string;
  disabled?: boolean;
  via?: string;
};
export type LookupView = {
  selection?: number;
  scopes: { id: string; title: string }[];
  q?: LookupQuery;
  hits: Resource[];
  error?: string;
};
export type LookupAction =
  | { type: "lookup"; q: LookupQuery }
  | { type: "goSource"; row: Resource }
  | {
      type: "takeSources";
      q: LookupQuery;
      keys: string[];
      target: "对话" | "创作";
    };
export function lookupScopes(book: Book) {
  return [
    { id: "", title: "全书" },
    ...(book.volumes ?? []).map((v) => ({
      id: "v:" + v.id,
      title: "卷 · " + v.title,
    })),
    ...book.chapters.map((c) => ({
      id: "c:" + c.id,
      title: "章 · " + c.title,
    })),
  ];
}
export function lookup(
  book: Book,
  library: Library | null,
  q: LookupQuery,
  permit?: (kind: Kind, post?: string) => boolean,
) {
  const hits: Resource[] = [];
  const text = q.term.trim().toLowerCase();
  if (!text) return hits;
  const available = new Set(
    book.chapters
      .filter(
        (c) =>
          !q.scope || q.scope === "v:" + c.volume || q.scope === "c:" + c.id,
      )
      .map((c) => c.id),
  );
  const terms = new Set([text]);
  if (!permit || permit("人物"))
    for (const e of [
      ...(book.collections?.people ?? []),
      ...(book.collections?.world ?? []),
    ]) {
      const keys = [e.title, ...(e.rules?.aliases ?? "").split(/[,，、;；\n]/)]
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (e.rules?.enabled !== false && keys.includes(text))
        keys.forEach((t) => terms.add(t));
    }
  const foldCase = [...terms].some((t) => t.toUpperCase() !== t);
  function match(value: string) {
    const body = foldCase ? value.toLowerCase() : value;
    for (const term of terms) {
      const at = body.indexOf(term);
      if (at >= 0) return at;
    }
    return -1;
  }
  function add(
    kind: Kind,
    id: string,
    title: string,
    content: string,
    post?: string,
    disabled = false,
    via?: string,
  ) {
    if ((q.kind && q.kind !== kind) || (permit && !permit(kind, post))) return;
    const at = match(content);
    if (at < 0 && match(title) < 0 && !via) return;
    const left = Math.max(0, at - 95);
    const excerpt = content.slice(
      left,
      left + Math.max(350, text.length + 110),
    );
    hits.push({
      kind,
      id,
      title,
      post,
      excerpt,
      disabled,
      ...(via && { via }),
      key: JSON.stringify([kind, id, post, fingerprint(title + excerpt)]),
    });
  }
  function notes(body: JSONContent) {
    const list = new Map<string, string>();
    function visit(node: JSONContent) {
      for (const mark of node.marks ?? [])
        if (
          mark.type === "note" &&
          typeof mark.attrs?.memo === "string" &&
          mark.attrs.memo.trim() &&
          !mark.attrs.done &&
          mark.attrs.kind !== "书签"
        ) {
          const key = mark.attrs.memo;
          list.set(key, (list.get(key) ?? "") + (node.text ?? ""));
        }
      node.content?.forEach(visit);
    }
    visit(body);
    return [...list].map(([memo, quote]) => quote + " · " + memo).join("\n");
  }
  if (!q.scope && book.tools?.outline)
    add("大纲", "outline", "全书", book.tools.outline);
  for (const v of book.volumes ?? []) {
    const body = book.tools?.["outline-" + v.id];
    if (body && (!q.scope || q.scope === "v:" + v.id))
      add("大纲", v.id, v.title, body);
  }
  for (const c of book.chapters) {
    if (!available.has(c.id)) continue;
    add("正文", c.id!, c.title, c.text);
    const outline = book.tools?.["outline-" + c.id];
    if (outline) add("细纲", c.id!, c.title, outline);
    if (
      (!q.kind || q.kind === "批注") &&
      (!permit || permit("批注", "正文") || permit("批注", "粗稿"))
    )
      for (const [doc, source] of [
        [c.body, "正文"],
        [c.rough?.body, "粗稿"],
      ] as const) {
        const rows = doc && notes(doc);
        if (rows) add("批注", c.id!, c.title + " · " + source, rows, source);
      }
    if (c.rough?.text) add("粗稿", c.id!, c.title, c.rough.text);
  }
  if (!q.scope)
    for (const [key, kind] of [
      ["people", "人物"],
      ["world", "世界观"],
      ["ideas", "随笔"],
    ] as const) {
      for (const e of book.collections?.[key] ?? []) {
        if (key === "ideas" && (!e.title || !e.content)) continue;
        const r = e.rules;
        add(
          kind,
          e.id,
          e.title,
          [
            r?.category,
            r?.aliases,
            r?.keywords,
            r?.identity,
            r?.goal,
            r?.relations,
            r?.appearance,
            r?.habits,
            r?.voice,
            r?.inner,
            e.content,
          ]
            .filter(Boolean)
            .join(" · "),
          undefined,
          r?.enabled === false,
        );
      }
    }
  if (
    book.memories &&
    (!q.kind || q.kind === "记忆") &&
    (!permit || permit("记忆"))
  )
    for (const s of memoryScopes(book)) {
      if (
        q.scope &&
        !(
          (s.kind === "chapter" && available.has(s.key.slice(8))) ||
          (s.kind === "volume" &&
            s.key === "volume:" + q.scope.slice(2) &&
            q.scope.startsWith("v:"))
        )
      )
        continue;
      const facts = verified(book, s);
      if (facts) add("记忆", s.key, s.title, facts);
    }
  if (!q.scope)
    for (const c of book.studio?.cards ?? []) {
      if (c.kind === "收藏")
        add("收藏", c.id, c.title, c.category + " · " + c.text);
    }
  if (book.cast && validCast(book.cast) && (!q.kind || q.kind === "人物动态")) {
    const people = book.collections?.people ?? [],
      idx = peopleIndex(people),
      chapters = castChapters(book);
    for (const c of book.cast.changes) {
      if (!available.has(c.chapter)) continue;
      const p = idx.get(c.person),
        target = idx.get(c.target);
      const disabled =
        outdated(c, chapters, people) ||
        p?.rules?.enabled === false ||
        target?.rules?.enabled === false;
      add(
        "人物动态",
        c.id,
        `${chapters.find((v) => v.id === c.chapter)?.name} · ${p?.title ?? "缺失人物"} · ${c.kind}`,
        [
          target?.title,
          c.key,
          c.value,
          c.kind === "认知" ? c.way : "",
          c.source,
          !permit || permit("正文") ? c.quote : "",
        ]
          .filter(Boolean)
          .join(" · "),
        c.person,
        disabled,
      );
    }
  }
  const plot = validPlot(book.plot) ? book.plot : undefined;
  const lines = new Map(plot?.lines.map((l) => [l.id, l.name]));
  const selectedLines = new Set<string>();
  const labels = new Map(book.chapters.map((c) => [c.id, c.title]));
  const events = (plot?.events ?? []).filter(
    (e) => !q.scope || available.has(e.chapter),
  );
  const actorLines = new Set<string>(),
    roots = new Map<string, string>();
  // Follow explicit links only in the author's local finder. Never broaden a
  // restricted AI query, or cross the selected chapter or volume boundary.
  if (!permit)
    for (const e of events) {
      const actor = e.actors.find((name) =>
        terms.has(name.trim().toLowerCase()),
      );
      if (actor) e.lines.forEach((id) => actorLines.add(id));
      if (
        e.kind !== "事件" &&
        (actor ||
          match(e.title) >= 0 ||
          match(e.detail) >= 0 ||
          match(e.quote) >= 0)
      )
        roots.set(e.parent || e.id, e.title);
    }
  for (const e of events) {
    e.lines.forEach((id) => selectedLines.add(id));
    const linked = roots.get(e.parent || e.id);
    const content = [
      e.kind,
      moment(e),
      e.place,
      ...e.actors,
      ...e.lines.map((id) => lines.get(id)),
      ...(e.items ?? []).map((i) => [i.name, i.holder, i.state].join(" ")),
      e.detail,
      !permit || permit(e.rough ? "粗稿" : "正文") ? e.quote : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const title = `${labels.get(e.chapter) ?? "缺失章节"} · ${e.title}`;
    const via =
      linked && match(title) < 0 && match(content) < 0
        ? "关联伏笔 · " + linked
        : undefined;
    add(
      e.kind === "事件" ? "事件" : "伏笔",
      e.id,
      title,
      content,
      undefined,
      false,
      via,
    );
  }
  for (const line of plot?.lines ?? [])
    if (!q.scope || selectedLines.has(line.id))
      add(
        "剧情线",
        line.id,
        line.name,
        line.note,
        undefined,
        false,
        actorLines.has(line.id) ? "人物参与的剧情线" : undefined,
      );
  if (!q.scope && (!q.kind || q.kind === "对话"))
    for (const t of library?.threads ?? [])
      for (const p of t.posts) {
        const v = chosen(p);
        if (!v.incomplete)
          add(
            "对话",
            t.id,
            `${t.title} · ${p.role === "user" ? "作者" : "助手"}`,
            v.text,
            p.id,
          );
      }
  return hits;
}
export function renderResources(rows: Resource[]) {
  return rows
    .map((r) => `【${r.kind} · ${r.title}】\n${r.excerpt}`)
    .join("\n\n");
}
export function takeResources(
  book: Book,
  lib: Library,
  q: LookupQuery,
  keys: string[],
) {
  const selected = new Set(keys);
  const rows = lookup(book, lib, q).filter(
    (r) => !r.disabled && selected.has(r.key),
  );
  if (!rows.length || rows.length !== selected.size)
    throw Error("所选资料已变化，请重新搜索并核对。");
  return renderResources(rows);
}
