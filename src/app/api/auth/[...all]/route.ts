import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/security/rate-limit";

const handler = toNextJsHandler(getAuth());

export const GET = handler.GET;

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/sign-in/email")) {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    const limit = await checkRateLimit(`login:${ip}`, 10, 15 * 60);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Try again later." },
        {
          status: 429,
          headers: { "Retry-After": "900" },
        }
      );
    }
  }
  return handler.POST(request);
}
