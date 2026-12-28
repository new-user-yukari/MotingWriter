import { crc32, deflateRawSync } from "node:zlib";
// ZIP32 container for the generated Office and EPUB parts. Names are fixed ASCII paths.
export function packParts(parts: [string, string][]) {
  if (parts.length >= 65535) throw Error("单文件章节过多，请分卷导出。");
  const records: Buffer[] = [],
    directory: Buffer[] = [];
  let offset = 0,
    dirLength = 0;
  for (const [path, text] of parts) {
    const name = Buffer.from(path),
      raw = Buffer.from(text),
      store = path === "mimetype";
    const bytes = store ? raw : deflateRawSync(raw, { level: 5 });
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(store ? 0 : 8, 8);
    local.writeUInt16LE(33, 12);
    local.writeUInt32LE(crc32(raw), 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(offset, 42);
    records.push(local, name, bytes);
    directory.push(central, name);
    dirLength += central.length + name.length;
    offset += local.length + name.length + bytes.length;
    if (offset + dirLength >= 0xffffffff) throw Error("文件过大，请按卷导出。");
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(dirLength, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...records, ...directory, end]);
}
