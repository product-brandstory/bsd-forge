import Link from "next/link";

type Props = {
  href?: string;
  showStudio?: boolean;
  className?: string;
};

/** Mark + wordmark aligned to the studio emerald theme. */
export function ForgeLogo({
  href = "/",
  showStudio = true,
  className = "",
}: Props) {
  const mark = (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <rect width="28" height="28" rx="8" fill="#0B2423" />
      <g transform="translate(14 14) rotate(-18) translate(-14 -14)">
        <rect x="7.2" y="7" width="3.2" height="14" rx="1.6" fill="#6BA892" />
        <rect x="12.4" y="7" width="3.2" height="14" rx="1.6" fill="#3D7A64" />
        <rect x="17.6" y="7" width="3.2" height="14" rx="1.6" fill="#0F4F3D" />
      </g>
    </svg>
  );

  const wordmark = (
    <span className="flex items-center gap-2">
      <span className="text-[1.05rem] font-semibold tracking-[-0.03em] text-ink">
        Forge
      </span>
      {showStudio ? (
        <>
          <span
            className="hidden h-3.5 w-px bg-[color-mix(in_oklab,var(--ink)_18%,transparent)] sm:block"
            aria-hidden
          />
          <span className="hidden text-[0.95rem] font-medium tracking-[-0.02em] text-ink-soft sm:inline">
            Studio
          </span>
        </>
      ) : null}
    </span>
  );

  if (!href) {
    return (
      <span className={`inline-flex items-center gap-2.5 ${className}`}>
        {mark}
        {wordmark}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2.5 transition-opacity hover:opacity-90 ${className}`}
      aria-label="Forge Studio"
    >
      {mark}
      {wordmark}
    </Link>
  );
}
