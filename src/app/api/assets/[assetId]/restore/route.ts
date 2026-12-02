import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import { restoreAsset, ReviewNotFoundError } from "@/lib/review/service";

const uuidSchema = z.string().uuid();
const restoreSchema = z.object({ workspaceId: z.string().uuid() });

export async function POST(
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
  const parsed = restoreSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Valid workspaceId is required" },
      { status: 400 }
    );
  }

  try {
    const asset = await restoreAsset({
      userId: session.user.id,
      workspaceId: parsed.data.workspaceId,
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
