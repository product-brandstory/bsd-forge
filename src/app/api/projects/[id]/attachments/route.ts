import { NextResponse } from "next/server";
import { saveUploadedAttachment } from "@/lib/chat-attachments";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

/**
 * Multipart upload into the project workspace.
 * Avoids base64-in-JSON chat bodies that trigger reverse-proxy HTTP 413.
 *
 * Form fields:
 * - file: Blob/File (required)
 * - name, mimeType, kind, width, height (optional)
 */
export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart form upload" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  const blob = file as File;
  const buf = Buffer.from(await blob.arrayBuffer());
  if (!buf.byteLength) {
    return NextResponse.json({ error: "Empty file" }, { status: 400 });
  }

  const name =
    String(form.get("name") || blob.name || "upload").trim() || "upload";
  const mimeType =
    String(form.get("mimeType") || blob.type || "application/octet-stream").trim() ||
    "application/octet-stream";
  const kindRaw = String(form.get("kind") || "").trim().toLowerCase();
  const kind =
    kindRaw === "image" || kindRaw === "file"
      ? (kindRaw as "image" | "file")
      : undefined;
  const width = Number(form.get("width") || "") || undefined;
  const height = Number(form.get("height") || "") || undefined;

  try {
    const uploaded = await saveUploadedAttachment(
      access.project.workspacePath,
      {
        name,
        mimeType,
        bytes: buf,
        kind,
        width,
        height,
      },
    );
    return NextResponse.json({ ok: true, attachment: uploaded });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not save attachment",
      },
      { status: 500 },
    );
  }
}
