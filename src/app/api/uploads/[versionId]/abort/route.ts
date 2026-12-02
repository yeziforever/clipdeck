import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import { abortUploadSchema } from "@/lib/schemas/upload";
import { abortAssetUpload, UploadNotFoundError } from "@/lib/upload/service";

const uuidSchema = z.string().uuid();

export async function POST(
  request: Request,
  context: { params: Promise<{ versionId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { versionId } = await context.params;
  if (!uuidSchema.safeParse(versionId).success) {
    return NextResponse.json({ error: "Invalid versionId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = abortUploadSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  try {
    const version = await abortAssetUpload({
      userId: session.user.id,
      workspaceId: parsed.data.workspaceId,
      versionId,
      reason: parsed.data.reason,
    });
    return NextResponse.json({ version });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof UploadNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
