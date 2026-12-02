import { NextResponse } from "next/server";
import { verifyHmacPayload } from "@/lib/security/crypto";
import {
  getStorageProvider,
  GoogleDriveStorageProvider,
  type SignedReadKind,
} from "@/lib/storage";

type GDriveObjectToken = {
  op: "gdrive_get_object";
  key: string;
  kind: SignedReadKind;
  exp: number;
  filename?: string;
};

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

  const headers = new Headers();
  headers.set(
    "Content-Type",
    upstream.headers.get("content-type") ?? info.contentType
  );
  headers.set("Accept-Ranges", "bytes");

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
