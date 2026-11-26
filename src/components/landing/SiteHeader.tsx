import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
      <Link href="/" className="group flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink text-white shadow-[0_10px_24px_rgba(0,0,0,0.22)]">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path
              d="M3 11.5L8 2.5L13 11.5H3Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path d="M5.2 11.5H10.8" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </span>
        <span className="display text-2xl tracking-tight">Forge</span>
      </Link>

      <nav className="flex items-center gap-2 sm:gap-3">
        <a href="#how" className="btn btn-ghost hidden sm:inline-flex px-4 py-2 text-sm">
          How it works
        </a>
        <Link href="/studio" className="btn btn-primary px-5 py-2.5 text-sm">
          Open studio
        </Link>
      </nav>
    </header>
  );
}
