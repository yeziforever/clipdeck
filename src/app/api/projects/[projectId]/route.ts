import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { projects } from "@/db/schema";
import { getServerSession } from "@/lib/auth";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";

const uuidSchema = z.string().uuid();
const renameProjectSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1, "Project name is required").max(120),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  if (!uuidSchema.safeParse(projectId).success) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = renameProjectSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  try {
    await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId: parsed.data.workspaceId,
      action: "project:create",
    });

    const db = getDb();
    const [updated] = await db
      .update(projects)
      .set({ name: parsed.data.name })
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.workspaceId, parsed.data.workspaceId),
          isNull(projects.deletedAt)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({ project: updated });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (
    !uuidSchema.safeParse(projectId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid projectId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId: workspaceId!,
      action: "project:create",
    });

    const db = getDb();
    const activeProjects = await db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.workspaceId, workspaceId!),
          isNull(projects.deletedAt)
        )
      );

    if (activeProjects.length <= 1) {
      return NextResponse.json(
        { error: "Cannot delete your only remaining project in this workspace." },
        { status: 400 }
      );
    }

    const [deleted] = await db
      .update(projects)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.workspaceId, workspaceId!),
          isNull(projects.deletedAt)
        )
      )
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const fallbackProjectId =
      activeProjects.find((p) => p.id !== projectId)?.id ?? null;

    return NextResponse.json({
      deleted: true,
      projectId,
      fallbackProjectId,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
