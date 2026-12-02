import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { verifyHmacPayload } from "@/lib/security/crypto";

interface ObjectTokenPayload extends Record<string, unknown> {
  op: "get";
  key: string;
  kind: "video" | "poster" | "sprite" | "download";
  filename?: string;
  exp: number;
}

function contentTypeForKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".mp4") || lower.endsWith(".mov")) return "video/mp4";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing media token" }, { status: 401 });
  }

  const secret =
    process.env.SHARE_SESSION_SECRET ?? "dev-local-storage-signing-secret";
  const payload = verifyHmacPayload<ObjectTokenPayload>(token, secret);
  if (!payload || payload.op !== "get" || !payload.key) {
    return NextResponse.json(
      { error: "Invalid or expired media token" },
      { status: 403 }
    );
  }

  const rootDir = path.resolve(
    process.env.LOCAL_STORAGE_DIR ?? "./.local-storage",
    "objects"
  );
  const safeKey = payload.key.replace(/\\/g, "/").replace(/^\/+/, "");
  const fullPath = path.resolve(rootDir, safeKey);
  if (!fullPath.startsWith(rootDir)) {
    return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
  }

  let fileSize = 0;
  try {
    const info = await stat(fullPath);
    fileSize = info.size;
  } catch {
    return NextResponse.json({ error: "Object not found" }, { status: 404 });
  }

  const contentType = contentTypeForKey(safeKey);
  const isThumb = payload.kind === "poster" || payload.kind === "sprite";
  const baseHeaders: Record<string, string> = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": isThumb ? "private, max-age=3600" : "private, no-store",
  };

  if (payload.kind === "download" && payload.filename) {
    baseHeaders["Content-Disposition"] =
      `attachment; filename="${payload.filename.replace(/"/g, "")}"`;
  }

  const rangeHeader = request.headers.get("range");
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(fileSize - 1, Number(match[2])) : fileSize - 1;
    if (start < 0 || start >= fileSize || end < start) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    const chunkSize = end - start + 1;
    const stream = createReadStream(fullPath, { start, end });
    const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

    return new NextResponse(webStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Content-Length": String(chunkSize),
      },
    });
  }

  const stream = createReadStream(fullPath);
  const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;
  return new NextResponse(webStream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(fileSize),
    },
  });
}
