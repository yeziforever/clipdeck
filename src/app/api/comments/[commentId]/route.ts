import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import {
  ReviewNotFoundError,
  softDeleteComment,
  updateComment,
} from "@/lib/review/service";

const uuidSchema = z.string().uuid();
const patchCommentSchema = z.object({
  workspaceId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000).optional(),
  isResolved: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ commentId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { commentId } = await context.params;
  if (!uuidSchema.safeParse(commentId).success) {
    return NextResponse.json({ error: "Invalid commentId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = patchCommentSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  try {
    const comment = await updateComment({
      userId: session.user.id,
      commentId,
      ...parsed.data,
    });
    return NextResponse.json({ comment });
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
  context: { params: Promise<{ commentId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { commentId } = await context.params;
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (
    !uuidSchema.safeParse(commentId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid commentId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    const comment = await softDeleteComment({
      userId: session.user.id,
      workspaceId: workspaceId!,
      commentId,
    });
    return NextResponse.json({ comment });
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
