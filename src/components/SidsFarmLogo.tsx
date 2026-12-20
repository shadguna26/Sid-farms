import React from "react";

/**
 * Reusable official Sid's Farm brand logo component.
 * Preserves natural aspect ratio (object-contain) and brand colours across all modules.
 */
export function SidsFarmLogo({
  size = "md",
  showSubtitle = false,
}: {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
}) {
  const heightClass =
    size === "sm" ? "h-8" : size === "lg" ? "h-12" : "h-10";

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/sids-farm-logo.png"
        alt="Sid's Farm"
        className={`${heightClass} w-auto object-contain shrink-0 rounded-md`}
      />
      <div className="min-w-0">
        <div className="font-bold text-sm leading-tight text-[var(--df-ink)] truncate">
          Sid&apos;s Farm
        </div>
        {showSubtitle && (
          <div className="text-[11px] text-[var(--df-muted)] truncate">
            Distribution &amp; Checks
          </div>
        )}
      </div>
    </div>
  );
}
