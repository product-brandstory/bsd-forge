"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Soft ember cursor + trailing ring for the marketing homepage.
 * Disabled on coarse pointers / reduced motion.
 */
export function CursorGlow() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const pos = useRef({ x: 0, y: 0 });
  const ring = useRef({ x: 0, y: 0 });
  const hovering = useRef(false);
  const raf = useRef<number>(0);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduce) return;
    setEnabled(true);

    const onMove = (e: PointerEvent) => {
      pos.current.x = e.clientX;
      pos.current.y = e.clientY;
    };

    const onOver = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      hovering.current = Boolean(
        t?.closest("a, button, .btn, input, textarea, [data-cursor='hover']"),
      );
    };

    const tick = () => {
      ring.current.x += (pos.current.x - ring.current.x) * 0.18;
      ring.current.y += (pos.current.y - ring.current.y) * 0.18;

      if (dotRef.current) {
        const s = hovering.current ? 0.55 : 1;
        dotRef.current.style.transform = `translate3d(${pos.current.x}px, ${pos.current.y}px, 0) translate(-50%, -50%) scale(${s})`;
      }
      if (ringRef.current) {
        const s = hovering.current ? 1.55 : 1;
        ringRef.current.style.transform = `translate3d(${ring.current.x}px, ${ring.current.y}px, 0) translate(-50%, -50%) scale(${s})`;
        ringRef.current.style.opacity = hovering.current ? "0.95" : "0.7";
      }
      raf.current = requestAnimationFrame(tick);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerover", onOver, { passive: true });
    raf.current = requestAnimationFrame(tick);
    document.documentElement.classList.add("forge-cursor-on");

    return () => {
      cancelAnimationFrame(raf.current);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerover", onOver);
      document.documentElement.classList.remove("forge-cursor-on");
    };
  }, []);

  if (!enabled) return null;

  return (
    <div className="forge-cursor-layer" aria-hidden>
      <div ref={ringRef} className="forge-cursor-ring" />
      <div ref={dotRef} className="forge-cursor-dot" />
    </div>
  );
}
