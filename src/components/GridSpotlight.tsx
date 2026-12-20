"use client";

import React, { useEffect } from "react";

/**
 * Throttled rAF pointer spotlight on the 24px grid background.
 * Updates CSS variables --spot-x / --spot-y only.
 * Disabled automatically on touch devices or prefers-reduced-motion: reduce.
 */
export function GridSpotlight() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (reduced || coarse) return;

    let rafId = 0;
    let latestX = -999;
    let latestY = -999;

    const onMove = (e: PointerEvent) => {
      latestX = e.clientX;
      latestY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          document.documentElement.style.setProperty("--spot-x", `${latestX}px`);
          document.documentElement.style.setProperty("--spot-y", `${latestY}px`);
          rafId = 0;
        });
      }
    };

    const onLeave = () => {
      document.documentElement.style.setProperty("--spot-x", "-999px");
      document.documentElement.style.setProperty("--spot-y", "-999px");
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return <div className="df-grid-spotlight" aria-hidden="true" />;
}
