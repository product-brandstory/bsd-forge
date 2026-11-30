import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authenticateAccount,
  authenticateLegacyAdmin,
  getOrgById,
  toPublicUser,
} from "@/lib/accounts";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieMaxAge,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: z.string().optional(),
  username: z.string().optional(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Email and password required" },
      { status: 400 },
    );
  }

  const identity = (parsed.data.email || parsed.data.username || "").trim();
  if (!identity) {
    return NextResponse.json(
      { error: "Email and password required" },
      { status: 400 },
    );
  }

  let user =
    (await authenticateAccount(identity, parsed.data.password)) ||
    (await authenticateLegacyAdmin(identity, parsed.data.password));

  if (!user) {
    return NextResponse.json(
      { error: "Wrong email or password" },
      { status: 401 },
    );
  }

  const token = await createSessionToken({
    userId: user.id,
    orgId: user.orgId,
    role: user.role,
    email: user.email,
  });

  const org = await getOrgById(user.orgId);
  const res = NextResponse.json({
    ok: true,
    user: toPublicUser(user),
    needsPlan: org?.planId == null && user.role !== "super_admin",
  });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionCookieMaxAge(),
  });
  return res;
}
