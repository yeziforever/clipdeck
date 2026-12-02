import { NextResponse } from "next/server";
import { verifyHmacPayload } from "@/lib/security/crypto";
import { getStorageProvider, GoogleDriveStorageProvider } from "@/lib/storage";

type GDrivePartToken = {
  op: "gdrive_put_part";
  key: string;
  uploadId: string;
  partNumber: number;
  exp: number;
};

export async function PUT(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const secret =
    process.env.SHARE_SESSION_SECRET ?? "dev-local-storage-signing-secret";
  const payload = verifyHmacPayload<GDrivePartToken>(token, secret);
  if (
    !payload ||
    payload.op !== "gdrive_put_part" ||
    payload.exp < Math.floor(Date.now() / 1000)
  ) {
    return NextResponse.json(
      { error: "Invalid or expired upload token" },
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

  const bytes = Buffer.from(await request.arrayBuffer());
  const { etag } = await provider.writeUploadPart(
    payload.uploadId,
    payload.partNumber,
    bytes
  );

  return new NextResponse(null, {
    status: 200,
    headers: { ETag: etag },
  });
}
