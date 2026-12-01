import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { dataRoot } from "@/lib/paths";
import {
  type PlanId,
  currentUsagePeriod,
  getPlan,
  isPlanId,
  planCredits,
} from "@/lib/plans";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  accessPassword,
  accessUsername,
  accessCredentialsConfigured,
} from "@/lib/hosted";

export type UserRole = "super_admin" | "customer";

export type AccountUser = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  orgId: string;
  createdAt: string;
  lastLoginAt?: string;
};

export type OrgStatus = "active" | "suspended";
export type BillingStatus = "none" | "active" | "past_due";

export type AccountOrg = {
  id: string;
  name: string;
  planId: PlanId | null;
  status: OrgStatus;
  billingStatus: BillingStatus;
  /** Remaining agent-run credits from the paid plan. */
  agentCredits: number;
  /** Remaining image-generation credits from the paid plan. */
  imageCredits: number;
  lastPaymentId?: string;
  paidAt?: string;
  ownerUserId: string;
  createdAt: string;
};

export type UsageRecord = {
  orgId: string;
  period: string;
  agentRuns: number;
  imageGens: number;
};

type AccountsStore = {
  users: AccountUser[];
  orgs: AccountOrg[];
  usage: UsageRecord[];
};

function accountsPath() {
  return path.join(dataRoot(), "accounts.json");
}

function normalizeOrg(org: AccountOrg): AccountOrg {
  const billingStatus: BillingStatus =
    org.billingStatus ??
    (org.paidAt || org.lastPaymentId ? "active" : "none");
  return {
    ...org,
    billingStatus,
    agentCredits: typeof org.agentCredits === "number" ? org.agentCredits : 0,
    imageCredits: typeof org.imageCredits === "number" ? org.imageCredits : 0,
  };
}

async function readStore(): Promise<AccountsStore> {
  try {
    const raw = await fs.readFile(accountsPath(), "utf8");
    const parsed = JSON.parse(raw) as AccountsStore;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      orgs: Array.isArray(parsed.orgs) ? parsed.orgs.map(normalizeOrg) : [],
      usage: Array.isArray(parsed.usage) ? parsed.usage : [],
    };
  } catch {
    return { users: [], orgs: [], usage: [] };
  }
}

async function writeStore(store: AccountsStore) {
  const file = accountsPath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmp, file);
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function superAdminEmails(): Set<string> {
  const raw = process.env.FORGE_SUPER_ADMIN_EMAILS?.trim() || "";
  return new Set(
    raw
      .split(",")
      .map((e) => normalizeEmail(e))
      .filter(Boolean),
  );
}

export async function countUsers() {
  const store = await readStore();
  return store.users.length;
}

export async function getUserById(id: string) {
  const store = await readStore();
  return store.users.find((u) => u.id === id) ?? null;
}

export async function getUserByEmail(email: string) {
  const store = await readStore();
  const key = normalizeEmail(email);
  return store.users.find((u) => u.email === key) ?? null;
}

export async function getOrgById(id: string) {
  const store = await readStore();
  return store.orgs.find((o) => o.id === id) ?? null;
}

export async function listUsers() {
  const store = await readStore();
  return store.users;
}

export async function listOrgs() {
  const store = await readStore();
  return store.orgs;
}

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  orgId: string;
  createdAt: string;
  lastLoginAt?: string;
};

