import fs from "node:fs/promises";
import path from "node:path";
import { assertInsideWorkspace } from "@/lib/paths";

/** Same skip set as the Files panel tree. */
const SKIP = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".turbo",
  ".cache",
]);

type ZipEntry = {
  name: string;
  data: Buffer;
  crc: number;
  size: number;
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

async function collectFiles(
  workspace: string,
  relative = "",
  depth = 0,
): Promise<ZipEntry[]> {
  if (depth > 12) return [];

  const abs = relative
    ? assertInsideWorkspace(workspace, relative)
    : path.resolve(workspace);

  let entries;
  try {
    entries = await fs.readdir(abs, { withFileTypes: true });
  } catch {
    return [];
  }

  const out: ZipEntry[] = [];

  for (const entry of entries) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
    const childRel = relative ? `${relative}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      out.push(...(await collectFiles(workspace, childRel, depth + 1)));
      continue;
    }
    if (!entry.isFile()) continue;

    const fileAbs = assertInsideWorkspace(workspace, childRel);
    const data = await fs.readFile(fileAbs);
    out.push({
      name: childRel.replace(/\\/g, "/"),
      data,
      crc: crc32(data),
      size: data.length,
    });
  }

  return out;
}

function u16(n: number) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n, 0);
  return b;
}

function u32(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0, 0);
  return b;
}

/** Build an uncompressed (store) ZIP of the visible project files. */
export async function zipWorkspace(workspacePath: string): Promise<Buffer> {
  const files = await collectFiles(workspacePath);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const localHeader = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(file.crc),
      u32(file.size),
      u32(file.size),
      u16(nameBuf.length),
      u16(0),
      nameBuf,
    ]);

    localParts.push(localHeader, file.data);

    const central = Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(file.crc),
      u32(file.size),
      u32(file.size),
      u16(nameBuf.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nameBuf,
    ]);
    centralParts.push(central);
    offset += localHeader.length + file.data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralDir.length),
    u32(offset),
    u16(0),
  ]);

  return Buffer.concat([...localParts, centralDir, end]);
}

export function zipDownloadName(projectName: string) {
  const base =
    projectName
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "project";
  return `${base}.zip`;
}
