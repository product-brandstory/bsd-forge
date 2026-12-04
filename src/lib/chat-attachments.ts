import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { assertInsideWorkspace } from "@/lib/paths";
import type { ChatFile, ChatImage } from "@/lib/types";

function safeExt(name: string, mimeType: string) {
  const fromName = path.extname(name).replace(/^\./, "").toLowerCase();
  if (fromName && /^[a-z0-9]{1,12}$/i.test(fromName)) return fromName;
  const mime = (mimeType || "").toLowerCase();
  if (mime === "image/jpeg" || mime === "image/jpg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  if (mime === "application/pdf") return "pdf";
  if (mime === "application/zip" || mime === "application/x-zip-compressed") {
    return "zip";
  }
  return "bin";
}

export type UploadedAttachment = {
  id: string;
  name: string;
  mimeType: string;
  path: string;
  size: number;
  kind: "image" | "file";
  width?: number;
  height?: number;
};

/**
 * Persist a raw upload into `.forge/attachments/` (multipart / binary — not base64 JSON).
 */
export async function saveUploadedAttachment(
  workspacePath: string,
  input: {
    name: string;
    mimeType: string;
    bytes: Buffer;
    kind?: "image" | "file";
    width?: number;
    height?: number;
  },
): Promise<UploadedAttachment> {
  const dir = path.join(workspacePath, ".forge", "attachments");
  await fs.mkdir(dir, { recursive: true });

  const id = nanoid(10);
  const mimeType = (input.mimeType || "application/octet-stream").toLowerCase();
  const kind =
    input.kind ||
    (mimeType.startsWith("image/") ? ("image" as const) : ("file" as const));
  const filename = `${id}.${safeExt(input.name, mimeType)}`;
  const abs = assertInsideWorkspace(workspacePath, `.forge/attachments/${filename}`);
  await fs.writeFile(abs, input.bytes);

  return {
    id,
    name: input.name.trim() || filename,
    mimeType,
    path: `.forge/attachments/${filename}`,
    size: input.bytes.byteLength,
    kind,
    width: input.width,
    height: input.height,
  };
}

export function uploadedToChatImage(a: UploadedAttachment): ChatImage {
  return {
    id: a.id,
    name: a.name,
    mimeType: a.mimeType,
    path: a.path,
    width: a.width,
    height: a.height,
  };
}

export function uploadedToChatFile(a: UploadedAttachment): ChatFile {
  return {
    id: a.id,
    name: a.name,
    mimeType: a.mimeType,
    path: a.path,
    size: a.size,
  };
}

/** Load image bytes from workspace for vision / SDK. */
export async function readWorkspaceImageAsIncoming(
  workspacePath: string,
  image: ChatImage,
): Promise<{ name: string; mimeType: string; data: string; width?: number; height?: number } | null> {
  if (!image.path) return null;
  try {
    const abs = assertInsideWorkspace(workspacePath, image.path);
    const buf = await fs.readFile(abs);
    return {
      name: image.name,
      mimeType: image.mimeType || "image/png",
      data: buf.toString("base64"),
      width: image.width,
      height: image.height,
    };
  } catch {
    return null;
  }
}
