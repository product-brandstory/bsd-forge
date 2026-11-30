/** Inline SVG scenes — CSS-driven motion, no external assets. */

export function HeroOrbital() {
  return (
    <svg
      className="hero-orbital"
      viewBox="0 0 520 420"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <defs>
        <linearGradient id="forgeOrb" x1="80" y1="40" x2="440" y2="380">
          <stop stopColor="var(--mint)" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ff8a3d" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="forgePanel" x1="120" y1="90" x2="400" y2="320">
          <stop stopColor="var(--surface)" />
          <stop offset="1" stopColor="var(--surface-2)" />
        </linearGradient>
        <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="10" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <ellipse
        className="orbit-ring orbit-a"
        cx="260"
        cy="210"
        rx="190"
        ry="118"
        stroke="color-mix(in oklab, var(--mint) 35%, transparent)"
        strokeWidth="1.2"
      />
      <ellipse
        className="orbit-ring orbit-b"
        cx="260"
        cy="210"
        rx="140"
        ry="168"
        stroke="color-mix(in oklab, var(--mint) 22%, transparent)"
        strokeWidth="1"
      />

      <rect
        className="float-card float-card-main"
        x="145"
        y="108"
        width="230"
        height="204"
        rx="22"
        fill="url(#forgePanel)"
        stroke="var(--line)"
        strokeWidth="1.5"
        filter="url(#softGlow)"
      />

      {/* chat bubbles */}
      <rect
        className="bubble bubble-a"
        x="168"
        y="138"
        width="120"
        height="28"
        rx="10"
        fill="color-mix(in oklab, var(--mint) 22%, var(--surface))"
      />
      <rect
        className="bubble bubble-b"
        x="210"
        y="180"
        width="140"
        height="36"
        rx="12"
        fill="color-mix(in oklab, var(--mint) 55%, #1a120e)"
      />
      <rect
        className="bubble bubble-c"
        x="168"
        y="232"
        width="96"
        height="22"
        rx="9"
        fill="color-mix(in oklab, var(--ink-soft) 18%, var(--surface))"
      />

      {/* file sparks */}
      <g className="spark spark-1" filter="url(#softGlow)">
        <rect x="392" y="128" width="52" height="64" rx="10" fill="url(#forgeOrb)" opacity="0.85" />
        <path d="M404 148h28M404 160h22M404 172h26" stroke="#1a100c" strokeWidth="2" strokeLinecap="round" />
      </g>
      <g className="spark spark-2" filter="url(#softGlow)">
        <circle cx="118" cy="250" r="18" fill="var(--mint)" opacity="0.9" />
        <path d="M111 250h14M118 243v14" stroke="#1a100c" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      <g className="spark spark-3">
        <circle cx="400" cy="286" r="8" fill="var(--mint)" />
        <circle cx="420" cy="268" r="4" fill="color-mix(in oklab, var(--mint) 70%, white)" />
      </g>

      {/* drawing cursor */}
      <g className="draw-cursor">
        <path
          d="M286 300l18 46 8-14 16 6-42-38z"
          fill="var(--mint)"
          stroke="#1a100c"
          strokeWidth="1.2"
        />
      </g>
    </svg>
  );
}

export function PreviewVectors() {
  return (
    <svg
      className="section-vector"
      viewBox="0 0 280 160"
      fill="none"
      aria-hidden
    >
      <rect
        className="vec-frame"
        x="24"
        y="28"
        width="160"
        height="104"
        rx="14"
        stroke="var(--line)"
        strokeWidth="1.5"
        fill="color-mix(in oklab, var(--surface) 80%, transparent)"
      />
      <rect className="vec-bar" x="38" y="44" width="70" height="10" rx="5" fill="var(--mint)" opacity="0.7" />
      <rect className="vec-bar delay-1" x="38" y="64" width="112" height="8" rx="4" fill="var(--ink-soft)" opacity="0.35" />
      <rect className="vec-bar delay-2" x="38" y="82" width="96" height="8" rx="4" fill="var(--ink-soft)" opacity="0.25" />
      <circle className="vec-pulse" cx="214" cy="70" r="28" stroke="var(--mint)" strokeWidth="1.5" opacity="0.5" />
      <path
        className="vec-share"
        d="M204 70h20M214 60v20"
        stroke="var(--mint)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        className="vec-link"
        d="M198 98c8 14 32 14 40 0"
        stroke="color-mix(in oklab, var(--mint) 55%, var(--line))"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AgentWaveform() {
  return (
    <svg className="agent-wave" viewBox="0 0 360 120" fill="none" aria-hidden>
      {Array.from({ length: 28 }).map((_, i) => {
        const h = 18 + ((i * 17) % 54);
        return (
          <rect
            key={i}
            className="wave-bar"
            style={{ animationDelay: `${i * 45}ms` }}
            x={12 + i * 12}
            y={(120 - h) / 2}
            width="6"
            height={h}
            rx="3"
            fill="var(--mint)"
            opacity={0.35 + (i % 5) * 0.1}
          />
        );
      })}
    </svg>
  );
}

export function IsolationShield() {
  return (
    <svg className="section-vector isolation-shield" viewBox="0 0 200 180" fill="none" aria-hidden>
      <path
        className="shield-body"
        d="M100 18l64 28v46c0 42-28 72-64 86-36-14-64-44-64-86V46l64-28z"
        fill="color-mix(in oklab, var(--surface) 88%, transparent)"
        stroke="var(--mint)"
        strokeWidth="2"
      />
      <circle className="shield-core" cx="100" cy="88" r="22" fill="var(--mint)" opacity="0.85" />
      <path
        className="shield-check"
        d="M88 88l8 8 16-18"
        stroke="#1a100c"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="shield-orbit" cx="100" cy="88" r="46" stroke="color-mix(in oklab, var(--mint) 40%, transparent)" strokeDasharray="6 10" />
    </svg>
  );
}
