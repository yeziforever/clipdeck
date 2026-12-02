import { sql } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { rateLimits } from "@/db/schema";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
  resetAt: Date;
}

/**
 * Atomic Postgres-backed fixed-window rate limiter (zero external Redis required).
 * Returns allowed=false when count exceeds maxRequests within windowSeconds.
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number,
  db: Database = getDb()
): Promise<RateLimitResult> {
  const now = new Date();
  const nextReset = new Date(now.getTime() + windowSeconds * 1000);

  const [row] = await db
    .insert(rateLimits)
    .values({
      key,
      count: 1,
      resetAt: nextReset,
    })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN ${nextReset} ELSE ${rateLimits.resetAt} END`,
      },
    })
    .returning();

  const count = row?.count ?? 1;
  const resetAt = row?.resetAt ?? nextReset;
  const allowed = count <= maxRequests;

  return {
    allowed,
    count,
    remaining: Math.max(0, maxRequests - count),
    resetAt,
  };
}
