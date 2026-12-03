import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/auth/rbac";
import {
  getShareSessionFromCookies,
  mintShareSessionToken,
  SHARE_SESSION_COOKIE,
} from "@/lib/auth/share-session";
import { ReviewNotFoundError } from "@/lib/review/service";
import { sha256Hex } from "@/lib/security/crypto";
import { getPublicShareView } from "@/lib/share/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Invalid share token" }, { status: 400 });
  }

  const session = await getShareSessionFromCookies();
  const tokenHash = sha256Hex(token);
  const tokenPrefix = tokenHash.slice(0, 16);
  const hasValidSession =
    session !== null && session.tokenHashPrefix === tokenPrefix;

  try {
    const view = await getPublicShareView({
      rawToken: token,
      hasValidSession,
    });
    const res = NextResponse.json(view);

    // Auto-issue anonymous guest session cookie for passwordless links so clients
    // can immediately stream videos and view/post comments without logging in or entering a name.
    if (!view.requiresPassword && !hasValidSession) {
      const cookieVal = mintShareSessionToken({
        shareLinkId: view.shareLinkId,
        tokenHash,
        guestName: "Guest",
      });
      res.cookies.set(SHARE_SESSION_COOKIE, cookieVal, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 86_400,
      });
    }

    return res;
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof ReviewNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
