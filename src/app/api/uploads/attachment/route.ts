import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MiB

const ALLOWED_MIME_PREFIXES = ["image/"] as const;
const ALLOWED_EXACT_MIMES = new Set(["application/pdf"]);

function isAllowedMime(mime: string): boolean {
  if (ALLOWED_EXACT_MIMES.has(mime)) return true;
  return ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));
}

function extForMime(mime: string, filename: string): string {
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  if (mime === "image/jpeg" || mime === "image/jpg") return "jpg";
  const fromName = filename.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
  return fromName || "bin";
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const contentType = file.type || "application/octet-stream";
  if (!isAllowedMime(contentType)) {
    return NextResponse.json(
      { error: "Only photos (PNG, JPG, WebP, GIF) and PDFs are supported." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
    return NextResponse.json(
      { error: "Attachment must be 5 MB or smaller." },
      { status: 413 }
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = extForMime(contentType, file.name);
  const id = randomUUID();
  const key = `attachments/${session.user.id}/${id}.${ext}`;

  const storage = getStorageProvider();
  await storage.putObject({
    key,
    body: bytes,
    contentType,
    cacheControl: "public, max-age=2592000, immutable",
  });

  const signed = await storage.getSignedReadUrl({
    key,
    kind: "poster",
    expiresInSeconds: 2_592_000, // 30 days
  });

  return NextResponse.json({
    url: signed.url,
    name: file.name,
    kind: contentType === "application/pdf" ? "pdf" : "image",
    sizeBytes: file.size,
  });
}
