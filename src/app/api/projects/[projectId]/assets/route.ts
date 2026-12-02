import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import { listProjectAssets } from "@/lib/review/service";

const uuidSchema = z.string().uuid();
const statusSchema = z
  .enum(["needs_review", "in_progress", "revisions", "approved"])
  .optional();

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const url = new URL(request.url);
  const workspaceId = url.searchParams.get("workspaceId");
  const folderId = url.searchParams.get("folderId");
  const statusParam = url.searchParams.get("status") ?? undefined;
  const search = url.searchParams.get("q") ?? undefined;
  const includeDeleted = url.searchParams.get("includeDeleted") === "true";

  if (
    !uuidSchema.safeParse(projectId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid projectId and workspaceId are required" },
      { status: 400 }
    );
  }

  const parsedStatus = statusSchema.safeParse(statusParam);
  if (!parsedStatus.success) {
    return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
  }

  try {
    const items = await listProjectAssets({
      userId: session.user.id,
      workspaceId: workspaceId!,
      projectId,
      folderId: folderId && uuidSchema.safeParse(folderId).success ? folderId : null,
      status: parsedStatus.data,
      search,
      includeDeleted,
    });
    return NextResponse.json({ assets: items });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    throw err;
  }
}
