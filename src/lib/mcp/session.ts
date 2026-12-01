import { getRequestSession } from "@/lib/session";

/** Signed-in Forge user for OAuth consent / authorize. */
export async function requireMcpSessionUser(): Promise<{
  id: string;
  email: string;
  orgId: string;
  name: string;
} | null> {
  const session = await getRequestSession();
  if (!session?.user || session.user.id === "legacy") return null;
  if (session.org?.status === "suspended" && !session.isSuperAdmin) {
    return null;
  }
  return {
    id: session.user.id,
    email: session.user.email,
    orgId: session.user.orgId,
    name: session.user.name,
  };
}
