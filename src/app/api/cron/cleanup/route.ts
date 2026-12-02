import { NextResponse } from "next/server";
import { runCleanupJob } from "@/lib/cron/cleanup";

export async function POST(request: Request) {
  const expectedSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!expectedSecret || authHeader !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runCleanupJob();
  return NextResponse.json({ ok: true, ...summary });
}
