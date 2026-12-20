"use client";

import React, { useSyncExternalStore } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import type { DonutSlice } from "@/lib/donut";

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

export function DonutChartCard({
  title,
  caption,
  total,
  unit,
  slices,
  formatValue,
  onSelectSlice,
  activeKey,
  size = 180,
}: {
  title: string;
  caption: string;
  total: number;
  unit: string;
  slices: DonutSlice[];
  formatValue?: (val: number) => string;
  onSelectSlice?: (slice: DonutSlice) => void;
  activeKey?: string | null;
  size?: number;
}) {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const fmt = formatValue || ((n: number) => new Intl.NumberFormat("en-IN").format(n));

  return (
    <div className="df-card p-5 flex flex-col h-full">
      <h3 className="text-sm font-bold text-[var(--df-ink)] mb-3">{title}</h3>

      {total <= 0 || slices.length === 0 ? (
        <div className="flex-1 flex items-center justify-center min-h-[160px] rounded-lg border border-dashed border-[var(--df-border)] bg-[var(--df-surface-subtle)] text-xs text-[var(--df-muted)]">
          No data for this period
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4 flex-1">
          {/* Donut + Center Total */}
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="62%"
                  outerRadius="90%"
                  paddingAngle={1.5}
                  isAnimationActive={!reducedMotion}
                  animationDuration={420}
                  onClick={(entry) => {
                    if (onSelectSlice && entry?.payload) {
                      onSelectSlice(entry.payload as DonutSlice);
                    }
                  }}
                >
                  {slices.map((s) => {
                    const isActive = activeKey ? activeKey === s.key : true;
                    return (
                      <Cell
                        key={s.key}
                        fill={s.color}
                        opacity={isActive ? 1 : 0.35}
                        stroke="var(--df-surface)"
                        strokeWidth={2}
                        className={onSelectSlice ? "cursor-pointer outline-none" : "outline-none"}
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${fmt(Number(value))} (${slices.find((x) => x.label === name)?.pct ?? 0}%)`,
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--df-surface)",
                    borderColor: "var(--df-border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "var(--df-ink)",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <span className="text-lg font-bold text-[var(--df-ink)] leading-tight">
                {fmt(total)}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--df-muted)]">
                {unit}
              </span>
            </div>
          </div>

          {/* Accessible Keyboard-Focusable Legend (colour + text + count + %) */}
          <ul className="flex-1 w-full space-y-1.5 min-w-0" aria-label={`${title} legend`}>
            {slices.map((s) => {
              const isSelected = activeKey === s.key;
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    aria-label={`${s.label}: ${fmt(s.value)} ${unit}, ${s.pct}%`}
                    aria-pressed={activeKey ? isSelected : undefined}
                    onClick={() => onSelectSlice?.(s)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-xs text-left transition cursor-pointer ${
                      isSelected
                        ? "bg-[var(--df-primary-soft)] font-semibold"
                        : "hover:bg-[var(--df-surface-subtle)]"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/10"
                        style={{ backgroundColor: s.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-[var(--df-ink)] font-medium">
                        {s.label}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--df-muted)]">
                      <strong className="text-[var(--df-ink)]">{fmt(s.value)}</strong> · {s.pct}%
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="text-[11px] text-[var(--df-muted)] mt-3 pt-2 border-t border-[var(--df-border)]">
        {caption}
      </p>
    </div>
  );
}