export function toPublicUser(user: AccountUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    orgId: user.orgId,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export async function registerAccount(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ user: AccountUser; org: AccountOrg }> {
  const email = normalizeEmail(input.email);
  if (!email || !email.includes("@")) {
    throw new Error("Valid email required");
  }
  if (input.password.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }

  const store = await readStore();
  if (store.users.some((u) => u.email === email)) {
    throw new Error("An account with this email already exists");
  }

  const now = new Date().toISOString();
  const userId = nanoid(12);
  const orgId = nanoid(12);
  const isFirst = store.users.length === 0;
  const role: UserRole =
    isFirst || superAdminEmails().has(email) ? "super_admin" : "customer";

  const org: AccountOrg = {
    id: orgId,
    name: input.name.trim() || email.split("@")[0] || "Workspace",
    planId: null,
    status: "active",
    billingStatus: "none",
    agentCredits: 0,
    imageCredits: 0,
    ownerUserId: userId,
    createdAt: now,
  };

  const user: AccountUser = {
    id: userId,
    email,
    name: input.name.trim() || email.split("@")[0] || "User",
    passwordHash: hashPassword(input.password),
    role,
    orgId,
    createdAt: now,
  };

  store.users.push(user);
  store.orgs.push(org);
  await writeStore(store);
  return { user, org };
}

export async function authenticateAccount(
  email: string,
  password: string,
): Promise<AccountUser | null> {
  const user = await getUserByEmail(email);
  if (!user) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;

  const store = await readStore();
  const index = store.users.findIndex((u) => u.id === user.id);
  if (index >= 0) {
    store.users[index] = {
      ...store.users[index]!,
      lastLoginAt: new Date().toISOString(),
    };
    await writeStore(store);
    return store.users[index]!;
  }
  return user;
}

/**
 * Legacy shared team password → ensure a super_admin session user exists.
 */
export async function authenticateLegacyAdmin(
  username: string,
  password: string,
): Promise<AccountUser | null> {
  if (!accessCredentialsConfigured()) return null;
  if (username.trim() !== accessUsername()) return null;
  if (password !== accessPassword()) return null;

  const email = normalizeEmail(
    process.env.FORGE_SUPER_ADMIN_EMAILS?.split(",")[0]?.trim() ||
      `${accessUsername()}@forge.local`,
  );

  let user = await getUserByEmail(email);
  if (user) {
    if (user.role !== "super_admin") {
      const store = await readStore();
      const idx = store.users.findIndex((u) => u.id === user!.id);
      if (idx >= 0) {
        store.users[idx] = { ...store.users[idx]!, role: "super_admin" };
        await writeStore(store);
        user = store.users[idx]!;
      }
    }
    return user;
  }

  const store = await readStore();
  const now = new Date().toISOString();
  const userId = nanoid(12);
  const orgId = nanoid(12);
  const org: AccountOrg = {
    id: orgId,
    name: "Forge Admin",
    planId: "business",
    status: "active",
    billingStatus: "active",
    agentCredits: 2000,
    imageCredits: 500,
    ownerUserId: userId,
    createdAt: now,
    paidAt: now,
  };
  const created: AccountUser = {
    id: userId,
    email,
    name: accessUsername(),
    passwordHash: hashPassword(password),
    role: "super_admin",
    orgId,
    createdAt: now,
    lastLoginAt: now,
  };
  store.users.push(created);
  store.orgs.push(org);
  await writeStore(store);
  return created;
}

export async function setOrgPlan(orgId: string, planId: PlanId) {
  if (!isPlanId(planId)) throw new Error("Invalid plan");
  const store = await readStore();
  const idx = store.orgs.findIndex((o) => o.id === orgId);
  if (idx < 0) throw new Error("Organization not found");
  store.orgs[idx] = { ...store.orgs[idx]!, planId };
  await writeStore(store);
  return store.orgs[idx]!;
}

/** After successful payment: set plan and top up credits for that plan. */
export async function activatePaidPlan(
  orgId: string,
  planId: PlanId,
  paymentId: string,
) {
  if (!isPlanId(planId)) throw new Error("Invalid plan");
  const store = await readStore();
  const idx = store.orgs.findIndex((o) => o.id === orgId);
  if (idx < 0) throw new Error("Organization not found");

  const existing = store.orgs[idx]!;
  if (existing.lastPaymentId && existing.lastPaymentId === paymentId) {
    return existing;
  }

  const credits = planCredits(getPlan(planId));
  const now = new Date().toISOString();
  store.orgs[idx] = {
    ...existing,
    planId,
    status: "active",
    billingStatus: "active",
    agentCredits:
      typeof credits.agentCredits === "number" ? credits.agentCredits : 999_999,
    imageCredits:
      typeof credits.imageCredits === "number" ? credits.imageCredits : 999_999,
    lastPaymentId: paymentId,
    paidAt: now,
  };
  await writeStore(store);
  return store.orgs[idx]!;
}

export type SpendResult =
  | {
      ok: true;
      agentCredits: number;
      imageCredits: number;
    }
  | {
      ok: false;
      error: string;
      code: "no_plan" | "suspended" | "limit";
    };

/** Atomically check + spend one agent credit. */
export async function spendAgentCredit(
  orgId: string,
  by = 1,
): Promise<SpendResult> {
  const store = await readStore();
  const idx = store.orgs.findIndex((o) => o.id === orgId);
  if (idx < 0) {
    return { ok: false, error: "Workspace not found", code: "no_plan" };
  }
  const org = normalizeOrg(store.orgs[idx]!);
  if (org.status === "suspended") {
    return { ok: false, error: "Workspace suspended", code: "suspended" };
  }
  if (!org.planId || org.billingStatus !== "active") {
    return {
      ok: false,
      error: "Pay for a plan to use the agent",
      code: "no_plan",
    };
  }
  if (org.agentCredits < by) {
    return {
      ok: false,
      error: "No agent credits left. Upgrade or renew your plan.",
      code: "limit",
    };
  }
  const next = {
    ...org,
    agentCredits: org.agentCredits - by,
  };
  store.orgs[idx] = next;
  const record = await getOrCreateUsage(store, orgId);
  record.agentRuns += by;
  await writeStore(store);
  return {
    ok: true,
    agentCredits: next.agentCredits,
    imageCredits: next.imageCredits,
  };
}

/** Atomically check + spend one image credit. */
export async function spendImageCredit(
  orgId: string,
  by = 1,
): Promise<SpendResult> {
  const store = await readStore();
  const idx = store.orgs.findIndex((o) => o.id === orgId);
  if (idx < 0) {
    return { ok: false, error: "Workspace not found", code: "no_plan" };
  }
  const org = normalizeOrg(store.orgs[idx]!);
  if (org.status === "suspended") {
    return { ok: false, error: "Workspace suspended", code: "suspended" };
  }
  if (!org.planId || org.billingStatus !== "active") {
    return {
      ok: false,
      error: "Pay for a plan to generate images",
      code: "no_plan",
    };
  }
  if (org.imageCredits < by) {
    return {
      ok: false,
      error: "No image credits left. Upgrade or renew your plan.",
      code: "limit",
    };
  }
  const next = {
    ...org,
    imageCredits: org.imageCredits - by,
  };
  store.orgs[idx] = next;
  const record = await getOrCreateUsage(store, orgId);
  record.imageGens += by;
  await writeStore(store);
  return {
    ok: true,
    agentCredits: next.agentCredits,
    imageCredits: next.imageCredits,
  };
}

/** @deprecated use spendAgentCredit */
export async function consumeAgentCredit(orgId: string, by = 1) {
  const result = await spendAgentCredit(orgId, by);
  if (!result.ok) throw new Error(result.error);
  return result;
}

/** @deprecated use spendImageCredit */
export async function consumeImageCredit(orgId: string, by = 1) {
  const result = await spendImageCredit(orgId, by);
  if (!result.ok) throw new Error(result.error);
  return result;
}

export async function setOrgStatus(orgId: string, status: OrgStatus) {
  const store = await readStore();
  const idx = store.orgs.findIndex((o) => o.id === orgId);
  if (idx < 0) throw new Error("Organization not found");
  store.orgs[idx] = { ...store.orgs[idx]!, status };
  await writeStore(store);
  return store.orgs[idx]!;
}

async function getOrCreateUsage(
  store: AccountsStore,
  orgId: string,
  period = currentUsagePeriod(),
) {
  let record = store.usage.find((u) => u.orgId === orgId && u.period === period);
  if (!record) {
    record = { orgId, period, agentRuns: 0, imageGens: 0 };
    store.usage.push(record);
  }
  return record;
}

export async function getOrgUsage(orgId: string, period = currentUsagePeriod()) {
  const store = await readStore();
  return (
    store.usage.find((u) => u.orgId === orgId && u.period === period) ?? {
      orgId,
      period,
      agentRuns: 0,
      imageGens: 0,
    }
  );
}

export async function incrementAgentRuns(orgId: string, by = 1) {
  const store = await readStore();
  const record = await getOrCreateUsage(store, orgId);
  record.agentRuns += by;
  await writeStore(store);
  return record;
}

export async function incrementImageGens(orgId: string, by = 1) {
  const store = await readStore();
  const record = await getOrCreateUsage(store, orgId);
  record.imageGens += by;
  await writeStore(store);
  return record;
}

export type LimitCheck =
  | { ok: true }
  | { ok: false; error: string; code: "no_plan" | "suspended" | "limit" };

export async function assertOrgActive(orgId: string): Promise<LimitCheck> {
  const org = await getOrgById(orgId);
  if (!org) return { ok: false, error: "Workspace not found", code: "no_plan" };
  if (org.status === "suspended") {
    return { ok: false, error: "Workspace suspended", code: "suspended" };
  }
  return { ok: true };
}

export async function assertCanCreateProject(
  orgId: string,
  currentProjectCount: number,
): Promise<LimitCheck> {
  const active = await assertOrgActive(orgId);
  if (!active.ok) return active;
  const org = await getOrgById(orgId);
  if (!org?.planId || org.billingStatus !== "active") {
    return {
      ok: false,
      error: "Pay for a plan before creating projects",
      code: "no_plan",
    };
  }
  const plan = getPlan(org.planId);
  if (plan.maxProjects != null && currentProjectCount >= plan.maxProjects) {
    return {
      ok: false,
      error: `Project limit reached (${plan.maxProjects}). Upgrade your plan.`,
      code: "limit",
    };
  }
  return { ok: true };
}

export async function assertCanRunAgent(
  orgId: string,
  by = 1,
): Promise<LimitCheck> {
  const active = await assertOrgActive(orgId);
  if (!active.ok) return active;
  const org = await getOrgById(orgId);
  if (!org?.planId || org.billingStatus !== "active") {
    return { ok: false, error: "Pay for a plan to use the agent", code: "no_plan" };
  }
  if (org.agentCredits < by) {
    return {
      ok: false,
      error:
        by > 1
          ? `Need ${by} agent credits for this model. Upgrade or renew your plan.`
          : "No agent credits left. Upgrade or renew your plan.",
      code: "limit",
    };
  }
  return { ok: true };
}

export async function assertCanGenerateImage(orgId: string): Promise<LimitCheck> {
  const active = await assertOrgActive(orgId);
  if (!active.ok) return active;
  const org = await getOrgById(orgId);
  if (!org?.planId || org.billingStatus !== "active") {
    return {
      ok: false,
      error: "Pay for a plan to generate images",
      code: "no_plan",
    };
  }
  if (org.imageCredits <= 0) {
    return {
      ok: false,
      error: "No image credits left. Upgrade or renew your plan.",
      code: "limit",
    };
  }
  return { ok: true };
}

export async function buildCustomerSnapshot(userId: string) {
  const user = await getUserById(userId);
  if (!user) return null;
  const org = await getOrgById(user.orgId);
  if (!org) return null;
  const usage = await getOrgUsage(org.id);
  const plan = org.planId ? getPlan(org.planId) : null;
  return {
    user: toPublicUser(user),
    org: {
      id: org.id,
      name: org.name,
      planId: org.planId,
      status: org.status,
      billingStatus: org.billingStatus,
      agentCredits: org.agentCredits,
      imageCredits: org.imageCredits,
      paidAt: org.paidAt,
      createdAt: org.createdAt,
    },
    plan: plan
      ? {
          id: plan.id,
          name: plan.name,
          priceCents: plan.priceCents,
          maxProjects: plan.maxProjects,
          maxAgentRunsPerMonth: plan.maxAgentRunsPerMonth,
          maxImageGensPerMonth: plan.maxImageGensPerMonth,
          agentCredits: planCredits(plan).agentCredits,
          imageCredits: planCredits(plan).imageCredits,
        }
      : null,
    credits: {
      agent: org.agentCredits,
      image: org.imageCredits,
    },
    usage: {
      period: usage.period,
      agentRuns: usage.agentRuns,
      imageGens: usage.imageGens,
    },
  };
}
