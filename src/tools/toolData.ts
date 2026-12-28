import type { Editor } from "@tiptap/core";
import type { Book } from "../library/shelf";
import type {
  Entry,
  EntryKind,
  ResultItem,
  ToolField,
  ToolId,
  SettingMode,
} from "./plugins";

export function collectionsFor(book: Book) {
  // Convert the original single-text fields only once, even after deleting
  // the last entry. Keep the old text verbatim inside the new book data.
  function legacy(kind: EntryKind, title: string): Entry[] {
    const content = book.tools?.[kind];
    if (typeof content !== "string") return [];
    delete book.tools![kind];
    return content ? [{ id: crypto.randomUUID(), title, content }] : [];
  }
  return (book.collections ??= {
    world: legacy("world", "旧版世界观"),
    people: legacy("people", "旧版人物"),
    ideas: legacy("ideas", "旧版随笔"),
  });
}

export function fieldsFor(id: ToolId | SettingMode, book: Book): ToolField[] {
  const chapter = book.chapters[book.index];
  const data = book.tools ?? {};
  const text = (key: string, label: string, placeholder: string) => ({
    key,
    label,
    placeholder,
    value: data[key] ?? "",
  });
  const number = (
    key: string,
    label: string,
    unit: string,
    initial: number,
    max: number,
  ) => ({ key, label, unit, max, value: data[key] ?? String(initial) });
  switch (id) {
    case "words":
      return [text("words", "本书词库", "输入要检查的词语，每行一个")];
    case "outline":
      return [
        text("outline", "全书", "写下故事主线与结局…"),
        text("outline-" + chapter.volume, "本卷", "这一卷要解决什么问题？"),
        text("outline-" + chapter.id, "本章", "记录本章的场景、冲突与转折…"),
      ];
    case "lock":
      return [number("target", "目标字数", "字", 300, 99999)];
    case "random":
      return [
        number("low", "最少字数", "字", 300, 99999),
        number("high", "最多字数", "字", 800, 99999),
      ];
    case "alarm":
      return [number("minutes", "多久后提醒", "分钟", 30, 1440)];
    case "pom":
      return [
        number("work", "专注时间", "分钟", 25, 180),
        number("rest", "休息时间", "分钟", 5, 60),
        number("rounds", "专注轮次", "轮", 4, 12),
      ];
    case "rate":
      return [number("rate", "千字单价", "元", 50, 10000000)];
    case "cast":
    case "plot":
    case "studio":
    case "memory":
    case "chat":
    case "prompts":
    case "personas":
    case "draft":
    case "history":
    case "find":
    case "ideas":
    case "lore":
    case "notes":
      return [];
  }
}

export function validNumbers(id: ToolId | SettingMode, fields: ToolField[]) {
  return (
    fields.every(
      ({ value, max }) =>
        value !== "" &&
        Number(value) <= max! &&
        (id === "rate"
          ? Number(value) >= 0
          : Number.isInteger(+value) && +value > 0),
    ) &&
    (id !== "random" || +fields[0].value <= +fields[1].value)
  );
}

export function findWords(
  doc: Editor["state"]["doc"] | undefined,
  dictionary: string,
) {
  const words = [
    ...new Set(
      dictionary
        .split(/[\n,，、]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const matches: ResultItem[] = [];
  if (words.length)
    doc?.descendants((node, pos) => {
      if (matches.length >= 100) return false;
      if (!node.isTextblock) return;
      const text = node.textBetween(0, node.content.size, "", "\n");
      for (const word of words) {
        for (
          let at = text.indexOf(word);
          at !== -1 && matches.length < 100;
          at = text.indexOf(word, at + word.length)
        ) {
          const from = pos + 1 + at;
          matches.push({ from, to: from + word.length, text: word });
        }
      }
      return false;
    });
  return matches.sort((a, b) => a.from - b.from);
}

// Reference matching stays in the writer. The tool only sees the reason, not the chapter.
export function referencesFor(entries: Entry[], text: string) {
  const source = text.toLowerCase();
  const matches: Record<string, string> = {};
  for (const entry of entries) {
    const r = entry.rules ?? {};
    if (r.enabled === false) continue;
    if (r.mode === "always") matches[entry.id] = "始终引用";
    else if (r.mode === "manual") {
      if (r.selected) matches[entry.id] = "手动引用";
    } else {
      const words = [
        entry.title,
        ...[r.aliases, r.keywords].join(",").split(/[,，、;；]/),
      ].map((s) => s.trim());
      const hit = words.find(
        (word) => word && source.includes(word.toLowerCase()),
      );
      if (hit) matches[entry.id] = "命中「" + hit + "」";
    }
  }
  return matches;
}
