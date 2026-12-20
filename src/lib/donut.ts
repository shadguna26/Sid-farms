export interface RawDonutDatum {
  key: string;
  label: string;
  value: number;
  color: string;
  href?: string;
}

export interface DonutSlice extends RawDonutDatum {
  pct: number; // Integer % or 1-decimal adjusted so all slices sum to exactly 100
}

export interface DonutSeries {
  total: number;
  slices: DonutSlice[];
}

/**
 * Pure helper to build a donut chart series server-side:
 * - Filters out zero/negative values
 * - Sorts descending
 * - Groups slices < 2% (and any beyond max 5 non-Other) into "Other"
 * - Adjusts largest slice rounding remainder so percentages sum to EXACTLY 100
 */
export function buildDonutSeries(
  raw: RawDonutDatum[],
  opts?: { maxSlices?: number; otherColor?: string; preserveOrder?: boolean }
): DonutSeries {
  const maxSlices = opts?.maxSlices ?? 6;
  const otherColor = opts?.otherColor ?? "#64748B";

  const positive = raw.filter((d) => d.value > 0);
  const total = positive.reduce((acc, d) => acc + d.value, 0);

  if (total === 0) {
    return { total: 0, slices: [] };
  }

  const ordered = opts?.preserveOrder
    ? [...positive]
    : [...positive].sort((a, b) => b.value - a.value);

  const main: RawDonutDatum[] = [];
  let otherValue = 0;

  for (const item of ordered) {
    const share = item.value / total;
    if (share < 0.02 || main.length >= maxSlices - 1) {
      if (ordered.length <= maxSlices && share >= 0.02) {
        main.push(item);
      } else {
        otherValue += item.value;
      }
    } else {
      main.push(item);
    }
  }

  if (otherValue > 0) {
    main.push({
      key: "other",
      label: "Other",
      value: otherValue,
      color: otherColor,
    });
  }

  // Largest-remainder rounding so percentages sum to exactly 100.0 (1 decimal)
  const rawTenths = main.map((s) => (s.value / total) * 1000);
  const floors = rawTenths.map((x) => Math.floor(x));
  let remainder = 1000 - floors.reduce((a, b) => a + b, 0);

  const indices = rawTenths
    .map((val, idx) => ({ idx, frac: val - Math.floor(val) }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < indices.length && remainder > 0; i++) {
    floors[indices[i].idx] += 1;
    remainder -= 1;
  }

  const slices: DonutSlice[] = main.map((s, idx) => ({
    ...s,
    pct: floors[idx] / 10,
  }));

  return { total, slices };
}

export const STATUS_COLORS = {
  MATCHED: "#16A34A",
  PAID: "#16A34A",
  RESOLVED: "#16A34A",
  EXPLAINED: "#0EA5A4",
  IN_PROGRESS: "#0EA5A4",
  WAITING: "#F59E0B",
  PARTIAL: "#F59E0B",
  NEEDS_REASON: "#DC2626",
  UNPAID: "#DC2626",
  OPEN: "#DC2626",
  UNMATCHED: "#6366F1",
} as const;

export const CATEGORICAL_COLORS = [
  "#2F5BEA",
  "#0EA5A4",
  "#6366F1",
  "#F59E0B",
  "#8B5CF6",
  "#64748B",
] as const;
