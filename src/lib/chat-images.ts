import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import type { ChatImage, IncomingImage } from "@/lib/types";

function normalizeMime(mimeType: string) {
  const mime = (mimeType || "application/octet-stream").toLowerCase();
  if (mime === "image/jpg") return "image/jpeg";
  return mime;
}

function extensionForMime(mimeType: string, name?: string) {
  const fromName = name
    ? name.includes(".")
      ? name.split(".").pop()?.toLowerCase()
      : ""
    : "";
  if (fromName && /^[a-z0-9]{1,12}$/i.test(fromName)) return fromName;

  const mime = normalizeMime(mimeType);
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  if (mime === "image/svg+xml") return "svg";
  if (mime === "image/avif") return "avif";
  if (mime === "image/bmp") return "bmp";
  if (mime === "image/heic" || mime === "image/heif") return "heic";
  if (mime.startsWith("image/")) return mime.slice(6).split("+")[0] || "bin";
  return "bin";
}

/** Accept any image payload — no count/size caps. */
export function validateIncomingImages(images: IncomingImage[]): IncomingImage[] {
  if (!Array.isArray(images)) return [];

  return images.map((image, index) => {
    if (!image.data || typeof image.data !== "string") {
      throw new Error(`Image ${index + 1} is missing data`);
    }
    const mimeType = normalizeMime(image.mimeType || "image/png");
    return {
      name: (image.name || `image-${index + 1}`).trim() || `image-${index + 1}`,
      mimeType,
      data: image.data.replace(/^data:[^;]+;base64,/, ""),
      width: image.width,
      height: image.height,
    };
  });
}

export async function persistChatImages(
  workspacePath: string,
  images: IncomingImage[],
): Promise<ChatImage[]> {
  if (!images.length) return [];

  const dir = path.join(workspacePath, ".forge", "attachments");
  await fs.mkdir(dir, { recursive: true });

  const saved: ChatImage[] = [];
  for (const image of images) {
    const id = nanoid(10);
    const filename = `${id}.${extensionForMime(image.mimeType, image.name)}`;
    const abs = path.join(dir, filename);
    await fs.writeFile(abs, Buffer.from(image.data, "base64"));

    saved.push({
      id,
      name: image.name,
      mimeType: image.mimeType,
      path: `.forge/attachments/${filename}`,
      previewUrl: `data:${image.mimeType};base64,${image.data}`,
      width: image.width,
      height: image.height,
    });
  }

  return saved;
}

export function toSdkImages(images: IncomingImage[]) {
  return images.map((image) => ({
    data: image.data,
    mimeType: image.mimeType,
    dimension:
      image.width && image.height
        ? { width: image.width, height: image.height }
        : undefined,
  }));
}
