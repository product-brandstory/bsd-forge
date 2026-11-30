import { cookies } from "next/headers";
import {
  getOrgById,
  getUserById,
  toPublicUser,
  type AccountOrg,
  type AccountUser,
  type PublicUser,
} from "@/lib/accounts";
import { SESSION_COOKIE, readSessionToken, type SessionPayload } from "@/lib/auth";

export type RequestSession = {
  payload: SessionPayload;
  user: AccountUser | null;
  org: AccountOrg | null;
  publicUser: PublicUser | null;
  isSuperAdmin: boolean;
};

export async function getRequestSession(): Promise<RequestSession | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const payload = await readSessionToken(token);
  if (!payload) return null;

  if (payload.v === 2 || payload.userId === "legacy") {
    return {
      payload,
      user: null,
      org: null,
      publicUser: null,
      isSuperAdmin: true,
    };
  }

  const user = await getUserById(payload.userId);
  if (!user) return null;
  const org = await getOrgById(user.orgId);
  return {
    payload,
    user,
    org,
    publicUser: toPublicUser(user),
    isSuperAdmin: user.role === "super_admin",
  };
}

export async function requireSession(): Promise<
  | { ok: true; session: RequestSession }
  | { ok: false; status: number; error: string }
> {
  const session = await getRequestSession();
  if (!session) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  if (session.org?.status === "suspended" && !session.isSuperAdmin) {
    return { ok: false, status: 403, error: "Workspace suspended" };
  }
  return { ok: true, session };
}

export async function requireSuperAdmin(): Promise<
  | { ok: true; session: RequestSession }
  | { ok: false; status: number; error: string }
> {
  const gated = await requireSession();
  if (!gated.ok) return gated;
  if (!gated.session.isSuperAdmin) {
    return { ok: false, status: 403, error: "Super admin only" };
  }
  return gated;
}
