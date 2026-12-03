import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { getServerSession } from "@/lib/auth";
import { LandingHome } from "@/components/home/LandingHome";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ home?: string }>;
}) {
  const params = await searchParams;
  const forceLanding = params.home === "1";

  const session = await getServerSession();
  if (!session?.user) {
    return <LandingHome />;
  }

  let studioHref: string | null = null;
  try {
    const db = getDb();
    const [membership] = await db
      .select({ workspaceId: workspaceMembers.workspaceId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.userId, session.user.id))
      .limit(1);

    if (membership) {
      const projects = await withWorkspace(
        membership.workspaceId,
        db
      ).listProjects();
      const firstProject = projects[0];
      if (firstProject) {
        studioHref = `/projects/${firstProject.id}?workspaceId=${membership.workspaceId}`;
      }
    }
  } catch {
    // Fall back to rendering the landing page if DB lookup fails
  }

  if (studioHref && !forceLanding) {
    redirect(studioHref);
  }

  return <LandingHome studioHref={studioHref} />;
}
