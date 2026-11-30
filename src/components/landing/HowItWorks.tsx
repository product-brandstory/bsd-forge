import { Reveal } from "@/components/landing/Reveal";

const steps = [
  {
    n: "01",
    title: "Create a project",
    body: "Name it. Forge makes a private workspace folder and binds a fresh agent to it.",
  },
  {
    n: "02",
    title: "Chat the way you think",
    body: "Describe features, bugs, or scaffolds. The agent streams thinking, tools, and replies.",
  },
  {
    n: "03",
    title: "Watch files appear",
    body: "Everything lands in that project’s workspace. Open Files, preview the site, keep going.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative mx-auto w-full max-w-6xl px-6 py-20">
      <Reveal className="mb-10 max-w-2xl">
        <h2 className="display text-4xl text-ink sm:text-5xl">Clear by design</h2>
        <p className="mt-4 text-lg text-ink-soft">
          No mystery panels. Three surfaces only: your projects, the conversation,
          and the files the agent writes.
        </p>
      </Reveal>

      <div className="grid gap-4 md:grid-cols-3">
        {steps.map((step, i) => (
          <Reveal key={step.n} delay={i * 100}>
            <article className="lift-card panel p-6" data-cursor="hover">
              <div className="mono text-xs tracking-[0.18em] text-mint-deep">
                {step.n}
              </div>
              <h3 className="mt-4 text-xl font-semibold tracking-tight">
                {step.title}
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                {step.body}
              </p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
