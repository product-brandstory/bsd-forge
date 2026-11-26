import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { SiteHeader } from "@/components/landing/SiteHeader";

export default function HomePage() {
  return (
    <main className="forge-mesh relative min-h-screen overflow-hidden">
      <SiteHeader />
      <Hero />
      <HowItWorks />
      <footer className="border-t border-line/80 px-6 py-8 text-center text-sm text-ink-soft">
        Forge · local Cursor agents · one workspace per project
      </footer>
    </main>
  );
}
