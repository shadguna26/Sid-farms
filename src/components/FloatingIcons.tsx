"use client";

import React, { useEffect, useRef } from "react";
import { Milk, Truck, Package, Receipt, MapPin, Scale } from "lucide-react";

const ICON_CONFIG = [
  { Icon: Milk, top: "14%", left: "6%", depth: 1.0, rotate: "-8deg" },
  { Icon: Truck, top: "22%", right: "7%", depth: 0.75, rotate: "6deg" },
  { Icon: Package, bottom: "20%", left: "9%", depth: 0.55, rotate: "10deg" },
  { Icon: Receipt, bottom: "16%", right: "8%", depth: 0.9, rotate: "-6deg" },
  { Icon: MapPin, top: "52%", left: "4%", depth: 0.65, rotate: "-4deg" },
  { Icon: Scale, top: "48%", right: "5%", depth: 0.85, rotate: "7deg" },
];

/**
 * 6 decorative line icons that subtly float and drift toward the cursor (max ~16px).
 * Transform-only, spring-eased via rAF.
 * Disabled on touch devices and prefers-reduced-motion: reduce.
 * Use ONLY on Login, Home banner, and empty states — never inside data tables or forms.
 */
export function FloatingIcons({ className = "" }: { className?: string }) {
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (reduced || coarse) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const animate = () => {
      // Smooth spring lerp
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;

      itemRefs.current.forEach((el, idx) => {
        if (!el) return;
        const depth = ICON_CONFIG[idx].depth;
        const x = (currentX * 16 * depth).toFixed(2);
        const y = (currentY * 16 * depth).toFixed(2);
        el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${ICON_CONFIG[idx].rotate})`;
      });

      if (Math.abs(targetX - currentX) > 0.002 || Math.abs(targetY - currentY) > 0.002) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetX = (e.clientX / w - 0.5) * 2;
      targetY = (e.clientY / h - 0.5) * 2;
      if (!rafId) rafId = window.requestAnimationFrame(animate);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className={`pointer-events-none select-none overflow-hidden absolute inset-0 ${className}`}
      aria-hidden="true"
    >
      {ICON_CONFIG.map(({ Icon, top, bottom, left, right, rotate }, i) => (
        <div
          key={i}
          ref={(el) => {
            itemRefs.current[i] = el;
          }}
          style={{
            top,
            bottom,
            left,
            right,
            transform: `translate3d(0,0,0) rotate(${rotate})`,
            willChange: "transform",
          }}
          className="absolute text-[var(--df-primary)] opacity-[0.14]"
        >
          <Icon className="w-7 h-7" strokeWidth={1.6} />
        </div>
      ))}
    </div>
  );
}
