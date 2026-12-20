"use client";

import React from "react";
import { HelpCircle } from "lucide-react";
import type { TermDef } from "@/lib/labels";

/**
 * Accessible "What does this mean?" tooltip for renamed terms.
 * Shows the original domain term and a plain one-line explanation.
 */
export function TermHint({
  term,
  showLabel = true,
  className = "",
}: {
  term: TermDef;
  showLabel?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1 relative group ${className}`}>
      {showLabel && <span>{term.label}</span>}
      <button
        type="button"
        aria-label={`What does ${term.label} mean?`}
        className="inline-flex items-center justify-center text-[var(--df-muted)] hover:text-[var(--df-primary)] focus-visible:text-[var(--df-primary)] rounded-full cursor-help transition"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-56 z-50 rounded-lg bg-[var(--df-ink)] text-white p-2.5 text-[11px] leading-snug shadow-lg text-left normal-case tracking-normal font-normal"
      >
        <span className="block font-semibold text-white mb-0.5">
          {term.label}{" "}
          <span className="font-normal text-slate-300">(was: {term.original})</span>
        </span>
        <span className="text-slate-200">{term.help}</span>
      </span>
    </span>
  );
}
