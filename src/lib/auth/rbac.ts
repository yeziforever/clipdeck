import { and, eq } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { workspaceMembers } from "@/db/schema";

export type WorkspaceRole = "owner" | "member" | "guest";

export type RbacAction =
  | "workspace:manage"
  | "project:create"
  | "project:read"
  | "project:delete"
  | "folder:create"
  | "asset:upload"
  | "asset:update_status"
  | "asset:delete"
  | "asset:stream"
  | "share:manage"
  | "comment:create"
  | "comment:moderate";

const PERMISSION_MATRIX: Record<WorkspaceRole, ReadonlySet<RbacAction>> = {
  owner: new Set<RbacAction>([
    "workspace:manage",
    "project:create",
    "project:read",
    "project:delete",
    "folder:create",
    "asset:upload",
    "asset:update_status",
    "asset:delete",
    "asset:stream",
    "share:manage",
    "comment:create",
    "comment:moderate",
  ]),
  member: new Set<RbacAction>([
    "project:create",
    "project:read",
    "folder:create",
    "asset:upload",
    "asset:update_status",
    "asset:delete",
    "asset:stream",
    "share:manage",
    "comment:create",
    "comment:moderate",
  ]),
  guest: new Set<RbacAction>([
    "asset:stream",
    "comment:create",
    // Note: Guests CANNOT update review statuses (V1 policy)
  ]),
};

export function canPerform(role: WorkspaceRole, action: RbacAction): boolean {
  return PERMISSION_MATRIX[role].has(action);
}

export class AuthorizationError extends Error {
  constructor(
    public readonly statusCode: 401 | 403,
    message: string
  ) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export async function requireWorkspacePermission(params: {
  userId: string;
  workspaceId: string;
  action: RbacAction;
  db?: Database;
}): Promise<{ role: "owner" | "member" }> {
  const db = params.db ?? getDb();
  const [membership] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, params.workspaceId),
        eq(workspaceMembers.userId, params.userId)
      )
    )
    .limit(1);

  if (!membership) {
    throw new AuthorizationError(403, "Forbidden: not a member of workspace");
  }
  if (!canPerform(membership.role, params.action)) {
    throw new AuthorizationError(
      403,
      `Forbidden: role '${membership.role}' cannot perform '${params.action}'`
    );
  }
  return { role: membership.role };
}
