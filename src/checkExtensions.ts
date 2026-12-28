import type { ProofGroup, ProofPart, ProofResult } from "./proof";
import { proofHit } from "./styleProfile";
import { checkLibrary, type InstalledCheck } from "./checkPacks";

export function checkExtensions(
  parts: ProofPart[],
  input: InstalledCheck[],
): ProofResult {
  const packs = checkLibrary(input)
    .filter((item) => item.enabled)
    .map((item) => item.pack);
  if (!packs.length) throw Error("请先启用检查扩展。");
  const groups = new Map<string, ProofGroup>();
  function hit(reason: string, part: ProofPart, at: number, text: string) {
    let group = groups.get(reason);
    if (!group) {
      group = { text: reason, count: 0, hits: [] };
      groups.set(reason, group);
    }
    group.count++;
    if (group.hits.length < 20) group.hits.push(proofHit(part, at, text));
  }
  // Longest literal wins. Include canonical spellings to avoid warning on
  // "雾港" inside the already correct "新雾港". Offsets remain UTF-16.
  type Node = { next: Map<string, Node>; word?: string };
  const root: Node = { next: new Map() };
  const terms = new Map(packs.flatMap((p) => p.terms));
  for (const word of [...terms.keys(), ...terms.values()]) {
    let node = root;
    for (let i = 0; i < word.length; i++) {
      let child = node.next.get(word[i]);
      if (!child) {
        child = { next: new Map() };
        node.next.set(word[i], child);
      }
      node = child;
    }
    node.word = word;
  }
  const limits = [...new Set(packs.map((p) => p.maxParagraph).filter(Boolean))];
  const pairs = [...new Set(packs.flatMap((p) => p.pairs))];
  const closeFor = new Map(pairs.map((p) => [p[0], p[1]]));
  const ends = new Set(closeFor.values());
  for (const part of parts) {
    const text = part.text;
    if (terms.size)
      for (let i = 0; i < text.length; i++) {
        let word = "";
        let node: Node | undefined = root;
        for (let j = i; j < text.length; j++) {
          node = node.next.get(text[j]);
          if (!node) break;
          if (node.word) word = node.word;
        }
        if (word) {
          const preferred = terms.get(word);
          if (preferred) hit(`${word} → ${preferred}`, part, i, word);
          i += word.length - 1;
        }
      }
    if (limits.length)
      for (const m of text.matchAll(/[^\r\n]+/gu)) {
        const line = m[0];
        let length = 0;
        for (const ch of line) if (!/\s/u.test(ch)) length++;
        for (const limit of limits)
          if (length > limit) {
            const start = line.search(/\S/u);
            const snippet = line
              .slice(start, start + 24)
              .replace(/[\uD800-\uDBFF]$/, "");
            hit(`段落超过 ${limit} 字`, part, m.index + start, snippet);
          }
      }
    // Pairs may span paragraphs but never chapters. Preserve exact source
    // positions even when two different kinds of punctuation cross.
    const stack: { close: string; at: number }[] = [];
    for (let i = 0; pairs.length && i < text.length; i++) {
      const ch = text[i];
      const close = closeFor.get(ch);
      if (close) {
        const prior = stack.at(-1);
        if (
          prior?.close === close &&
          "“‘「『".includes(ch) &&
          i > 0 &&
          text[i - 1] === "\n"
        )
          continue;
        if (stack.length >= 4096)
          throw Error("标点嵌套过深，请缩小范围或核对标点。");
        stack.push({ close, at: i });
      } else if (ends.has(ch)) {
        if (stack.at(-1)?.close === ch) stack.pop();
        else hit(`多余或错位的 ${ch}`, part, i, ch);
      }
    }
    for (const mark of stack)
      hit(`缺少 ${mark.close}`, part, mark.at, text[mark.at]);
  }
  return {
    chapters: parts.length,
    total: groups.size,
    groups: [...groups.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 300),
  };
}
