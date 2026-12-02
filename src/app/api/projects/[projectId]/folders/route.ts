import { NextResponse } from "next/server";
import { z } from "zod";
import { withWorkspace } from "@/db/scope";
import { getServerSession } from "@/lib/auth";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";
import { createFolderSchema } from "@/lib/schemas/workspace";

const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  const parsedProj = uuidSchema.safeParse(projectId);
  const parsedWs = uuidSchema.safeParse(workspaceId);
  if (!parsedProj.success || !parsedWs.success) {
    return NextResponse.json(
      { error: "Valid projectId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId: parsedWs.data,
      action: "project:read",
    });
    const list = await withWorkspace(parsedWs.data).listFolders(parsedProj.data);
    return NextResponse.json({ folders: list });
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

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const parsedProj = uuidSchema.safeParse(projectId);
  if (!parsedProj.success) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = createFolderSchema.safeParse(rawBody);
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
      action: "folder:create",
    });
    const created = await withWorkspace(parsed.data.workspaceId).createFolder({
      projectId: parsedProj.data,
      name: parsed.data.name,
      parentId: parsed.data.parentId ?? null,
    });
    if (!created) {
      return NextResponse.json(
        { error: "Project not found in workspace" },
        { status: 404 }
      );
    }
    return NextResponse.json({ folder: created }, { status: 201 });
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
