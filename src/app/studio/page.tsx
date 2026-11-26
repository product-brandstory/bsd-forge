"use client";

import { useEffect, useState } from "react";
import { StudioApp } from "@/components/studio/StudioApp";

export default function StudioPage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Avoid SSR HTML so browser extensions cannot poison the hydrate tree
  if (!mounted) {
    return (
      <div className="studio-shell grid min-h-screen place-items-center px-6">
        <div className="text-center">
          <div className="display text-3xl tracking-tight">Forge</div>
          <p className="mt-2 text-sm text-ink-soft">Loading studio…</p>
        </div>
      </div>
    );
  }

  return <StudioApp />;
}
