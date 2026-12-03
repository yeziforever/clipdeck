import { and, asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { users, workspaceMembers, workspaces } from "@/db/schema";
import { getServerSession } from "@/lib/auth";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";
import { signHmacPayload } from "@/lib/security/crypto";

const uuidSchema = z.string().uuid();
const inviteMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid editor email address"),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { workspaceId } = await context.params;
  if (!uuidSchema.safeParse(workspaceId).success) {
    return NextResponse.json({ error: "Invalid workspaceId" }, { status: 400 });
  }

  try {
    const membership = await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId,
      action: "project:read",
    });

    const db = getDb();
    const rows = await db
      .select({
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        createdAt: workspaceMembers.createdAt,
        name: users.name,
        email: users.email,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(workspaceMembers.userId, users.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId))
      .orderBy(asc(workspaceMembers.createdAt));

    let invitePath: string | null = null;
    if (membership.role === "owner") {
      const [ws] = await db
        .select({ name: workspaces.name })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1);
      const secret =
        process.env.SHARE_SESSION_SECRET ?? "dev-local-storage-signing-secret";
      const token = signHmacPayload(
        {
          op: "workspace_invite",
          workspaceId,
          workspaceName: ws?.name ?? "ClipDeck Studio",
          exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60, // 7 days
        },
        secret
      );
      invitePath = `/join?token=${encodeURIComponent(token)}`;
    }

    return NextResponse.json({
      members: rows,
      myRole: membership.role,
      invitePath,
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

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { workspaceId } = await context.params;
  if (!uuidSchema.safeParse(workspaceId).success) {
    return NextResponse.json({ error: "Invalid workspaceId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = inviteMemberSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email" },
      { status: 400 }
    );
  }

  try {
    const membership = await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId,
      action: "project:read",
    });
    if (membership.role !== "owner") {
      return NextResponse.json(
        { error: "Only workspace owners can add editors" },
        { status: 403 }
      );
    }

    const db = getDb();
    const normalizedEmail = parsed.data.email.toLowerCase();
    const [targetUser] = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);

    if (!targetUser) {
      return NextResponse.json(
        {
          error:
            "No ClipDeck account found for that email yet. Ask your editor to sign up first, then add them here.",
        },
        { status: 404 }
      );
    }

    await db
      .insert(workspaceMembers)
      .values({
        workspaceId,
        userId: targetUser.id,
        role: "member",
      })
      .onConflictDoNothing();

    return NextResponse.json(
      {
        member: {
          userId: targetUser.id,
          name: targetUser.name,
          email: targetUser.email,
          role: "member" as const,
        },
      },
      { status: 201 }
    );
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
  context: { params: Promise<{ workspaceId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { workspaceId } = await context.params;
  const targetUserId = new URL(request.url).searchParams.get("userId");
  if (!uuidSchema.safeParse(workspaceId).success || !targetUserId) {
    return NextResponse.json(
      { error: "Valid workspaceId and userId are required" },
      { status: 400 }
    );
  }

  try {
    const membership = await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId,
      action: "project:read",
    });
    if (membership.role !== "owner") {
      return NextResponse.json(
        { error: "Only workspace owners can remove editors" },
        { status: 403 }
      );
    }
    if (targetUserId === session.user.id) {
      return NextResponse.json(
        { error: "Workspace owner cannot remove themselves" },
        { status: 400 }
      );
    }

    const db = getDb();
    await db
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, targetUserId)
        )
      );

    return NextResponse.json({ removed: true, userId: targetUserId });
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
