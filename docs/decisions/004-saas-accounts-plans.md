# ADR 004: Multi-customer SaaS accounts and plans

## Status
Accepted

## Context
Forge was a shared-password team studio. We need per-customer signup/login, plan selection, usage limits, and a super-admin view of every onboarded customer.

## Decision
1. File-backed accounts in `data/accounts.json` (users, orgs, monthly usage).
2. Email/password signup + login with scrypt hashes; first user (or `FORGE_SUPER_ADMIN_EMAILS`) is `super_admin`.
3. Three public plans (Starter / Pro / Business) with customer prices that include margin over internal capacity cost. Cost basis is never shown on customer surfaces.
4. Project caps: Starter 20, Pro 50, Business unlimited. Agent runs and image gens metered monthly.
5. Projects scoped by `orgId`. Super admin lists all customers and usage at `/admin`.
6. Legacy `FORGE_ACCESS_USERNAME` / `FORGE_ACCESS_PASSWORD` still works as a bootstrap admin login.
7. Paying a plan grants agent + image **credits** on the org; usage consumes credits. Checkout is Stripe when `STRIPE_SECRET_KEY` is set, otherwise a local pay confirmation page. Success redirects to `/studio`.

## Consequences
- Customers must pay for a plan before creating projects / running agents.
- Credits are shown in the studio dashboard and admin console.
- JSON store is fine for early SaaS; migrate to Postgres when concurrency grows.
