import Link from "next/link";

export function Hero() {
  return (
    <section className="relative mx-auto flex min-h-[78vh] w-full max-w-6xl flex-col justify-center px-6 pb-16 pt-8">
      <div className="absolute inset-0 -z-10 forge-grid opacity-70" aria-hidden />

      <p className="fade-up mono mb-5 text-xs font-medium uppercase tracking-[0.22em] text-ink-soft">
        One project · one agent · one workspace
      </p>

      <h1 className="display fade-up-delay max-w-4xl text-[clamp(3.2rem,9vw,6.4rem)] text-ink">
        Forge
      </h1>

      <p className="fade-up-delay-2 mt-6 max-w-xl text-lg leading-relaxed text-ink-soft sm:text-xl">
        Talk like you would in Cursor. Every project you start from the web gets
        its own dedicated agent that builds files on your server.
      </p>

      <div className="fade-up-delay-2 mt-10 flex flex-wrap items-center gap-3">
        <Link href="/studio" className="btn btn-mint">
          Start a project
          <span aria-hidden>→</span>
        </Link>
        <a href="#how" className="btn btn-ghost">
          See the flow
        </a>
      </div>

      <div className="fade-up-delay-2 mt-14 grid max-w-3xl gap-3 sm:grid-cols-3">
        {[
          { label: "Chat", detail: "Natural language in" },
          { label: "Agent", detail: "Cursor SDK per project" },
          { label: "Files", detail: "Live workspace on disk" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-line bg-surface/70 px-4 py-3 backdrop-blur-sm"
          >
            <div className="text-sm font-semibold text-ink">{item.label}</div>
            <div className="mt-1 text-sm text-ink-soft">{item.detail}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
