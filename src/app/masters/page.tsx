"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ExportCsvButton } from "@/components/ExportCsvButton";
import { TermHint } from "@/components/TermHint";
import { DonutChartCard } from "@/components/DonutChartCard";
import type { DonutSeries } from "@/lib/donut";
import { getFallbackMasters, getFallbackSales } from "@/lib/demo-fallback";
import { TERMS } from "@/lib/labels";
import { formatPaiseToINR } from "@/lib/format";

interface SaleRow {
  id: string;
  externalRef: string;
  saleDate: string;
  soldQtyPacks: number;
  party: { code: string; name: string; type: string };
  sku: { code: string; name: string };
  destination: { name: string };
}

interface MastersData {
  locations: Array<{ id: string; code: string; name: string; type: string; isExternal: boolean; lat: number; lng: number }>;
  parties: Array<{ id: string; code: string; name: string; type: string; channel: string }>;
  skus: Array<{ id: string; code: string; name: string; category: string; packSizeMl: number; unitPricePaise: number }>;
  partyAliases: Array<{ id: string; alias: string; party: { code: string; name: string } }>;
  skuAliases: Array<{ id: string; alias: string; sku: { code: string; name: string } }>;
  reasonCodes: Array<{ id: string; code: string; label: string; category: string; description: string }>;
}

