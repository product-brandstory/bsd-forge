"use client";

import { useEffect, useState } from "react";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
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
        <div className="flex flex-col items-center gap-3 text-center">
          <ForgeLogo href="" />
          <p className="text-sm text-ink-soft">Loading studio…</p>
        </div>
      </div>
    );
  }

  return <StudioApp />;
}
