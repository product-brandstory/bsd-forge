import Link from "next/link";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export function SiteHeader() {
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
      <ForgeLogo showStudio={false} />

      <nav className="flex items-center gap-2 sm:gap-3">
        <ThemeToggle />
        <Link
          href="/pricing"
          className="btn btn-ghost hidden sm:inline-flex px-4 py-2 text-sm"
        >
          Pricing
        </Link>
        <a href="#how" className="btn btn-ghost hidden sm:inline-flex px-4 py-2 text-sm">
          How it works
        </a>
        <Link href="/login" className="btn btn-ghost px-4 py-2 text-sm">
          Sign in
        </Link>
        <Link href="/signup" className="btn btn-primary px-5 py-2.5 text-sm">
          Get started
        </Link>
      </nav>
    </header>
  );
}
