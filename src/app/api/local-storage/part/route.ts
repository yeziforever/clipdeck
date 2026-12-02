import { NextResponse } from "next/server";
import { verifyHmacPayload } from "@/lib/security/crypto";
import { LocalDiskStorageProvider } from "@/lib/storage/local";

interface PartTokenPayload extends Record<string, unknown> {
  op: "put_part";
  key: string;
  uploadId: string;
  partNumber: number;
  exp: number;
}

export async function PUT(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing upload token" }, { status: 401 });
  }

  const secret =
    process.env.SHARE_SESSION_SECRET ?? "dev-local-storage-signing-secret";
  const payload = verifyHmacPayload<PartTokenPayload>(token, secret);
  if (!payload || payload.op !== "put_part") {
    return NextResponse.json(
      { error: "Invalid or expired upload token" },
      { status: 403 }
    );
  }

  const arrayBuffer = await request.arrayBuffer();
  const storage = new LocalDiskStorageProvider();
  const { etag } = await storage.writeUploadPart(
    payload.uploadId,
    payload.partNumber,
    Buffer.from(arrayBuffer)
  );

  return new NextResponse(null, {
    status: 200,
    headers: {
      ETag: etag,
    },
  });
}
