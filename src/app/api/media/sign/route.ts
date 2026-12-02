import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import { getShareSessionFromCookies } from "@/lib/auth/share-session";
import {
  ReviewNotFoundError,
  signAssetMedia,
  type ReviewActor,
} from "@/lib/review/service";

const signMediaSchema = z.object({
  assetVersionId: z.string().uuid(),
  kind: z.enum(["video", "poster", "sprite", "download"]),
  workspaceId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);
  const parsed = signMediaSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const session = await getServerSession();
  const shareSession = await getShareSessionFromCookies();

  let actor: ReviewActor | null = null;
  if (session?.user && parsed.data.workspaceId) {
    actor = {
      kind: "user",
      userId: session.user.id,
      workspaceId: parsed.data.workspaceId,
    };
  } else if (shareSession) {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    actor = {
      kind: "guest",
      shareLinkId: shareSession.shareLinkId,
      ip,
      guestName: shareSession.guestName,
    };
  }

  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const signed = await signAssetMedia({
      actor,
      assetVersionId: parsed.data.assetVersionId,
      kind: parsed.data.kind,
    });
    return NextResponse.json(signed);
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
