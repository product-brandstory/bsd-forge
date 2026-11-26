import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import type { ChatFile, IncomingFile } from "@/lib/types";

/** ~20MB decoded — keeps JSON chat payloads workable */
export const MAX_CHAT_FILE_BYTES = 20 * 1024 * 1024;

function normalizeMime(mimeType: string) {
  return (mimeType || "application/octet-stream").toLowerCase();
}

function safeExtension(name: string, mimeType: string) {
  const fromName = path.extname(name).replace(/^\./, "").toLowerCase();
  if (fromName && /^[a-z0-9]{1,12}$/i.test(fromName)) return fromName;

  const mime = normalizeMime(mimeType);
  const map: Record<string, string> = {
    "application/pdf": "pdf",
    "application/json": "json",
    "text/plain": "txt",
    "text/csv": "csv",
    "text/markdown": "md",
    "text/html": "html",
    "application/zip": "zip",
    "application/vnd.ms-excel": "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "docx",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      "pptx",
  };
  return map[mime] || "bin";
}

export function isImageMime(mimeType: string) {
  return normalizeMime(mimeType).startsWith("image/");
}

export function validateIncomingFiles(files: IncomingFile[]): IncomingFile[] {
  if (!Array.isArray(files)) return [];

  return files.map((file, index) => {
    if (!file.data || typeof file.data !== "string") {
      throw new Error(`File ${index + 1} is missing data`);
    }
    const data = file.data.replace(/^data:[^;]+;base64,/, "");
    const bytes = Buffer.byteLength(data, "base64");
    if (bytes > MAX_CHAT_FILE_BYTES) {
      throw new Error(
        `${file.name || `File ${index + 1}`} is too large (max 20MB)`,
      );
    }
    return {
      name: (file.name || `file-${index + 1}`).trim() || `file-${index + 1}`,
      mimeType: normalizeMime(file.mimeType || "application/octet-stream"),
      data,
    };
  });
}

export async function persistChatFiles(
  workspacePath: string,
  files: IncomingFile[],
): Promise<ChatFile[]> {
  if (!files.length) return [];

  const dir = path.join(workspacePath, ".forge", "attachments");
  await fs.mkdir(dir, { recursive: true });

  const saved: ChatFile[] = [];
  for (const file of files) {
    const id = nanoid(10);
    const ext = safeExtension(file.name, file.mimeType);
    const filename = `${id}.${ext}`;
    const abs = path.join(dir, filename);
    const buf = Buffer.from(file.data, "base64");
    await fs.writeFile(abs, buf);

    saved.push({
      id,
      name: file.name,
      mimeType: file.mimeType,
      path: `.forge/attachments/${filename}`,
      size: buf.byteLength,
    });
  }

  return saved;
}

export function attachmentPromptLines(files: ChatFile[]): string {
  if (!files.length) return "";
  const lines = files.map((file) => {
    const where = file.path || file.name;
    return `- ${file.name} (${file.mimeType}) → ${where}`;
  });
  return [
    "User attached file(s) into this workspace. Read them with your tools:",
    ...lines,
  ].join("\n");
}
