import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
const distDir = path.join(ROOT, "dist");
const outPath = path.join(distDir, `dm-notifier-for-google-chat-v${manifest.version}.zip`);

const RUNTIME_FILES = [
  "manifest.json",
  "background.js",
  "avatar.js",
  "bridge.js",
  "classify.js",
  "inject.js",
  "options.html",
  "options.js",
  "options.css",
  "sound.html",
  "sound.js",
  "dm.mp3",
  "LICENSE"
];

function collectRuntimePaths() {
  const entries = [...RUNTIME_FILES];

  const iconsDir = path.join(ROOT, "icons");
  for (const name of fs.readdirSync(iconsDir).sort()) {
    if (name.endsWith(".png")) entries.push(`icons/${name}`);
  }

  const localesDir = path.join(ROOT, "_locales");
  for (const locale of fs.readdirSync(localesDir).sort()) {
    const messagesPath = path.join(localesDir, locale, "messages.json");
    if (fs.existsSync(messagesPath)) entries.push(`_locales/${locale}/messages.json`);
  }

  for (const rel of entries) {
    if (rel.includes("\\")) throw new Error(`Invalid backslash in ZIP entry path: ${rel}`);
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) throw new Error(`Missing runtime file: ${rel}`);
  }

  return entries;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const time = ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { time, dosDate };
}

function buildZip(relPaths) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const rel of relPaths) {
    const full = path.join(ROOT, rel);
    const data = fs.readFileSync(full);
    const stat = fs.statSync(full);
    const { time, dosDate } = dosDateTime(stat.mtime);
    const nameBuf = Buffer.from(rel, "utf8");
    const crc = crc32(data);
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = compressed.length < data.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? compressed : data;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(relPaths.length, 8);
  eocd.writeUInt16LE(relPaths.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function readZipCentralDirectory(zipBuf) {
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= 0; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("ZIP EOCD not found");
  const entryCount = zipBuf.readUInt16LE(eocdOffset + 10);
  let pos = zipBuf.readUInt32LE(eocdOffset + 16);
  const names = [];
  for (let i = 0; i < entryCount; i++) {
    if (zipBuf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error(`Invalid central directory signature at offset ${pos}`);
    }
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const name = zipBuf.slice(pos + 46, pos + 46 + nameLen).toString("utf8");
    names.push(name);
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

const files = collectRuntimePaths();
fs.mkdirSync(distDir, { recursive: true });
const zipBuffer = buildZip(files);
fs.writeFileSync(outPath, zipBuffer);

const verifiedNames = readZipCentralDirectory(fs.readFileSync(outPath));
for (const name of verifiedNames) {
  if (name.includes("\\")) throw new Error(`Backslash found in ZIP entry: ${name}`);
  if (name === "test.js" || name.startsWith("docs/") || name.startsWith("scripts/") || name === "README.md") {
    throw new Error(`Non-runtime file included in ZIP: ${name}`);
  }
}

console.log(`Created ${path.relative(ROOT, outPath)} (${zipBuffer.length} bytes, ${verifiedNames.length} entries):`);
for (const name of verifiedNames) console.log(`  - ${name}`);
