import Link from "next/link";
import { HeroOrbital } from "@/components/landing/AnimatedVectors";

export function Hero() {
  return (
    <section className="relative mx-auto grid min-h-[82vh] w-full max-w-6xl items-center gap-10 px-6 pb-16 pt-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="absolute inset-0 -z-10 forge-grid opacity-70" aria-hidden />
      <div className="hero-ember" aria-hidden />

      <div className="relative z-10">
        <p className="fade-up mono mb-5 text-xs font-medium uppercase tracking-[0.22em] text-ink-soft">
          One project · one agent · one workspace
        </p>

        <h1 className="display fade-up-delay max-w-4xl text-[clamp(3.2rem,9vw,6.4rem)] text-ink">
          Forge
        </h1>

        <p className="fade-up-delay-2 mt-6 max-w-xl text-lg leading-relaxed text-ink-soft sm:text-xl">
          Chat like you would with an IDE agent. Every project gets its own
          builder that writes real files on your server.
        </p>

        <div className="fade-up-delay-2 mt-10 flex flex-wrap items-center gap-3">
          <Link href="/signup" className="btn btn-mint">
            Start a project
            <span aria-hidden>→</span>
          </Link>
          <Link href="/pricing" className="btn btn-ghost">
            See pricing
          </Link>
        </div>
      </div>

      <div className="relative z-10 fade-up-delay-2 mx-auto w-full max-w-lg lg:max-w-none">
        <HeroOrbital />
      </div>
    </section>
  );
}
