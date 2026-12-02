import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { workspaceMembers, workspaces } from "@/db/schema";
import { getServerSession } from "@/lib/auth";
import { createWorkspaceSchema } from "@/lib/schemas/workspace";

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "workspace"
  );
}

export async function GET() {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const rows = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      storageQuotaBytes: workspaces.storageQuotaBytes,
      storageUsedBytes: workspaces.storageUsedBytes,
      role: workspaceMembers.role,
      createdAt: workspaces.createdAt,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, session.user.id));

  return NextResponse.json({ workspaces: rows });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = createWorkspaceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const db = getDb();
  const slug =
    parsed.data.slug ??
    `${slugify(parsed.data.name)}-${Math.random().toString(36).slice(2, 6)}`;

  const [created] = await db
    .insert(workspaces)
    .values({
      name: parsed.data.name,
      slug,
    })
    .returning();

  if (!created) {
    return NextResponse.json(
      { error: "Failed to create workspace" },
      { status: 500 }
    );
  }

  await db.insert(workspaceMembers).values({
    workspaceId: created.id,
    userId: session.user.id,
    role: "owner",
  });

  return NextResponse.json({ workspace: created }, { status: 201 });
}
