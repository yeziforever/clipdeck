import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { verifyHmacPayload } from "@/lib/security/crypto";
import {
  getStorageProvider,
  GoogleDriveStorageProvider,
  type SignedReadKind,
} from "@/lib/storage";
import {
  getCachedFile,
  scheduleCacheWarm,
} from "@/lib/storage/local-cache";

type GDriveObjectToken = {
  op: "gdrive_get_object";
  key: string;
  kind: SignedReadKind;
  exp: number;
  filename?: string;
};

function guessContentType(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return "application/octet-stream";
}

function parseByteRange(
  rangeHeader: string | null,
  totalSize: number
): { start: number; end: number } | null {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;

  let start: number;
  let end: number;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Math.min(Number(rawEnd), totalSize - 1) : totalSize - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= totalSize ||
    end < start
  ) {
    return null;
  }
  return { start, end };
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const secret =
    process.env.SHARE_SESSION_SECRET ?? "dev-local-storage-signing-secret";
  const payload = verifyHmacPayload<GDriveObjectToken>(token, secret);
  if (
    !payload ||
    payload.op !== "gdrive_get_object" ||
    payload.exp < Math.floor(Date.now() / 1000)
  ) {
    return NextResponse.json(
      { error: "Invalid or expired media token" },
      { status: 403 }
    );
  }

  const provider = getStorageProvider();
  if (!(provider instanceof GoogleDriveStorageProvider)) {
    return NextResponse.json(
      { error: "Google Drive storage is not active" },
      { status: 400 }
    );
  }

  const rangeHeader = request.headers.get("range");

  // Fast path: serve directly from local SSD cache (<5ms Range 206 instead of ~900ms Drive API)
  const cached = await getCachedFile(payload.key);
  if (cached) {
    const headers = new Headers();
    headers.set("Content-Type", guessContentType(payload.key));
    headers.set("Accept-Ranges", "bytes");
    headers.set("X-ClipDeck-Cache", "HIT");
    headers.set(
      "Cache-Control",
      payload.kind === "poster" || payload.kind === "sprite"
        ? "public, max-age=7200"
        : "private, max-age=300"
    );
    if (payload.kind === "download" && payload.filename) {
      const safeName = payload.filename.replace(/[\r\n"]/g, "_");
      headers.set("Content-Disposition", `attachment; filename="${safeName}"`);
    }

    const byteRange = parseByteRange(rangeHeader, cached.sizeBytes);
    if (byteRange) {
      const { start, end } = byteRange;
      headers.set("Content-Range", `bytes ${start}-${end}/${cached.sizeBytes}`);
      headers.set("Content-Length", String(end - start + 1));
      const stream = Readable.toWeb(
        createReadStream(cached.filePath, { start, end })
      ) as ReadableStream;
      return new NextResponse(stream, { status: 206, headers });
    }

    headers.set("Content-Length", String(cached.sizeBytes));
    const stream = Readable.toWeb(
      createReadStream(cached.filePath)
    ) as ReadableStream;
    return new NextResponse(stream, { status: 200, headers });
  }

  // Cache MISS: stream immediately from Google Drive, and warm local SSD cache in background
  const result = await provider.fetchObjectStream(payload.key, rangeHeader);
  if (!result) {
    return NextResponse.json({ error: "Object not found" }, { status: 404 });
  }

  const { upstream, info } = result;
  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json(
      { error: `Google Drive stream error (${upstream.status})` },
      { status: upstream.status }
    );
  }

  if (payload.kind !== "download") {
    scheduleCacheWarm(payload.key, info.sizeBytes, async () => {
      const full = await provider.fetchObjectStream(payload.key, null);
      if (!full || !full.upstream.ok || !full.upstream.body) return null;
      return full.upstream.body;
    });
  }

  const headers = new Headers();
  headers.set(
    "Content-Type",
    upstream.headers.get("content-type") ?? info.contentType
  );
  headers.set("Accept-Ranges", "bytes");
  headers.set("X-ClipDeck-Cache", "MISS");

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);

  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);

  if (payload.kind === "poster" || payload.kind === "sprite") {
    headers.set("Cache-Control", "public, max-age=7200");
  } else {
    headers.set("Cache-Control", "private, max-age=300");
  }

  if (payload.kind === "download" && payload.filename) {
    const safeName = payload.filename.replace(/[\r\n"]/g, "_");
    headers.set("Content-Disposition", `attachment; filename="${safeName}"`);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
}
