import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import { getDb, type Database } from "./index";
import { folders, projects, workspaces } from "./schema";

export class QuotaExceededError extends Error {
  constructor(
    public readonly usedBytes: number,
    public readonly quotaBytes: number,
    public readonly requestedBytes: number
  ) {
    super(
      `Workspace storage quota exceeded (${usedBytes + requestedBytes} > ${quotaBytes} bytes)`
    );
    this.name = "QuotaExceededError";
  }
}

/**
 * Tenant-scoped repository helper.
 * Every query inside `withWorkspace` unconditionally scopes by `workspaceId`.
 */
export function withWorkspace(workspaceId: string, db: Database = getDb()) {
  const scope = (col: Parameters<typeof eq>[0], extra?: SQL) =>
    extra ? and(eq(col, workspaceId), extra) : eq(col, workspaceId);

  return {
    workspaceId,

    async listProjects() {
      return db
        .select()
        .from(projects)
        .where(scope(projects.workspaceId, isNull(projects.deletedAt)));
    },

    async getProject(projectId: string) {
      const [row] = await db
        .select()
        .from(projects)
        .where(
          scope(
            projects.workspaceId,
            and(eq(projects.id, projectId), isNull(projects.deletedAt))
          )
        )
        .limit(1);
      return row ?? null;
    },

    async createProject(input: { name: string; accentColor?: string }) {
      const [created] = await db
        .insert(projects)
        .values({
          workspaceId,
          name: input.name,
          accentColor: input.accentColor ?? "#60A5FA",
        })
        .returning();
      return created!;
    },

    async softDeleteProject(projectId: string) {
      const [updated] = await db
        .update(projects)
        .set({ deletedAt: new Date() })
        .where(
          scope(
            projects.workspaceId,
            and(eq(projects.id, projectId), isNull(projects.deletedAt))
          )
        )
        .returning();
      return updated ?? null;
    },

    async listFolders(projectId: string) {
      return db
        .select()
        .from(folders)
        .where(
          scope(
            folders.workspaceId,
            and(eq(folders.projectId, projectId), isNull(folders.deletedAt))
          )
        );
    },

    async createFolder(input: {
      projectId: string;
      name: string;
      parentId?: string | null;
    }) {
      // Ensure project belongs to this workspace first
      const proj = await this.getProject(input.projectId);
      if (!proj) return null;

      const [created] = await db
        .insert(folders)
        .values({
          workspaceId,
          projectId: input.projectId,
          parentId: input.parentId ?? null,
          name: input.name,
        })
        .returning();
      return created!;
    },

    /**
     * Atomically reserves or releases workspace storage quota.
     * Throws QuotaExceededError if delta > 0 would breach storageQuotaBytes.
     */
    async adjustStorageUsage(deltaBytes: number): Promise<{
      storageUsedBytes: number;
      storageQuotaBytes: number;
    }> {
      if (deltaBytes > 0) {
        const [updated] = await db
          .update(workspaces)
          .set({
            storageUsedBytes: sql`${workspaces.storageUsedBytes} + ${deltaBytes}`,
          })
          .where(
            and(
              eq(workspaces.id, workspaceId),
              sql`${workspaces.storageUsedBytes} + ${deltaBytes} <= ${workspaces.storageQuotaBytes}`
            )
          )
          .returning({
            storageUsedBytes: workspaces.storageUsedBytes,
            storageQuotaBytes: workspaces.storageQuotaBytes,
          });

        if (!updated) {
          const [ws] = await db
            .select({
              storageUsedBytes: workspaces.storageUsedBytes,
              storageQuotaBytes: workspaces.storageQuotaBytes,
            })
            .from(workspaces)
            .where(eq(workspaces.id, workspaceId))
            .limit(1);
          throw new QuotaExceededError(
            ws?.storageUsedBytes ?? 0,
            ws?.storageQuotaBytes ?? 0,
            deltaBytes
          );
        }
        return updated;
      }

      const [updated] = await db
        .update(workspaces)
        .set({
          storageUsedBytes: sql`GREATEST(0, ${workspaces.storageUsedBytes} + ${deltaBytes})`,
        })
        .where(eq(workspaces.id, workspaceId))
        .returning({
          storageUsedBytes: workspaces.storageUsedBytes,
          storageQuotaBytes: workspaces.storageQuotaBytes,
        });

      return (
        updated ?? { storageUsedBytes: 0, storageQuotaBytes: 10_737_418_240 }
      );
    },
  };
}
