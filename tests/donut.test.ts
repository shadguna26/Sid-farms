import { describe, it, expect } from "vitest";
import { buildDonutSeries } from "@/lib/donut";

describe("Donut Chart Aggregation Helper", () => {
  it("groups slices under 2% into Other and sorts descending", () => {
    const res = buildDonutSeries([
      { key: "tiny", label: "Tiny", value: 1, color: "#111" },
      { key: "big", label: "Big", value: 70, color: "#222" },
      { key: "mid", label: "Mid", value: 29, color: "#333" },
    ]);

    expect(res.total).toBe(100);
    expect(res.slices[0].key).toBe("big");
    expect(res.slices[1].key).toBe("mid");
    expect(res.slices[2].key).toBe("other");
    expect(res.slices[2].value).toBe(1);
    const pctSum = res.slices.reduce((sum, s) => sum + Math.round(s.pct * 10), 0);
    expect(pctSum).toBe(1000); // exactly 100.0%
  });

  it("caps slices at max 6 including Other", () => {
    const res = buildDonutSeries([
      { key: "a", label: "A", value: 30, color: "#111" },
      { key: "b", label: "B", value: 25, color: "#222" },
      { key: "c", label: "C", value: 15, color: "#333" },
      { key: "d", label: "D", value: 10, color: "#444" },
      { key: "e", label: "E", value: 8, color: "#555" },
      { key: "f", label: "F", value: 7, color: "#666" },
      { key: "g", label: "G", value: 5, color: "#777" },
    ]);

    expect(res.total).toBe(100);
    expect(res.slices.length).toBeLessThanOrEqual(6);
    expect(res.slices[res.slices.length - 1].key).toBe("other");
    expect(res.slices.reduce((s, x) => s + x.value, 0)).toBe(res.total);
  });

  it("returns percentages summing to exactly 100.0 for odd totals (e.g. 31 order lines)", () => {
    const res = buildDonutSeries([
      { key: "MATCHED", label: "Matched", value: 22, color: "#16A34A" },
      { key: "EXPLAINED", label: "Reason found", value: 5, color: "#0EA5A4" },
      { key: "UNEXPLAINED", label: "Needs a reason", value: 3, color: "#DC2626" },
      { key: "PENDING", label: "Waiting for data", value: 1, color: "#F59E0B" },
    ]);

    expect(res.total).toBe(31);
    const pctSumTenths = res.slices.reduce((sum, s) => sum + Math.round(s.pct * 10), 0);
    expect(pctSumTenths).toBe(1000);
  });

  it("handles zero/empty data safely", () => {
    const res = buildDonutSeries([
      { key: "a", label: "A", value: 0, color: "#111" },
    ]);
    expect(res.total).toBe(0);
    expect(res.slices).toEqual([]);
  });
});
