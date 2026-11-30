import { CursorGlow } from "@/components/landing/CursorGlow";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import {
  AgentSection,
  AudienceSection,
  CompareSection,
  CreditsSection,
  FaqSection,
  FinalCta,
  HostingSection,
  IsolationSection,
  LoopSection,
  PlansSection,
  PreviewSection,
  PromiseSection,
  ShipSection,
  StudioSurfaces,
} from "@/components/landing/LandingSections";
import { SiteHeader } from "@/components/landing/SiteHeader";

export default function HomePage() {
  return (
    <main className="forge-mesh relative min-h-screen overflow-x-hidden">
      <CursorGlow />
      <SiteHeader />
      <Hero />
      <PromiseSection />
      <HowItWorks />
      <ShipSection />
      <StudioSurfaces />
      <LoopSection />
      <AgentSection />
      <CreditsSection />
      <PreviewSection />
      <HostingSection />
      <PlansSection />
      <CompareSection />
      <AudienceSection />
      <IsolationSection />
      <FaqSection />
      <FinalCta />
      <footer className="border-t border-line/80 px-6 py-8 text-center text-sm text-ink-soft">
        Forge · project agents · one workspace per project
      </footer>
    </main>
  );
}
