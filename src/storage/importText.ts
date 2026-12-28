import type { Book, Chapter } from "../library/shelf";
export function decodeText(data: ArrayBuffer, encoding = "auto") {
  const bytes = new Uint8Array(data);
  const decode = (enc: string) =>
    new TextDecoder(enc, { fatal: true }).decode(bytes);
  if (encoding !== "auto") return decode(encoding);
  if (bytes[0] === 255 && bytes[1] === 254) return decode("utf-16le");
  if (bytes[0] === 254 && bytes[1] === 255) return decode("utf-16be");
  try {
    return decode("utf-8");
  } catch {
    return decode("gb18030");
  }
}
const heading =
  /^第\s*[〇零一二三四五六七八九十百千万亿两廿卅壹贰叁肆伍陆柒捌玖拾佰仟\d０-９]+(?:[.．]\d+)?\s*([卷章节回话部])/u;
const special =
  /^(?:序章|序言|楔子|引子|尾声|终章|后记|番外(?:篇)?[一二三四五六七八九十\d]*|前言)(?:[\s:：·—-]|$)/;
export function parseNovel(text: string, title: string, split = true): Book {
  if (!text.trim() || text.includes("\0"))
    throw Error("文件为空或编码不正确，请选择其他编码。");
  const volumes: NonNullable<Book["volumes"]> = [],
    chapters: Chapter[] = [];
  let lines: string[] = [],
    name = "";
  const volume = (title: string) =>
    volumes.push({ id: crypto.randomUUID(), title });
  function flush() {
    let start = 0;
    while (start < lines.length && !lines[start].trim()) start++;
    while (lines.length > start && !lines.at(-1)!.trim()) lines.pop();
    const content = lines.slice(start);
    lines = [];
    if (!name && !content.length) return;
    if (!volumes.length) volume("第1卷");
    chapters.push({
      id: crypto.randomUUID(),
      title: name || "序章",
      volume: volumes.at(-1)!.id,
      text: content.join("\n"),
      body: {
        type: "doc",
        content: (content.length ? content : [""]).map((line) =>
          line
            ? { type: "paragraph", content: [{ type: "text", text: line }] }
            : { type: "paragraph" },
        ),
      },
    });
    name = "";
  }
  const rows = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const first = rows.findIndex((row) => row.trim());
  if (
    split &&
    rows[first]?.trim() === title &&
    rows
      .slice(first + 1)
      .find((row) => row.trim())
      ?.trim()
      .match(heading)
  )
    rows[first] = "";
  for (const row of rows) {
    const line = row.trim(),
      match = line.length <= 88 && split ? heading.exec(line) : null;
    if (!match && !(split && line.length <= 88 && special.test(line))) {
      lines.push(row);
      continue;
    }
    flush();
    if (match && "卷部".includes(match[1])) volume(line);
    else name = line;
  }
  if (!chapters.length && !name) name = "第1章";
  flush();
  return {
    id: "book-" + crypto.randomUUID(),
    title,
    chapters,
    volumes,
    index: 0,
  };
}
