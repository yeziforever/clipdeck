import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import {
  ReviewNotFoundError,
  softDeleteAsset,
  updateAsset,
} from "@/lib/review/service";

const uuidSchema = z.string().uuid();

const patchAssetSchema = z.object({
  workspaceId: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  folderId: z.string().uuid().nullable().optional(),
  reviewStatus: z
    .enum(["needs_review", "in_progress", "revisions", "approved"])
    .optional(),
  activeVersionId: z.string().uuid().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { assetId } = await context.params;
  if (!uuidSchema.safeParse(assetId).success) {
    return NextResponse.json({ error: "Invalid assetId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = patchAssetSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  try {
    const asset = await updateAsset({
      userId: session.user.id,
      assetId,
      ...parsed.data,
    });
    return NextResponse.json({ asset });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof ReviewNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { assetId } = await context.params;
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (
    !uuidSchema.safeParse(assetId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid assetId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    const asset = await softDeleteAsset({
      userId: session.user.id,
      workspaceId: workspaceId!,
      assetId,
    });
    return NextResponse.json({ asset });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof ReviewNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
