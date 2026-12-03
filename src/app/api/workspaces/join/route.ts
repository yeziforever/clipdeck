import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { getServerSession } from "@/lib/auth";
import { verifyHmacPayload } from "@/lib/security/crypto";

const joinSchema = z.object({
  token: z.string().min(10),
});

type WorkspaceInviteToken = {
  op: "workspace_invite";
  workspaceId: string;
  workspaceName?: string;
  exp: number;
};

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = joinSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid invite token" },
      { status: 400 }
    );
  }

  const secret =
    process.env.SHARE_SESSION_SECRET ?? "dev-local-storage-signing-secret";
  const payload = verifyHmacPayload<WorkspaceInviteToken>(
    parsed.data.token,
    secret
  );

  if (
    !payload ||
    payload.op !== "workspace_invite" ||
    !payload.workspaceId ||
    payload.exp < Math.floor(Date.now() / 1000)
  ) {
    return NextResponse.json(
      { error: "This invite link is invalid or has expired." },
      { status: 403 }
    );
  }

  const db = getDb();
  await db
    .insert(workspaceMembers)
    .values({
      workspaceId: payload.workspaceId,
      userId: session.user.id,
      role: "member",
    })
    .onConflictDoNothing();

  const projects = await withWorkspace(payload.workspaceId, db).listProjects();
  const firstProjectId = projects[0]?.id ?? null;

  return NextResponse.json({
    joined: true,
    workspaceId: payload.workspaceId,
    workspaceName: payload.workspaceName ?? "Workspace",
    projectId: firstProjectId,
  });
}
