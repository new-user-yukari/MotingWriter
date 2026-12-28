import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { packParts } from "../storage/bookPackage";
import {
  validPublication,
  type Publication,
  type PublishedChapter,
} from "./edition";

const xmlHeader = '<?xml version="1.0" encoding="UTF-8"?>';
function escapeXml(s: string) {
  return s
    .replace(
      /[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,
      "�",
    )
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
const markdown = (s: string) =>
  s.replace(/([\\`*_{}\[\]()<>#+.!|~&=\-])/g, "\\$1");
const lines = (s: string) => s.replace(/\r\n?/g, "\n").split("\n");
export function fileStem(raw: string) {
  let name = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim()
    .slice(0, 86)
    .replace(/[.\s\ud800-\udbff]+$/u, "");
  if (!name) name = "未命名作品";
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name))
    name = "_" + name;
  return name;
}
function plain(p: Publication, md: boolean) {
  const fmt = md ? markdown : (s: string) => s;
  const blocks = [(md ? "# " : "") + fmt(p.title)];
  for (const c of p.chapters) {
    if (c.newVolume && p.settings.volumes && c.volume)
      blocks.push((md ? "## " : "") + fmt(c.volume));
    if (p.settings.headings)
      blocks.push(
        (md ? (p.settings.volumes ? "### " : "## ") : "") + fmt(c.title),
      );
    blocks.push(md ? lines(c.text).map(fmt).join("  \n") : c.text);
    if (p.settings.notes && c.notes.length)
      blocks.push(
        "【章末批注】\n" +
          c.notes
            .map((n) => (md ? "> " + fmt(n).replaceAll("\n", "\n> ") : n))
            .join("\n"),
      );
  }
  return Buffer.from((md ? "" : "\ufeff") + blocks.join("\n\n"));
}
const styles = `body{font-family:serif;line-height:1.95;color:inherit}h1,h2,h3{line-height:1.5}h2{margin-top:2.5em}h3{margin:2em 0 1.4em}p{white-space:pre-wrap;text-indent:2em;margin:.5em 0}aside{margin-top:2em;border-top:1px solid #aaa;font-size:.9em}aside p{text-indent:0}a{color:inherit}`;
function chapterMarkup(p: Publication, c: PublishedChapter) {
  return (
    (p.settings.volumes && c.newVolume && c.volume
      ? `<h2>${escapeXml(c.volume)}</h2>`
      : "") +
    (p.settings.headings ? `<h3>${escapeXml(c.title)}</h3>` : "") +
    lines(c.text)
      .map((t) => `<p>${escapeXml(t) || "<br/>"}</p>`)
      .join("\n") +
    (p.settings.notes && c.notes.length
      ? `<aside><h4>章末批注</h4>${c.notes.map((t) => `<p>${escapeXml(t)}</p>`).join("")}</aside>`
      : "")
  );
}
const navLabel = (p: Publication, c: PublishedChapter, i: number) =>
  [
    p.settings.volumes ? c.volume : "",
    p.settings.headings ? c.title : `第 ${i + 1} 章`,
  ]
    .filter(Boolean)
    .join(" · ");
function html(p: Publication) {
  const title = escapeXml(p.title);
  const nav = p.chapters
    .map(
      (c, i) =>
        `<li><a href="#ch${i + 1}">${escapeXml(navLabel(p, c, i))}</a></li>`,
    )
    .join("");
  return Buffer.from(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>${title}</title><style>${styles}body{max-width:42em;margin:3em auto;padding:0 6%;font-size:19px}nav{padding:1em;background:#f1f5ee}summary{cursor:pointer}@media print{nav{display:none}section+section{break-before:page}}</style></head><body><h1>${title}</h1>${p.chapters.length > 1 ? `<nav><details><summary>目录</summary><ol>${nav}</ol></details></nav>` : ""}${p.chapters.map((c, i) => `<section id="ch${i + 1}">${chapterMarkup(p, c)}</section>`).join("")}</body></html>`,
  );
}
function epub(p: Publication) {
  const xhtml = (title: string, content: string) =>
    `${xmlHeader}<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN" lang="zh-CN"><head><title>${escapeXml(title)}</title><link rel="stylesheet" href="book.css" type="text/css"/></head><body>${content}</body></html>`;
  const toc: string[] = [],
    manifest: string[] = [],
    spine: string[] = [];
  const parts: [string, string][] = [
    ["mimetype", "application/epub+zip"],
    [
      "META-INF/container.xml",
      `${xmlHeader}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    ],
    ["OEBPS/book.css", styles],
  ];
  p.chapters.forEach((c, i) => {
    const id = "ch" + (i + 1),
      file = id + ".xhtml",
      label = navLabel(p, c, i);
    toc.push(`<li><a href="${file}">${escapeXml(label)}</a></li>`);
    manifest.push(
      `<item id="${id}" href="${file}" media-type="application/xhtml+xml"/>`,
    );
    spine.push(`<itemref idref="${id}"/>`);
    parts.push(["OEBPS/" + file, xhtml(label, chapterMarkup(p, c))]);
  });
  parts.push([
    "OEBPS/nav.xhtml",
    xhtml(
      "目录",
      `<nav epub:type="toc" id="toc"><h1>${escapeXml(p.title)}</h1><ol>${toc.join("")}</ol></nav>`,
    ),
  ]);
  const time = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  parts.push([
    "OEBPS/package.opf",
    `${xmlHeader}<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uid" version="3.0" xml:lang="zh-CN"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:${randomUUID()}</dc:identifier><dc:title>${escapeXml(p.title)}</dc:title><dc:language>zh-CN</dc:language><meta property="dcterms:modified">${time}</meta></metadata><manifest><item id="toc" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="book.css" media-type="text/css"/>${manifest.join("")}</manifest><spine>${spine.join("")}</spine></package>`,
  ]);
  return packParts(parts);
}
function docx(p: Publication) {
  const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    rels = "http://schemas.openxmlformats.org/package/2006/relationships",
    relType =
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
  const styleXml = `${xmlHeader}<w:styles xmlns:w="${w}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="100" w:line="360" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体"/><w:sz w:val="24"/><w:lang w:eastAsia="zh-CN"/></w:rPr></w:style>${["Title", "Heading1", "Heading2"].map((name, i) => `<w:style w:type="paragraph" w:styleId="${name}"><w:name w:val="${i ? "heading " + i : "Title"}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="240"/>${i ? `<w:outlineLvl w:val="${i - 1}"/>` : '<w:jc w:val="center"/>'}</w:pPr><w:rPr><w:rFonts w:eastAsia="黑体"/><w:b/><w:sz w:val="${[44, 36, 30][i]}"/></w:rPr></w:style>`).join("")}</w:styles>`;
  const chunks: string[] = [];
  function paragraph(
    text: string,
    style = "",
    page = false,
    annotation = false,
  ) {
    const content = escapeXml(text)
      .replaceAll("\t", '</w:t><w:tab/><w:t xml:space="preserve">')
      .replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
    chunks.push(
      `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${page ? "<w:pageBreakBefore/>" : ""}${!style && !annotation ? '<w:ind w:firstLineChars="200"/>' : ""}</w:pPr><w:r>${annotation ? '<w:rPr><w:color w:val="52665A"/><w:sz w:val="20"/></w:rPr>' : ""}<w:t xml:space="preserve">${content}</w:t></w:r></w:p>`,
    );
  }
  paragraph(p.title, "Title");
  p.chapters.forEach((c, i) => {
    let page = i > 0;
    if (p.settings.volumes && c.newVolume && c.volume) {
      paragraph(c.volume, "Heading1", page);
      page = false;
    }
    if (p.settings.headings) {
      paragraph(c.title, p.settings.volumes ? "Heading2" : "Heading1", page);
      page = false;
    }
    for (const line of lines(c.text)) {
      paragraph(line, "", page);
      page = false;
    }
    if (p.settings.notes && c.notes.length) {
      paragraph("章末批注", "", false, true);
      for (const note of c.notes) paragraph(note, "", false, true);
    }
  });
  return packParts([
    [
      "[Content_Types].xml",
      `${xmlHeader}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    ],
    [
      "_rels/.rels",
      `${xmlHeader}<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${relType}officeDocument" Target="word/document.xml"/></Relationships>`,
    ],
    [
      "word/_rels/document.xml.rels",
      `${xmlHeader}<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${relType}styles" Target="styles.xml"/></Relationships>`,
    ],
    ["word/styles.xml", styleXml],
    [
      "word/document.xml",
      `${xmlHeader}<w:document xmlns:w="${w}"><w:body>${chunks.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    ],
  ]);
}
export function renderEdition(p: Publication): Buffer {
  if (!validPublication(p)) throw Error("导出数据无效。");
  switch (p.settings.format) {
    case "txt":
      return plain(p, false);
    case "md":
      return plain(p, true);
    case "html":
      return html(p);
    case "epub":
      return epub(p);
    case "docx":
      return docx(p);
  }
}
export function editionName(p: Publication) {
  return fileStem(p.title) + (p.rough ? "-粗稿" : "");
}
export async function writeEdition(p: Publication, destination: string) {
  if (!validPublication(p)) throw Error("导出数据无效。");
  const ext = "." + p.settings.format;
  if (!p.settings.split) {
    const name = destination.toLowerCase().endsWith(ext)
      ? destination
      : destination + ext;
    const data = renderEdition(p);
    if (
      name !== destination ||
      fs.lstatSync(name, { throwIfNoEntry: false })?.isSymbolicLink()
    )
      await fs.promises.writeFile(name, data, { flag: "wx" });
    else await fs.promises.writeFile(name, data);
    return name;
  }
  const folder = await fs.promises.mkdtemp(
    path.join(destination, editionName(p) + "-"),
  );
  for (const [index, c] of p.chapters.entries()) {
    const name =
      String(index + 1).padStart(4, "0") +
      (p.settings.headings ? "-" + fileStem(c.title) : "") +
      ext;
    try {
      const bytes = renderEdition({
        ...p,
        chapters: [{ ...c, newVolume: true }],
      });
      await fs.promises.writeFile(path.join(folder, name), bytes, {
        flag: "wx",
      });
    } catch {
      throw Error(`已导出 ${index} 章，写入 ${name} 失败，请检查 ${folder}`);
    }
  }
  return folder;
}