export default function DataPage() {
  const [data, setData] = useState<MastersData | null>(null);
  const [salesDonut, setSalesDonut] = useState<DonutSeries | null>(null);
  const [salesRows, setSalesRows] = useState<SaleRow[]>([]);
  const [channelFilter, setChannelFilter] = useState("");
  const [tab, setTab] = useState<"locations" | "parties" | "skus" | "sales" | "aliases" | "reasons">("parties");

  useEffect(() => {
    fetch("/api/masters")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d && d.parties ? d : getFallbackMasters()))
      .catch(() => setData(getFallbackMasters()));
  }, []);

  useEffect(() => {
    if (tab !== "sales") return;
    const qs = channelFilter ? `?channel=${encodeURIComponent(channelFilter)}` : "";
    fetch(`/api/charts/sales${qs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const source = d && d.sales ? d : getFallbackSales(channelFilter || undefined);
        setSalesDonut(source.salesByChannelDonut || null);
        setSalesRows(source.sales || []);
      })
      .catch(() => {
        const fb = getFallbackSales(channelFilter || undefined);
        setSalesDonut(fb.salesByChannelDonut);
        setSalesRows(fb.sales);
      });
  }, [tab, channelFilter]);

  return (
    <AppShell
      title="Data"
      subtitle="Reference lists (read & export only). No distributors exist — AGENT is strictly a customer type."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "parties", label: "Customers" },
              { id: "skus", label: "Products" },
              { id: "sales", label: "Sales" },
              { id: "locations", label: "Sites & destinations" },
              { id: "aliases", label: "Match names" },
              { id: "reasons", label: "Reasons" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                tab === t.id
                  ? "bg-[var(--df-primary)] text-white"
                  : "bg-[var(--df-surface)] border border-[var(--df-border)] text-[var(--df-ink)] hover:bg-[var(--df-primary-soft)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "parties" && data && (
          <ExportCsvButton filename="dairyflow_customers.csv" headers={["code", "name", "type", "channel"]} rows={data.parties} />
        )}
        {tab === "skus" && data && (
          <ExportCsvButton filename="dairyflow_products.csv" headers={["code", "name", "category", "packSizeMl", "unitPricePaise"]} rows={data.skus} />
        )}
      </div>

      {tab === "sales" && salesDonut && (
        <div className="max-w-xl">
          <DonutChartCard
            title="Sales by channel"
            caption="Confirmed sales packs grouped by customer type (B2B, D2C, Agent, Retail). Click to filter."
            total={salesDonut.total}
            unit="packs"
            slices={salesDonut.slices}
            size={150}
            activeKey={channelFilter || null}
            onSelectSlice={(s) =>
              setChannelFilter((cur) => (cur === s.key ? "" : s.key))
            }
          />
        </div>
      )}

      <div className="df-card overflow-x-auto">
        {tab === "sales" && (
          <table className="w-full text-xs">
            <thead className="bg-[var(--df-surface-subtle)] border-b border-[var(--df-border)] text-[10px] uppercase text-[var(--df-muted)]">
              <tr>
                <th className="px-4 py-3 text-left">Ref</th>
                <th className="px-3 py-3 text-left">Date</th>
                <th className="px-3 py-3 text-left">Customer</th>
                <th className="px-3 py-3 text-left">Channel</th>
                <th className="px-3 py-3 text-left">Product</th>
                <th className="px-3 py-3 text-right">Packs sold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border)]">
              {salesRows.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold">{s.externalRef}</td>
                  <td className="px-3 py-2.5 text-[var(--df-muted)]">{s.saleDate}</td>
                  <td className="px-3 py-2.5 font-medium">{s.party.name}</td>
                  <td className="px-3 py-2.5">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--df-primary-soft)] text-[var(--df-primary)] text-[10px] font-bold">
                      {s.party.type}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono">{s.sku.code}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{s.soldQtyPacks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === "parties" && (
          <table className="w-full text-xs">
            <thead className="bg-[var(--df-surface-subtle)] border-b border-[var(--df-border)] text-[10px] uppercase text-[var(--df-muted)]">
              <tr>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-3 py-3 text-left">Name</th>
                <th className="px-3 py-3 text-left">Type</th>
                <th className="px-3 py-3 text-left">Channel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border)]">
              {data?.parties.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold">{p.code}</td>
                  <td className="px-3 py-2.5 font-medium">{p.name}</td>
                  <td className="px-3 py-2.5">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--df-primary-soft)] text-[var(--df-primary)] text-[10px] font-bold">
                      {p.type}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[var(--df-muted)]">{p.channel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "skus" && (
          <table className="w-full text-xs">
            <thead className="bg-[var(--df-surface-subtle)] border-b border-[var(--df-border)] text-[10px] uppercase text-[var(--df-muted)]">
              <tr>
                <th className="px-4 py-3 text-left"><TermHint term={TERMS.product} /> code</th>
                <th className="px-3 py-3 text-left">Name</th>
                <th className="px-3 py-3 text-left">Category</th>
                <th className="px-3 py-3 text-right">Pack size (ml/g)</th>
                <th className="px-3 py-3 text-right">Unit price (pre-tax)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border)]">
              {data?.skus.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold">{s.code}</td>
                  <td className="px-3 py-2.5 font-medium">{s.name}</td>
                  <td className="px-3 py-2.5 text-[var(--df-muted)]">{s.category}</td>
                  <td className="px-3 py-2.5 text-right">{s.packSizeMl}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{formatPaiseToINR(s.unitPricePaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "locations" && (
          <table className="w-full text-xs">
            <thead className="bg-[var(--df-surface-subtle)] border-b border-[var(--df-border)] text-[10px] uppercase text-[var(--df-muted)]">
              <tr>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-3 py-3 text-left">Name</th>
                <th className="px-3 py-3 text-left">Type</th>
                <th className="px-3 py-3 text-left">Scope</th>
                <th className="px-3 py-3 text-right">Lat / Lng (synthetic)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border)]">
              {data?.locations.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold">{l.code}</td>
                  <td className="px-3 py-2.5 font-medium">{l.name}</td>
                  <td className="px-3 py-2.5">{l.type}</td>
                  <td className="px-3 py-2.5">{l.isExternal ? "External" : "Our site"}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-[var(--df-muted)]">
                    {l.lat.toFixed(4)}, {l.lng.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "aliases" && (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div>
              <h4 className="font-bold text-[var(--df-ink)] mb-2">Customer name matches</h4>
              <div className="space-y-1.5">
                {data?.partyAliases.map((a) => (
                  <div key={a.id} className="flex justify-between rounded border border-[var(--df-border)] px-3 py-2">
                    <span className="font-mono font-semibold">{a.alias}</span>
                    <span className="text-[var(--df-muted)]">→ {a.party.code}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="font-bold text-[var(--df-ink)] mb-2">Product name matches</h4>
              <div className="space-y-1.5">
                {data?.skuAliases.map((a) => (
                  <div key={a.id} className="flex justify-between rounded border border-[var(--df-border)] px-3 py-2">
                    <span className="font-mono font-semibold">{a.alias}</span>
                    <span className="text-[var(--df-muted)]">→ {a.sku.code}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "reasons" && (
          <table className="w-full text-xs">
            <thead className="bg-[var(--df-surface-subtle)] border-b border-[var(--df-border)] text-[10px] uppercase text-[var(--df-muted)]">
              <tr>
                <th className="px-4 py-3 text-left">Code</th>
                <th className="px-3 py-3 text-left">Label</th>
                <th className="px-3 py-3 text-left">Stage</th>
                <th className="px-3 py-3 text-left">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border)]">
              {data?.reasonCodes.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[var(--df-primary)]">{r.code}</td>
                  <td className="px-3 py-2.5 font-medium">{r.label}</td>
                  <td className="px-3 py-2.5">{r.category}</td>
                  <td className="px-3 py-2.5 text-[var(--df-muted)]">{r.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppShell>
  );
}
