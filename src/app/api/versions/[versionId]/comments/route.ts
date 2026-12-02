import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import { getShareSessionFromCookies } from "@/lib/auth/share-session";
import {
  createVersionComment,
  listVersionComments,
  RateLimitExceededError,
  ReviewNotFoundError,
  type ReviewActor,
} from "@/lib/review/service";
import { createCommentSchema } from "@/lib/schemas/annotation";

const uuidSchema = z.string().uuid();

async function resolveActor(
  request: Request,
  workspaceId?: string | null
): Promise<ReviewActor | null> {
  const session = await getServerSession();
  if (session?.user && workspaceId && uuidSchema.safeParse(workspaceId).success) {
    return {
      kind: "user",
      userId: session.user.id,
      workspaceId,
    };
  }
  const shareSession = await getShareSessionFromCookies();
  if (shareSession) {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    return {
      kind: "guest",
      shareLinkId: shareSession.shareLinkId,
      ip,
      guestName: shareSession.guestName,
    };
  }
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ versionId: string }> }
) {
  const { versionId } = await context.params;
  if (!uuidSchema.safeParse(versionId).success) {
    return NextResponse.json({ error: "Invalid versionId" }, { status: 400 });
  }

  const url = new URL(request.url);
  const actor = await resolveActor(request, url.searchParams.get("workspaceId"));
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const updatedSinceRaw = url.searchParams.get("updatedSince");
  const updatedSince = updatedSinceRaw ? new Date(updatedSinceRaw) : undefined;
  if (updatedSince && Number.isNaN(updatedSince.getTime())) {
    return NextResponse.json(
      { error: "Invalid updatedSince ISO timestamp" },
      { status: 400 }
    );
  }

  try {
    const items = await listVersionComments({
      actor,
      assetVersionId: versionId,
      updatedSince,
    });
    return NextResponse.json({
      comments: items,
      serverTime: new Date().toISOString(),
    });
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

export async function POST(
  request: Request,
  context: { params: Promise<{ versionId: string }> }
) {
  const { versionId } = await context.params;
  if (!uuidSchema.safeParse(versionId).success) {
    return NextResponse.json({ error: "Invalid versionId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const workspaceId =
    raw && typeof raw === "object" && "workspaceId" in raw
      ? String((raw as { workspaceId?: unknown }).workspaceId ?? "")
      : null;

  const actor = await resolveActor(request, workspaceId);
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = createCommentSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid comment payload" },
      { status: 400 }
    );
  }

  try {
    const created = await createVersionComment({
      actor,
      assetVersionId: versionId,
      ...parsed.data,
    });
    return NextResponse.json({ comment: created }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof ReviewNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof RateLimitExceededError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    throw err;
  }
}
