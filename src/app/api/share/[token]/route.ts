import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/auth/rbac";
import { getShareSessionFromCookies } from "@/lib/auth/share-session";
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
  const tokenPrefix = sha256Hex(token).slice(0, 16);
  const hasValidSession =
    session !== null && session.tokenHashPrefix === tokenPrefix;

  try {
    const view = await getPublicShareView({
      rawToken: token,
      hasValidSession,
    });
    return NextResponse.json(view);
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
