"use client";

import React, { useEffect, useState } from "react";

export function CountUpNumber({
  value,
  durationMs = 520,
}: {
  value: number;
  durationMs?: number;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    if (reduced || durationMs <= 0) {
      rafId = window.requestAnimationFrame(() => setDisplay(value));
      return () => window.cancelAnimationFrame(rafId);
    }

    const start = performance.now();
    const from = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return <>{new Intl.NumberFormat("en-IN").format(display)}</>;
}
