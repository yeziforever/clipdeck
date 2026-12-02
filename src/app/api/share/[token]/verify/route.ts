import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError } from "@/lib/auth/rbac";
import { SHARE_SESSION_COOKIE } from "@/lib/auth/share-session";
import {
  RateLimitExceededError,
  ReviewNotFoundError,
} from "@/lib/review/service";
import {
  InvalidSharePasswordError,
  verifyShareLinkPassword,
} from "@/lib/share/service";

const verifySchema = z.object({
  password: z.string().max(128).optional(),
  guestName: z.string().trim().min(1).max(80).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Invalid share token" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => ({}));
  const parsed = verifySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  try {
    const { shareLinkId, sessionToken } = await verifyShareLinkPassword({
      rawToken: token,
      password: parsed.data.password,
      guestName: parsed.data.guestName,
      ip,
    });

    const response = NextResponse.json({ ok: true, shareLinkId });
    response.cookies.set(SHARE_SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 86_400,
    });
    return response;
  } catch (err) {
    if (err instanceof InvalidSharePasswordError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof RateLimitExceededError) {
      return NextResponse.json(
        { error: err.message },
        { status: 429, headers: { "Retry-After": "900" } }
      );
    }
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof ReviewNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
