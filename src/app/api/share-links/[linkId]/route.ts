import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth";
import { AuthorizationError } from "@/lib/auth/rbac";
import { ReviewNotFoundError } from "@/lib/review/service";
import { revokeShareLink } from "@/lib/share/service";

const uuidSchema = z.string().uuid();

export async function DELETE(
  request: Request,
  context: { params: Promise<{ linkId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { linkId } = await context.params;
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (
    !uuidSchema.safeParse(linkId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid linkId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    const revoked = await revokeShareLink({
      userId: session.user.id,
      workspaceId: workspaceId!,
      linkId,
    });
    return NextResponse.json({ shareLink: revoked });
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
