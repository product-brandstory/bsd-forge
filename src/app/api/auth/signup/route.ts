import { NextResponse } from "next/server";
import { z } from "zod";
import { registerAccount, toPublicUser } from "@/lib/accounts";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieMaxAge,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().trim().min(1).max(80),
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
      { error: "Name, valid email, and password (8+ chars) required" },
      { status: 400 },
    );
  }

  try {
    const { user, org } = await registerAccount(parsed.data);
    const token = await createSessionToken({
      userId: user.id,
      orgId: user.orgId,
      role: user.role,
      email: user.email,
    });
    const res = NextResponse.json({
      ok: true,
      user: toPublicUser(user),
      org: {
        id: org.id,
        name: org.name,
        planId: org.planId,
        status: org.status,
      },
      needsPlan: org.planId == null && user.role !== "super_admin",
    });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: sessionCookieMaxAge(),
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Signup failed";
    const status = message.includes("already exists") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
