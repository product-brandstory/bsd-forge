"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

type CustomerRow = {
  org: {
    id: string;
    name: string;
    planId: string | null;
    status: string;
    billingStatus?: string;
    agentCredits?: number;
    imageCredits?: number;
    paidAt?: string;
    createdAt: string;
  };
  owner: {
    email: string;
    name: string;
    lastLoginAt?: string;
  } | null;
  memberCount: number;
  projectCount: number;
  usage: { period: string; agentRuns: number; imageGens: number };
  plan: {
    name: string;
    priceLabel: string;
    maxProjects: number | null;
    maxAgentRunsPerMonth: number | null;
    maxImageGensPerMonth: number | null;
  } | null;
  economics: {
    costCents: number;
    priceCents: number;
    marginCents: number;
    marginBps: number;
  } | null;
};

type UserRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  orgId: string;
  createdAt: string;
  lastLoginAt?: string;
};

function limitLabel(used: number, max: number | null | undefined) {
  if (max == null) return `${used} / ∞`;
  return `${used} / ${max}`;
}

export default function AdminPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyOrg, setBusyOrg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/admin/customers");
    if (res.status === 401 || res.status === 403) {
      window.location.href = "/login?next=/admin";
      return;
    }
    if (!res.ok) throw new Error("Could not load admin data");
    const data = (await res.json()) as {
      customers: CustomerRow[];
      users: UserRow[];
    };
    setCustomers(data.customers);
    setUsers(data.users);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refresh();
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  async function setStatus(orgId: string, status: "active" | "suspended") {
    setBusyOrg(orgId);
    try {
      const res = await fetch(`/api/admin/orgs/${orgId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Update failed");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyOrg(null);
    }
  }

  return (
    <main className="studio-shell min-h-dvh px-4 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <ForgeLogo href="/admin" showStudio={false} />
        <div className="flex flex-wrap items-center gap-2">
          <ThemeToggle />
          <Link href="/studio" className="btn btn-ghost px-3 py-2 text-sm">
            Studio
          </Link>
          <button
            type="button"
            className="studio-chip"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.href = "/login";
            }}
          >
            Sign out
          </button>
        </div>
      </div>

      <div className="mx-auto mt-8 w-full max-w-6xl">
        <h1 className="text-2xl font-semibold text-ink">Super admin</h1>
        <p className="mt-1 text-sm text-ink-soft">
          All onboarded customers, plans, and usage for the current period.
        </p>

        {error ? (
          <p className="mt-4 text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}

        {loading ? (
          <p className="mt-8 text-sm text-ink-soft">Loading…</p>
        ) : (
          <>
            <section className="mt-8">
              <h2 className="text-lg font-semibold text-ink">
                Customers ({customers.length})
              </h2>
              <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-surface">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-line text-ink-soft">
                    <tr>
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium">Projects</th>
                      <th className="px-4 py-3 font-medium">Credits left</th>
                      <th className="px-4 py-3 font-medium">Used</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.org.id} className="border-b border-line/70">
                        <td className="px-4 py-3 align-top">
                          <div className="font-medium text-ink">{c.org.name}</div>
                          <div className="text-ink-soft">
                            {c.owner?.email || "—"}
                          </div>
                          <div className="text-xs text-ink-soft">
                            Joined {new Date(c.org.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-ink">
                          {c.plan ? (
                            <>
                              <div>{c.plan.name}</div>
                              <div className="text-ink-soft">
                                {c.plan.priceLabel}/mo
                              </div>
                              {c.economics ? (
                                <div className="text-xs text-ink-soft">
                                  Margin {money(c.economics.marginCents)} (
                                  {(c.economics.marginBps / 100).toFixed(0)}%)
                                </div>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-ink-soft">No plan</span>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top text-ink">
                          {limitLabel(c.projectCount, c.plan?.maxProjects)}
                        </td>
                        <td className="px-4 py-3 align-top text-ink">
                          <div>
                            Agent {c.org.agentCredits ?? 0}
                          </div>
                          <div className="text-ink-soft">
                            Image {c.org.imageCredits ?? 0}
                          </div>
                          <div className="text-xs capitalize text-ink-soft">
                            {c.org.billingStatus || "none"}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-ink">
                          <div>Runs {c.usage.agentRuns}</div>
                          <div className="text-ink-soft">
                            Images {c.usage.imageGens}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top capitalize text-ink">
                          {c.org.status}
                        </td>
                        <td className="px-4 py-3 align-top">
                          {c.org.status === "active" ? (
                            <button
                              type="button"
                              className="studio-chip"
                              disabled={busyOrg === c.org.id}
                              onClick={() => setStatus(c.org.id, "suspended")}
                            >
                              Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="studio-chip"
                              disabled={busyOrg === c.org.id}
                              onClick={() => setStatus(c.org.id, "active")}
                            >
                              Activate
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {!customers.length ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-8 text-center text-ink-soft"
                        >
                          No customers yet. Share /signup to onboard people.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="mt-10 mb-16">
              <h2 className="text-lg font-semibold text-ink">
                Users ({users.length})
              </h2>
              <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-surface">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-line text-ink-soft">
                    <tr>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                      <th className="px-4 py-3 font-medium">Joined</th>
                      <th className="px-4 py-3 font-medium">Last login</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-b border-line/70">
                        <td className="px-4 py-3 text-ink">{u.name}</td>
                        <td className="px-4 py-3 text-ink">{u.email}</td>
                        <td className="px-4 py-3 capitalize text-ink">
                          {u.role.replace("_", " ")}
                        </td>
                        <td className="px-4 py-3 text-ink-soft">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-ink-soft">
                          {u.lastLoginAt
                            ? new Date(u.lastLoginAt).toLocaleString()
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
