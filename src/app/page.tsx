import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { workspaceMembers } from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { getServerSession } from "@/lib/auth";

export default async function HomePage() {
  const session = await getServerSession();
  if (!session?.user) {
    redirect("/login");
  }

  const db = getDb();
  const [membership] = await db
    .select({ workspaceId: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, session.user.id))
    .limit(1);

  if (!membership) {
    redirect("/login");
  }

  const projects = await withWorkspace(membership.workspaceId, db).listProjects();
  const firstProject = projects[0];
  if (!firstProject) {
    redirect("/login");
  }

  redirect(`/projects/${firstProject.id}?workspaceId=${membership.workspaceId}`);
}
