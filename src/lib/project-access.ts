import { getProject } from "@/lib/project-store";
import type { Project } from "@/lib/types";
import { requireSession, type RequestSession } from "@/lib/session";

/**
 * Studio access is always org-scoped — even for super_admin.
 * Platform-wide visibility stays on /admin, not project file/chat APIs.
 */
export async function loadAccessibleProject(projectId: string): Promise<
  | { ok: true; project: Project; session: RequestSession }
  | { ok: false; status: number; error: string }
> {
  const gated = await requireSession();
  if (!gated.ok) return gated;

  const project = await getProject(projectId);
  if (!project) {
    return { ok: false, status: 404, error: "Project not found" };
  }

  const { session } = gated;
  const orgId = session.user?.orgId;
  if (!orgId || orgId === "legacy") {
    return { ok: false, status: 404, error: "Project not found" };
  }

  if (project.orgId !== orgId) {
    return { ok: false, status: 404, error: "Project not found" };
  }

  return { ok: true, project, session };
}
