import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import { ReviewNotFoundError } from "@/lib/review/service";
import { createShareLink, listProjectShareLinks } from "@/lib/share/service";

const uuidSchema = z.string().uuid();

const createShareLinkSchema = z.object({
  workspaceId: z.string().uuid(),
  scopeType: z.enum(["project", "folder", "assets"]).default("project"),
  folderId: z.string().uuid().nullable().optional(),
  assetIds: z.array(z.string().uuid()).max(200).optional(),
  password: z.string().min(4).max(128).nullable().optional(),
  allowComments: z.boolean().default(true),
  allowDownloads: z.boolean().default(false),
  expiresAt: z.string().datetime().nullable().optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (
    !uuidSchema.safeParse(projectId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid projectId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    const links = await listProjectShareLinks({
      userId: session.user.id,
      workspaceId: workspaceId!,
      projectId,
    });
    return NextResponse.json({
      shareLinks: links.map((l) => ({
        ...l,
        hasPassword: l.hasPassword !== null,
      })),
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    throw err;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await context.params;
  if (!uuidSchema.safeParse(projectId).success) {
    return NextResponse.json({ error: "Invalid projectId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = createShareLinkSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  try {
    const { shareLink, rawToken } = await createShareLink({
      userId: session.user.id,
      projectId,
      ...parsed.data,
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
    });
    const fwdHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    const fwdProto = request.headers.get("x-forwarded-proto") ?? "https";
    const origin = fwdHost
      ? `${fwdProto}://${fwdHost}`
      : new URL(request.url).origin;

    return NextResponse.json(
      {
        shareLink: {
          id: shareLink.id,
          scopeType: shareLink.scopeType,
          allowComments: shareLink.allowComments,
          allowDownloads: shareLink.allowDownloads,
          expiresAt: shareLink.expiresAt,
          hasPassword: shareLink.passwordHash !== null,
        },
        // Returned ONCE on creation; only SHA-256 hash is stored in DB.
        token: rawToken,
        shareUrl: `${origin}/s/${rawToken}`,
      },
      { status: 201 }
    );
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
