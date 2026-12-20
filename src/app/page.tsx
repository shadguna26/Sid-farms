"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  TrendingUp,
  Package,
  Truck,
  AlertCircle,
  SlidersHorizontal,
  Upload,
  ClipboardCheck,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  IndianRupee,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TermHint } from "@/components/TermHint";
import { CountUpNumber } from "@/components/CountUpNumber";
import { FloatingIcons } from "@/components/FloatingIcons";
import { DonutChartCard } from "@/components/DonutChartCard";
import type { DonutSeries } from "@/lib/donut";
import { getFallbackDashboard } from "@/lib/demo-fallback";
import { TERMS } from "@/lib/labels";
import { formatNumber, formatPaiseToINR } from "@/lib/format";

interface DashboardData {
  kpis: {
    totalSalesPacks: number;
    totalIntendedPacks: number;
    totalActualDeliveriesPacks: number;
    totalDispatchDevPacks: number;
    totalSalesDevPacks: number;
    totalDeviationPacks: number;
    totalReturnedPacks: number;
    fulfilmentPct: number | null;
    totalReceivablePaise: number;
    totalInvoicedTotalPaise: number;
    totalAdjustedPaise: number;
    totalAllocatedPaymentPaise: number;
    totalPaymentGapPaise: number;
    orderLineCount: number;
    openExceptions: number;
    excludedInternalTransferPacks: number;
    excludedInternalTransferCount: number;
  };
  reasonBreakdown: Array<{ code: string; qtyPacks: number }>;
  charts?: {
    reasonsDonut: DonutSeries;
    checkResultsDonut: DonutSeries;
    moneyStatusDonut: DonutSeries;
  };
  statusCounts: {
    qty: Record<string, number>;
    sales: Record<string, number>;
    payment: Record<string, number>;
    dataQuality: Record<string, number>;
  };
  dailyTrend: Array<{ date: string; intended: number; dispatched: number; sold: number }>;
  filters: {
    dates: string[];
    parties: Array<{ id: string; code: string; name: string; type: string }>;
    skus: Array<{ id: string; code: string; name: string }>;
    destinations: Array<{ id: string; code: string; name: string }>;
    dcs: Array<{ id: string; code: string; name: string }>;
  };
}

type DatePreset = "ALL" | "TODAY" | "YESTERDAY" | "WEEK" | "CUSTOM";

