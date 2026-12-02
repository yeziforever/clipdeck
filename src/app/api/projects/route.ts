import { NextResponse } from "next/server";
import { z } from "zod";
import { withWorkspace } from "@/db/scope";
import { getServerSession } from "@/lib/auth";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";
import { createProjectSchema } from "@/lib/schemas/workspace";

const workspaceIdQuerySchema = z.string().uuid();

export async function GET(request: Request) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  const parsedId = workspaceIdQuerySchema.safeParse(workspaceId);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Valid workspaceId query parameter is required" },
      { status: 400 }
    );
  }

  try {
    await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId: parsedId.data,
      action: "project:read",
    });
    const list = await withWorkspace(parsedId.data).listProjects();
    return NextResponse.json({ projects: list });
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

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(rawBody);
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
    const created = await withWorkspace(parsed.data.workspaceId).createProject({
      name: parsed.data.name,
      accentColor: parsed.data.accentColor,
    });
    return NextResponse.json({ project: created }, { status: 201 });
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
