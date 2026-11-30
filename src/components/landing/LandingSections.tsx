import Link from "next/link";
import {
  AgentWaveform,
  IsolationShield,
  PreviewVectors,
} from "@/components/landing/AnimatedVectors";
import { Reveal } from "@/components/landing/Reveal";
import { listPublicPlans } from "@/lib/plans";

export function PromiseSection() {
  return (
    <section className="relative border-y border-line/70 bg-surface/40">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-16 md:flex-row md:items-end md:justify-between">
        <Reveal>
          <h2 className="display max-w-3xl text-3xl text-ink sm:text-4xl">
            From brief to working site without leaving the browser.
          </h2>
        </Reveal>
        <Reveal delay={120}>
          <p className="max-w-sm text-ink-soft">
            Forge is a web studio for shipping HTML pages, landing sites, and
            product scaffolds with a dedicated agent per project.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export function StudioSurfaces() {
  const surfaces = [
    {
      title: "Projects",
      body: "Every account keeps its own list. Open one and the agent, files, and preview stay bound to it.",
    },
    {
      title: "Conversation",
      body: "Streamed replies, tool activity, and terminal lines — the same loop you expect from a coding agent.",
    },
    {
      title: "Workspace",
      body: "Files land on disk under that project. Inspect, download, or preview without a separate IDE setup.",
    },
  ];

  return (
    <section id="studio" className="mx-auto w-full max-w-6xl px-6 py-20">
      <Reveal className="mb-10 max-w-2xl">
        <h2 className="display text-4xl text-ink sm:text-5xl">Studio surfaces</h2>
        <p className="mt-4 text-lg text-ink-soft">
          One composition for building: pick a project, talk, watch the workspace
          update.
        </p>
      </Reveal>
      <div className="grid gap-8 md:grid-cols-3">
        {surfaces.map((item, i) => (
          <Reveal key={item.title} delay={i * 90}>
            <div className="lift-card panel p-5" data-cursor="hover">
              <div className="mono text-xs tracking-[0.16em] text-mint">
                0{i + 1}
              </div>
              <h3 className="mt-3 text-xl font-semibold text-ink">{item.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                {item.body}
              </p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function AgentSection() {
  return (
    <section className="relative overflow-hidden border-y border-line/70">
      <div className="pointer-events-none absolute inset-0 opacity-40" aria-hidden>
        <div className="agent-glow" />
      </div>
      <div className="relative mx-auto grid w-full max-w-6xl gap-10 px-6 py-20 lg:grid-cols-2 lg:items-center">
        <Reveal>
          <h2 className="display text-4xl text-ink sm:text-5xl">
            A dedicated agent per project
          </h2>
          <p className="mt-4 text-lg text-ink-soft">
            Start a chat and Forge runs a coding agent against that folder only.
            Follow-ups stay in context. Stop anytime. Reopen later and keep
            building.
          </p>
          <div className="mt-8">
            <AgentWaveform />
          </div>
        </Reveal>
        <Reveal delay={120}>
          <ul className="space-y-4 text-[15px] text-ink-soft">
            {[
              "Streams assistant text, tools, and terminal activity live",
              "Writes HTML, CSS, JS, and assets into the project workspace",
              "Optional image generation when you explicitly ask for it",
              "Runs stay durable — closing a tab does not kill the job",
            ].map((line) => (
              <li key={line} className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mint pulse-dot" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

export function PreviewSection() {
  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-20">
      <Reveal className="mb-10 max-w-2xl">
        <h2 className="display text-4xl text-ink sm:text-5xl">
          Preview and share
        </h2>
        <p className="mt-4 text-lg text-ink-soft">
          Open pages in the studio preview, or copy a shareable site URL for
          anyone to view — no login required for static previews.
        </p>
      </Reveal>
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div className="grid gap-6 sm:grid-cols-2">
          <Reveal>
            <div className="lift-card panel p-6" data-cursor="hover">
              <h3 className="text-lg font-semibold text-ink">In-studio preview</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                Flip between Files and Preview while the agent works. Catch layout
                issues before you ship the link.
              </p>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <div className="lift-card panel p-6" data-cursor="hover">
              <h3 className="text-lg font-semibold text-ink">Public page links</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                Hosted site URLs open anywhere. Great for client reviews and quick
                stakeholder checks.
              </p>
            </div>
          </Reveal>
        </div>
        <Reveal delay={160}>
          <div className="flex justify-center">
            <PreviewVectors />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function PlansSection() {
  const plans = listPublicPlans();

  return (
    <section id="plans" className="relative border-y border-line/70 bg-surface/30">
      <div className="mx-auto w-full max-w-6xl px-6 py-20">
        <Reveal className="mb-10 max-w-2xl">
          <h2 className="display text-4xl text-ink sm:text-5xl">
            Three plans. Clear capacity.
          </h2>
          <p className="mt-4 text-lg text-ink-soft">
            Start small, grow when project volume climbs. Limits are visible in
            your account — no surprise throttles.
          </p>
        </Reveal>
        <div className="grid gap-4 lg:grid-cols-3">
          {plans.map((plan, i) => (
            <Reveal key={plan.id} delay={i * 80}>
              <article
                data-cursor="hover"
                className={`lift-card panel flex h-full flex-col p-6 ${
                  plan.highlighted
                    ? "border-[color-mix(in_oklab,var(--mint)_50%,var(--line))]"
                    : ""
                }`}
              >
                <h3 className="text-xl font-semibold text-ink">{plan.name}</h3>
                <p className="mt-1 text-sm text-ink-soft">{plan.tagline}</p>
                <p className="mt-5 text-3xl font-semibold text-ink">
                  {plan.priceLabel}
                  <span className="text-base font-normal text-ink-soft">/mo</span>
                </p>
                <ul className="mt-5 flex-1 space-y-2 text-sm text-ink-soft">
                  {plan.features.slice(0, 4).map((f) => (
                    <li key={f}>• {f}</li>
                  ))}
                </ul>
              </article>
            </Reveal>
          ))}
        </div>
        <Reveal delay={200}>
          <div className="mt-8">
            <Link href="/pricing" className="btn btn-primary">
              Compare plans
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function AudienceSection() {
  const audiences = [
    {
      title: "Agencies",
      body: "Spin a project per client brief. Keep workspaces separate and send preview links for approval.",
    },
    {
      title: "Product teams",
      body: "Prototype landing pages and marketing surfaces without waiting on a separate build pipeline.",
    },
    {
      title: "Solo builders",
      body: "Describe the page, iterate in chat, download or host the result when it looks right.",
    },
  ];

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-20">
      <Reveal className="mb-10 max-w-2xl">
        <h2 className="display text-4xl text-ink sm:text-5xl">Who Forge is for</h2>
        <p className="mt-4 text-lg text-ink-soft">
          Built for people who ship pages and sites with agents — not for
          managing ticket queues.
        </p>
      </Reveal>
      <div className="grid gap-8 md:grid-cols-3">
        {audiences.map((item, i) => (
          <Reveal key={item.title} delay={i * 90}>
            <div>
              <h3 className="text-xl font-semibold text-ink">{item.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                {item.body}
              </p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function IsolationSection() {
  return (
    <section className="relative border-y border-line/70">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-20 lg:grid-cols-2 lg:items-center">
        <Reveal>
          <h2 className="display text-4xl text-ink sm:text-5xl">
            Your workspace stays yours
          </h2>
          <p className="mt-4 text-lg text-ink-soft">
            Accounts are isolated. Projects belong to your workspace. Super
            admins can see platform usage — customers only see their own work.
          </p>
          <div className="mt-6 space-y-5 text-[15px] leading-relaxed text-ink-soft">
            <p>
              Sign up with email, choose a plan, and every project you create is
              scoped to your organization.
            </p>
            <p>
              Usage for agent runs and image generation is metered against your
              credits so capacity stays predictable.
            </p>
          </div>
        </Reveal>
        <Reveal delay={140}>
          <div className="flex justify-center">
            <IsolationShield />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function FaqSection() {
  const faqs = [
    {
      q: "Do I need a local IDE?",
      a: "No. Forge runs in the browser. Agents write files on the server workspace for each project.",
    },
    {
      q: "Can teammates share one login?",
      a: "Each person creates an account. Plans include seat capacity so teams can grow without a shared password.",
    },
    {
      q: "What happens when I hit a limit?",
      a: "Create and run actions are blocked until you renew or upgrade. Credits are visible in your studio.",
    },
    {
      q: "Are generated site links public?",
      a: "Static site preview URLs are shareable without login. Studio, files, and APIs stay authenticated.",
    },
  ];

  return (
    <section id="faq" className="mx-auto w-full max-w-6xl px-6 py-20">
      <Reveal className="mb-10 max-w-2xl">
        <h2 className="display text-4xl text-ink sm:text-5xl">FAQ</h2>
        <p className="mt-4 text-lg text-ink-soft">
          Short answers to the questions we hear first.
        </p>
      </Reveal>
      <div className="grid gap-6 md:grid-cols-2">
        {faqs.map((item, i) => (
          <Reveal key={item.q} delay={i * 70}>
            <div className="border-t border-line pt-5">
              <h3 className="text-base font-semibold text-ink">{item.q}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                {item.a}
              </p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function ShipSection() {
  const outcomes = [
    {
      title: "Marketing landings",
      body: "Hero, proof, pricing, FAQ — shipped as static HTML you can preview and share.",
    },
    {
      title: "Service & vertical pages",
      body: "India-ready service pages, location variants, and content scaffolds from a brief.",
    },
    {
      title: "Product shells",
      body: "Clickable HTML prototypes with real files on disk — not throwaway chat paste.",
    },
    {
      title: "Client review builds",
      body: "One project per brief. Send a public preview link; iterate from the same chat.",
    },
  ];

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-20">
      <Reveal className="mb-10 max-w-2xl">
        <h2 className="display text-4xl text-ink sm:text-5xl">
          What teams ship in Forge
        </h2>
        <p className="mt-4 text-lg text-ink-soft">
          Real workspaces, not demos. Describe the page and keep the files.
        </p>
      </Reveal>
      <div className="grid gap-x-10 gap-y-12 sm:grid-cols-2">
        {outcomes.map((item, i) => (
          <Reveal key={item.title} delay={i * 80}>
            <div className="border-t border-line pt-5">
              <h3 className="text-xl font-semibold text-ink">{item.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                {item.body}
              </p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function CreditsSection() {
  return (
    <section className="relative border-y border-line/70 bg-surface/30">
      <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <Reveal>
          <h2 className="display text-4xl text-ink sm:text-5xl">
            Credits you can see
          </h2>
          <p className="mt-4 text-lg text-ink-soft">
            Every plan includes agent runs and image generations. Your studio
            shows what’s left — no hidden throttles mid-build.
          </p>
        </Reveal>
        <Reveal delay={100}>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="mono text-xs tracking-[0.16em] text-mint">Agent</p>
              <p className="mt-2 text-2xl font-semibold text-ink">Chat runs</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                Each message that starts a project agent spends one agent credit.
              </p>
            </div>
            <div>
              <p className="mono text-xs tracking-[0.16em] text-mint">Image</p>
              <p className="mt-2 text-2xl font-semibold text-ink">Studioroom</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                Explicit image generation spends image credits — only when you ask.
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function LoopSection() {
  const beats = [
    { label: "Brief", detail: "Name the project and describe the page." },
    { label: "Build", detail: "The agent edits files in that workspace only." },
    { label: "Preview", detail: "Open the site in studio or share a public URL." },
    { label: "Iterate", detail: "Follow up in the same chat — context stays warm." },
  ];

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-20">
      <Reveal className="mb-12 max-w-2xl">
        <h2 className="display text-4xl text-ink sm:text-5xl">
          The forge loop
        </h2>
        <p className="mt-4 text-lg text-ink-soft">
          A tight cycle from ask to artifact — built for shipping, not for
          watching a spinner.
        </p>
      </Reveal>
      <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {beats.map((beat, i) => (
          <Reveal key={beat.label} delay={i * 90}>
            <li className="relative">
              <span className="mono text-xs tracking-[0.18em] text-mint-deep">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-3 text-xl font-semibold text-ink">{beat.label}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                {beat.detail}
              </p>
            </li>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}

export function CompareSection() {
  const rows = [
    {
      label: "IDE agent alone",
      forge: "Browser studio with project list, chat, and preview together",
    },
    {
      label: "Generic chatbots",
      forge: "Files written to a real workspace you can open and share",
    },
    {
      label: "Shared team logins",
      forge: "Per-account orgs, plans, and credit metering",
    },
  ];

  return (
    <section className="relative border-y border-line/70">
      <div className="mx-auto w-full max-w-6xl px-6 py-20">
        <Reveal className="mb-10 max-w-2xl">
          <h2 className="display text-4xl text-ink sm:text-5xl">
            Why teams pick Forge
          </h2>
          <p className="mt-4 text-lg text-ink-soft">
            Same agent energy — packaged as a studio you can hand to clients and
            teammates.
          </p>
        </Reveal>
        <div className="space-y-0">
          {rows.map((row, i) => (
            <Reveal key={row.label} delay={i * 70}>
              <div className="grid gap-3 border-t border-line py-6 md:grid-cols-[0.85fr_1.15fr] md:gap-10">
                <p className="text-sm font-medium text-ink-soft">{row.label}</p>
                <p className="text-[15px] leading-relaxed text-ink">{row.forge}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HostingSection() {
  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-20">
      <div className="grid gap-10 lg:grid-cols-2 lg:items-end">
        <Reveal>
          <h2 className="display text-4xl text-ink sm:text-5xl">
            Files on your server. Links when you need them.
          </h2>
        </Reveal>
        <Reveal delay={100}>
          <p className="text-lg text-ink-soft">
            Each project owns a disk workspace. Static site URLs stay shareable
            without exposing studio chat or private files.
          </p>
        </Reveal>
      </div>
      <div className="mt-12 grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
        {[
          {
            title: "Workspace on disk",
            body: "HTML, CSS, JS, and assets live under that project — inspect anytime.",
          },
          {
            title: "Shareable previews",
            body: "Hand stakeholders a site link. They don’t need a Forge login.",
          },
          {
            title: "Durable runs",
            body: "Close the tab mid-build. The agent can finish; reopen and continue.",
          },
        ].map((item, i) => (
          <Reveal key={item.title} delay={i * 80}>
            <h3 className="text-lg font-semibold text-ink">{item.title}</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
              {item.body}
            </p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="relative overflow-hidden border-t border-line/70 bg-surface/40">
      <div className="cta-ember" aria-hidden />
      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-6 py-20 sm:flex-row sm:items-center sm:justify-between">
        <Reveal>
          <div className="max-w-xl">
            <h2 className="display text-3xl text-ink sm:text-4xl">
              Ready to forge your next page?
            </h2>
            <p className="mt-3 text-ink-soft">
              Create an account, pick a plan, and start the first project in
              minutes.
            </p>
          </div>
        </Reveal>
        <Reveal delay={100}>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup" className="btn btn-mint">
              Create account
            </Link>
            <Link href="/login" className="btn btn-ghost">
              Sign in
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