export default function HomePage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [preset, setPreset] = useState<DatePreset>("WEEK");
  const [filterOpen, setFilterOpen] = useState(false);
  const [date, setDate] = useState("");
  const [partyId, setPartyId] = useState("");
  const [skuId, setSkuId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [dcId, setDcId] = useState("");
  const [loading, setLoading] = useState(true);

  // Resolve preset -> date filter using available seeded dates
  const applyPreset = (p: DatePreset, availableDates: string[]) => {
    setPreset(p);
    const sorted = [...availableDates].sort();
    if (p === "TODAY" && sorted.length > 0) {
      setDate(sorted[sorted.length - 1]);
    } else if (p === "YESTERDAY" && sorted.length > 1) {
      setDate(sorted[sorted.length - 2]);
    } else if (p === "WEEK" || p === "ALL") {
      setDate("");
    } else if (p === "CUSTOM") {
      setFilterOpen(true);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (partyId) params.set("partyId", partyId);
    if (skuId) params.set("skuId", skuId);
    if (destinationId) params.set("destinationId", destinationId);
    if (dcId) params.set("dcId", dcId);

    let active = true;
    fetch(`/api/dashboard?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        if (json && json.kpis) {
          setData(json);
        } else {
          setData(
            getFallbackDashboard({
              date: date || undefined,
              partyId: partyId || undefined,
              skuId: skuId || undefined,
              destinationId: destinationId || undefined,
              dcId: dcId || undefined,
            })
          );
        }
      })
      .catch(() => {
        if (active) {
          setData(
            getFallbackDashboard({
              date: date || undefined,
              partyId: partyId || undefined,
              skuId: skuId || undefined,
              destinationId: destinationId || undefined,
              dcId: dcId || undefined,
            })
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, partyId, skuId, destinationId, dcId]);

  const k = data?.kpis;
  const maxReasonQty = Math.max(
    1,
    ...(data?.reasonBreakdown.map((r) => r.qtyPacks) || [1])
  );

  // Fixed-template plain sentence from real data (NO AI)
  const plainSummary = k
    ? k.totalIntendedPacks === 0
      ? "No planned packs match this filter yet. Upload a sheet to start checking."
      : `${formatNumber(k.totalActualDeliveriesPacks)} of ${formatNumber(k.totalIntendedPacks)} packs delivered. ${
          k.totalDispatchDevPacks === 0
            ? "No delivery difference."
            : `${formatNumber(Math.abs(k.totalDispatchDevPacks))} ${
                k.totalDispatchDevPacks > 0 ? "short" : "over"
              }, ${k.openExceptions} open ${k.openExceptions === 1 ? "issue" : "issues"}.`
        }`
    : "Loading today's summary...";

  const activeFilterCount = [partyId, skuId, destinationId, dcId, date].filter(Boolean).length;

  return (
    <AppShell
      title="Home"
      subtitle="Clear daily snapshot across sales, planned packs, deliveries, differences, and reasons."
    >
      {/* Top Plain Sentence Hero + Floating Line Icons */}
      <section className="df-card relative overflow-hidden p-6">
        <FloatingIcons className="opacity-70" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--df-primary)] mb-1">
              Plain summary {date ? `· ${date}` : "· This week"}
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[var(--df-ink)] tracking-tight leading-snug">
              {plainSummary}
            </p>
            <p className="text-xs text-[var(--df-muted)] mt-1.5">
              Excludes <strong>{k?.excludedInternalTransferPacks ?? 0}</strong> packs{" "}
              <TermHint term={TERMS.internalMove} showLabel={false} /> moved between our sites.
              Returns tracked separately: <strong>{k?.totalReturnedPacks ?? 0}</strong> packs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "TODAY", label: "Today" },
                { id: "YESTERDAY", label: "Yesterday" },
                { id: "WEEK", label: "This week" },
                { id: "CUSTOM", label: "Custom" },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => applyPreset(btn.id, data?.filters.dates || [])}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                  preset === btn.id
                    ? "bg-[var(--df-primary)] text-white border-[var(--df-primary)]"
                    : "bg-[var(--df-surface)] text-[var(--df-ink)] border-[var(--df-border)] hover:border-[var(--df-primary)]"
                }`}
              >
                {btn.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              aria-expanded={filterOpen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--df-border)] bg-[var(--df-surface)] hover:bg-[var(--df-surface-subtle)] cursor-pointer transition"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filter
              {activeFilterCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0 rounded-full bg-[var(--df-primary-soft)] text-[var(--df-primary)] text-[10px]">
                  {activeFilterCount}
                </span>
              )}
              {filterOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Collapsible Filter Panel (no cursor effects inside forms) */}
        {filterOpen && (
          <div className="relative z-10 mt-5 pt-4 border-t border-[var(--df-border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">
                Delivery date
              </label>
              <select
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setPreset("CUSTOM");
                }}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-1.5 text-xs"
              >
                <option value="">All dates</option>
                {data?.filters.dates.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">
                Customer
              </label>
              <select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-1.5 text-xs"
              >
                <option value="">All customers</option>
                {data?.filters.parties.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.type})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">
                <TermHint term={TERMS.product} />
              </label>
              <select
                value={skuId}
                onChange={(e) => setSkuId(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-1.5 text-xs"
              >
                <option value="">All products</option>
                {data?.filters.skus.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">
                Destination
              </label>
              <select
                value={destinationId}
                onChange={(e) => setDestinationId(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-1.5 text-xs"
              >
                <option value="">All destinations</option>
                {data?.filters.destinations.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">
                  DC
                </label>
                <select
                  value={dcId}
                  onChange={(e) => setDcId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-1.5 text-xs"
                >
                  <option value="">All DCs</option>
                  {data?.filters.dcs.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDate("");
                    setPartyId("");
                    setSkuId("");
                    setDestinationId("");
                    setDcId("");
                    setPreset("WEEK");
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[var(--df-primary)] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* First-run strip: Upload -> Check -> Fix issues */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          { href: "/upload", icon: Upload, step: "1", title: "Upload", desc: "Import Excel, CSV, or manual sheet" },
          { href: "/reconciliation", icon: ClipboardCheck, step: "2", title: "Check", desc: "Compare planned vs sent vs sold" },
          { href: "/exceptions", icon: AlertTriangle, step: "3", title: "Fix issues", desc: `${k?.openExceptions ?? 0} open waiting for review` },
        ].map(({ href, icon: Icon, step, title, desc }) => (
          <Link
            key={href}
            href={href}
            className="df-card df-card-lift p-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[var(--df-primary-soft)] text-[var(--df-primary)] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-[var(--df-ink)]">
                  {step}. {title}
                </div>
                <div className="text-[11px] text-[var(--df-muted)]">{desc}</div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--df-muted)]" />
          </Link>
        ))}
      </section>

      {/* Empty state if filtered to zero rows */}
      {!loading && k && k.orderLineCount === 0 ? (
        <div className="df-card relative overflow-hidden p-12 text-center">
          <FloatingIcons />
          <div className="relative z-10 space-y-3">
            <h2 className="text-base font-bold text-[var(--df-ink)]">No rows match your current filter</h2>
            <p className="text-xs text-[var(--df-muted)]">
              Clear your filters or upload a new delivery sheet to see live checks.
            </p>
            <Link
              href="/upload"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white text-xs font-semibold transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload a sheet
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* 5 Primary KPI Cards in Exact Requested Order: Sales, Planned, Delivered, Difference, Reasons */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <Link href="/reconciliation" className="df-card df-card-lift p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--df-muted)]">
                <span>Sales</span>
                <TrendingUp className="w-4 h-4 text-[var(--df-success)]" />
              </div>
              <div className="text-3xl font-bold text-[var(--df-ink)] tracking-tight mt-2">
                {k ? <CountUpNumber value={k.totalSalesPacks} /> : "—"}
              </div>
              <div className="text-[11px] text-[var(--df-muted)] mt-1">Packs from sales records</div>
            </Link>

            <Link href="/reconciliation" className="df-card df-card-lift p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--df-muted)]">
                <TermHint term={TERMS.planned} />
                <Package className="w-4 h-4 text-[var(--df-primary)]" />
              </div>
              <div className="text-3xl font-bold text-[var(--df-ink)] tracking-tight mt-2">
                {k ? <CountUpNumber value={k.totalIntendedPacks} /> : "—"}
              </div>
              <div className="text-[11px] text-[var(--df-muted)] mt-1">Approved T-2 plan</div>
            </Link>

            <Link href="/reconciliation" className="df-card df-card-lift p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--df-muted)]">
                <TermHint term={TERMS.delivered} />
                <Truck className="w-4 h-4 text-[var(--df-accent)]" />
              </div>
              <div className="text-3xl font-bold text-[var(--df-ink)] tracking-tight mt-2">
                {k ? <CountUpNumber value={k.totalActualDeliveriesPacks} /> : "—"}
              </div>
              <div className="text-[11px] text-[var(--df-muted)] mt-1">
                <TermHint term={TERMS.fillRate} />:{" "}
                <strong>{k?.fulfilmentPct !== null && k?.fulfilmentPct !== undefined ? `${k.fulfilmentPct}%` : "N/A"}</strong>
              </div>
            </Link>

            <Link href="/reconciliation?qtyStatus=UNEXPLAINED" className="df-card df-card-lift p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--df-muted)]">
                <TermHint term={TERMS.difference} />
                <AlertCircle className="w-4 h-4 text-[var(--df-warning)]" />
              </div>
              <div className="text-3xl font-bold text-[var(--df-ink)] tracking-tight mt-2">
                {k ? <CountUpNumber value={k.totalDeviationPacks} /> : "—"}
              </div>
              <div className="text-[11px] text-[var(--df-muted)] mt-1">
                Sent gap: {k?.totalDispatchDevPacks ?? 0} · Sales gap: {k?.totalSalesDevPacks ?? 0}
              </div>
            </Link>

            <div className="df-card p-5">
              <div className="text-xs font-semibold text-[var(--df-muted)] mb-2">Reasons</div>
              {data && data.reasonBreakdown.length > 0 ? (
                <div className="space-y-2">
                  {data.reasonBreakdown.slice(0, 3).map((r) => (
                    <div key={r.code} className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="truncate text-[var(--df-ink)] font-medium">
                          {r.code.replace(/_/g, " ")}
                        </span>
                        <span className="font-bold text-[var(--df-ink)]">{r.qtyPacks}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--df-surface-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--df-accent)]"
                          style={{ width: `${Math.max(8, (r.qtyPacks / maxReasonQty) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[var(--df-muted)]">No reasons attached yet.</div>
              )}
            </div>
          </section>

          {/* Three Requested Donut Charts (server-computed percentages summing to 100%) */}
          {data?.charts && (
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <DonutChartCard
                title="Why packs fell short"
                caption="Click any reason to open Checks. Only verified reason codes explain a gap."
                total={data.charts.reasonsDonut.total}
                unit="packs"
                slices={data.charts.reasonsDonut.slices}
                size={156}
                onSelectSlice={(s) =>
                  router.push(
                    s.key === "needs_a_reason"
                      ? "/reconciliation?qtyStatus=UNEXPLAINED"
                      : `/reconciliation?q=${encodeURIComponent(s.key)}`
                  )
                }
              />
              <DonutChartCard
                title="Check results"
                caption="Order lines split by quantity check status. Click a slice to filter Checks."
                total={data.charts.checkResultsDonut.total}
                unit="lines"
                slices={data.charts.checkResultsDonut.slices}
                size={156}
                onSelectSlice={(s) =>
                  router.push(`/reconciliation?qtyStatus=${encodeURIComponent(s.key)}`)
                }
              />
              <DonutChartCard
                title="Money status"
                caption="Rupee breakdown across invoices and unmatched payments. Click to inspect."
                total={data.charts.moneyStatusDonut.total}
                unit="₹"
                slices={data.charts.moneyStatusDonut.slices}
                formatValue={(v) => `₹${formatNumber(v)}`}
                size={156}
                onSelectSlice={(s) =>
                  router.push(
                    s.key === "UNMATCHED"
                      ? "/reconciliation"
                      : `/reconciliation?paymentStatus=${encodeURIComponent(s.key)}`
                  )
                }
              />
            </section>
          )}

          {/* 12-col Payment Summary */}
          <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-3 df-card p-4">
              <div className="text-xs font-semibold text-[var(--df-muted)] flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5 text-[var(--df-primary)]" />
                <TermHint term={TERMS.amountDue} />
              </div>
              <div className="text-xl font-bold text-[var(--df-ink)] mt-1">
                {k ? formatPaiseToINR(k.totalReceivablePaise) : "—"}
              </div>
            </div>
            <div className="md:col-span-3 df-card p-4">
              <div className="text-xs font-semibold text-[var(--df-muted)]">Imported invoices</div>
              <div className="text-xl font-bold text-[var(--df-ink)] mt-1">
                {k ? formatPaiseToINR(k.totalInvoicedTotalPaise) : "—"}
              </div>
              <div className="text-[11px] text-[var(--df-muted)]">
                <TermHint term={TERMS.shortSupplyCredit} />: {k ? formatPaiseToINR(k.totalAdjustedPaise) : "—"}
              </div>
            </div>
            <div className="md:col-span-3 df-card p-4">
              <div className="text-xs font-semibold text-[var(--df-muted)]">Payments matched</div>
              <div className="text-xl font-bold text-[var(--df-success)] mt-1">
                {k ? formatPaiseToINR(k.totalAllocatedPaymentPaise) : "—"}
              </div>
            </div>
            <div className="md:col-span-3 df-card p-4">
              <div className="text-xs font-semibold text-[var(--df-muted)]">Payment gap</div>
              <div className="text-xl font-bold text-[var(--df-warning-ink)] mt-1">
                {k ? formatPaiseToINR(k.totalPaymentGapPaise) : "—"}
              </div>
            </div>
          </section>

          {/* Daily Trend + Status Cards (12-col layout) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 df-card p-5">
              <h2 className="text-sm font-bold text-[var(--df-ink)] mb-4">
                Planned vs Delivered vs Sales (packs by date)
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.dailyTrend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--df-border)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6B7280" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="intended" name="Planned" fill="#2F5BEA" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="dispatched" name="Delivered" fill="#0EA5A4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="sold" name="Sales" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              {[
                { label: "Quantity check", map: data?.statusCounts.qty },
                { label: "Sales check", map: data?.statusCounts.sales },
                { label: "Payment check", map: data?.statusCounts.payment },
                { label: "Data quality", map: data?.statusCounts.dataQuality },
              ].map((group) => (
                <div key={group.label} className="df-card p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--df-muted)] mb-2">
                    {group.label}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {group.map &&
                      Object.entries(group.map)
                        .filter(([, count]) => count > 0)
                        .map(([status, count]) => (
                          <div key={status} className="inline-flex items-center gap-1">
                            <StatusBadge status={status} />
                            <span className="text-xs font-bold text-[var(--df-ink)]">{count}</span>
                          </div>
                        ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
