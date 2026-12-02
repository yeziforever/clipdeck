import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getStorageProvider } from "@/lib/storage";

export async function GET() {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    const storage = getStorageProvider();
    return NextResponse.json({
      ok: true,
      db: "connected",
      storageProvider: storage.providerName,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 503 }
    );
  }
}
