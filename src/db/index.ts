import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

type PgDb = ReturnType<typeof drizzlePg<typeof schema>>;
type NeonDb = ReturnType<typeof drizzleNeon<typeof schema>>;

// Both drivers share the exact same Drizzle pg-core query API.
export type Database = PgDb;

let cachedDb: Database | null = null;
let cachedPool: Pool | null = null;

export function getDb(): Database {
  if (cachedDb) return cachedDb;

  const url =
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@localhost:5432/clipdeck";
  const driver = process.env.DATABASE_DRIVER ?? "pg";

  if (driver === "neon") {
    const sql = neon(url);
    // Cast aligns neon-http drizzle instance with node-postgres Database type (identical pg-core query interface).
    cachedDb = drizzleNeon(sql, { schema }) as unknown as Database;
    return cachedDb;
  }

  cachedPool = new Pool({
    connectionString: url,
    max: 10,
  });
  cachedDb = drizzlePg(cachedPool, { schema });
  return cachedDb;
}

export async function closeDb(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
  }
  cachedDb = null;
}

export { schema };
