import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { assetVersions } from "@/db/schema";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError, requireWorkspacePermission } from "@/lib/auth/rbac";
import { getStorageProvider } from "@/lib/storage";

const uuidSchema = z.string().uuid();
const MAX_POSTER_BYTES = 1_048_576; // 1 MiB cap for compact WebP/JPEG poster

export async function POST(
  request: Request,
  context: { params: Promise<{ versionId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { versionId } = await context.params;
  const url = new URL(request.url);
  const workspaceId = url.searchParams.get("workspaceId");

  if (
    !uuidSchema.safeParse(versionId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid versionId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId: workspaceId!,
      action: "asset:upload",
    });

    const contentType = request.headers.get("content-type") ?? "image/webp";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json(
        { error: "Poster must be an image" },
        { status: 400 }
      );
    }

    const buf = new Uint8Array(await request.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_POSTER_BYTES) {
      return NextResponse.json(
        { error: "Poster image must be between 1 B and 1 MiB" },
        { status: 400 }
      );
    }

    const db = getDb();
    const [version] = await db
      .select()
      .from(assetVersions)
      .where(
        and(
          eq(assetVersions.id, versionId),
          eq(assetVersions.workspaceId, workspaceId!)
        )
      )
      .limit(1);

    if (!version) {
      return NextResponse.json({ error: "Version not found" }, { status: 404 });
    }

    const ext = contentType.includes("jpeg") ? "jpg" : "webp";
    const posterKey = `workspaces/${workspaceId}/versions/${versionId}/poster-${Date.now()}.${ext}`;

    const storage = getStorageProvider();
    await storage.putObject({
      key: posterKey,
      body: buf,
      contentType,
      cacheControl: "public, max-age=31536000, immutable",
    });

    await db
      .update(assetVersions)
      .set({ posterKey })
      .where(eq(assetVersions.id, versionId));

    if (version.posterKey && version.posterKey !== posterKey) {
      void storage.deleteObjects([version.posterKey]).catch(() => undefined);
    }

    return NextResponse.json({ posterKey });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
