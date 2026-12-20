"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Layers, ArrowRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TermHint } from "@/components/TermHint";
import { DonutChartCard } from "@/components/DonutChartCard";
import type { DonutSeries } from "@/lib/donut";
import { getFallbackMapLanes } from "@/lib/demo-fallback";
import { TERMS } from "@/lib/labels";
import {
  LeafletMap,
  LANE_COLORS,
  type MapLane,
  type MapLocation,
} from "@/components/LeafletMap";

export default function MapPage() {
  const [locations, setLocations] = useState<MapLocation[]>([]);
  const [lanes, setLanes] = useState<MapLane[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const [skus, setSkus] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [date, setDate] = useState("");
  const [skuId, setSkuId] = useState("");
  const [selectedLane, setSelectedLane] = useState<MapLane | null>(null);
  const [deliveredDonut, setDeliveredDonut] = useState<DonutSeries | null>(null);
  const [useSchematic, setUseSchematic] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    if (skuId) params.set("skuId", skuId);
    fetch(`/api/map/lanes?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const source = d && Array.isArray(d.lanes) ? d : getFallbackMapLanes();
        setLocations(source.locations || []);
        setLanes(source.lanes || []);
        setDeliveredDonut(source.deliveredByPlaceDonut || null);
        setDates(source.filters?.dates || []);
        setSkus(source.filters?.skus || []);
        setSelectedLane(null);
      })
      .catch(() => {
        const fb = getFallbackMapLanes();
        setLocations(fb.locations);
        setLanes(fb.lanes);
        setDeliveredDonut(fb.deliveredByPlaceDonut);
        setDates(fb.filters.dates);
        setSkus(fb.filters.skus);
        setSelectedLane(null);
      });
  }, [date, skuId]);

  return (
    <AppShell
      title="Map"
      subtitle="Delivery lanes across synthetic Hyderabad coordinates. Click any lane to inspect movements. No live vehicle GPS."
    >
      <div className="df-card p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">Delivery date</label>
            <select
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-[var(--df-border)] px-3 py-1.5 text-xs bg-[var(--df-surface)]"
            >
              <option value="">All dates</option>
              {dates.map((d) => (
                <option key={d} value={d}>{d}</option>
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
              className="rounded-lg border border-[var(--df-border)] px-3 py-1.5 text-xs bg-[var(--df-surface)]"
            >
              <option value="">All products</option>
              {skus.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-[11px] text-[var(--df-muted)]">
            {Object.entries(LANE_COLORS).map(([k, color]) => (
              <span key={k} className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: color }} />
                {k}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setUseSchematic((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] text-xs font-medium hover:bg-[var(--df-surface-subtle)] cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            {useSchematic ? "Leaflet OSM view" : "Schematic view"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <LeafletMap
            locations={locations}
            lanes={lanes}
            selectedLaneId={selectedLane?.id || null}
            onSelectLane={setSelectedLane}
            useSchematic={useSchematic}
            onTileFailure={() => setUseSchematic(true)}
          />
          <p className="text-[11px] text-[var(--df-muted)] mt-2">
            Synthetic lat/lng around Hyderabad. Automatically falls back to the schematic SVG map if map tiles cannot load.
          </p>
        </div>

        <div className="lg:col-span-4 space-y-4">
          {deliveredDonut && (
            <DonutChartCard
              title="Delivered by place"
              caption="Top 5 destinations (OUTWARD_DELIVERY only). Moves between our sites are excluded."
              total={deliveredDonut.total}
              unit="packs"
              slices={deliveredDonut.slices}
              size={140}
              activeKey={selectedLane?.to.code || null}
              onSelectSlice={(s) => {
                const match = lanes.find((l) => l.to.code === s.key && l.movementType === "OUTWARD_DELIVERY");
                if (match) setSelectedLane(match);
              }}
            />
          )}

          <div className="df-card p-4 flex flex-col max-h-[340px]">
          <h3 className="text-sm font-bold text-[var(--df-ink)] mb-2">
            {selectedLane ? "Lane movements" : "Pick a lane"}
          </h3>
          {!selectedLane ? (
            <div className="space-y-1.5 overflow-y-auto">
              {lanes.map((lane) => (
                <button
                  key={lane.id}
                  type="button"
                  onClick={() => setSelectedLane(lane)}
                  className="w-full text-left px-3 py-2 rounded-lg border border-[var(--df-border)] hover:border-[var(--df-primary)] hover:bg-[var(--df-primary-soft)]/40 cursor-pointer flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--df-ink)] truncate">
                      {lane.from.code} → {lane.to.code}
                    </div>
                    <div className="text-[11px] text-[var(--df-muted)]">
                      {lane.totalDispatchedPacks} packs · {lane.movements.length} move(s)
                    </div>
                  </div>
                  <StatusBadge status={lane.deviationStatus} />
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto flex-1">
              <div className="rounded-lg bg-[var(--df-surface-subtle)] border border-[var(--df-border)] p-3 text-xs">
                <div className="font-bold text-[var(--df-ink)]">
                  {selectedLane.from.name} → {selectedLane.to.name}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <StatusBadge status={selectedLane.deviationStatus} />
                  <span className="text-[var(--df-muted)]">{selectedLane.totalDispatchedPacks} packs sent</span>
                </div>
              </div>
              <div className="space-y-2">
                {selectedLane.movements.map((m) => (
                  <div key={m.id} className="rounded-lg border border-[var(--df-border)] p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[var(--df-ink)]">{m.externalRef}</span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--df-surface-subtle)] text-[var(--df-muted)]">
                        {m.movementType === "INTERNAL_TRANSFER" ? "Between our sites" : m.movementType}
                      </span>
                    </div>
                    <div className="text-[var(--df-muted)]">
                      {m.skuCode} · {m.dispatchedQtyPacks} / {m.plannedQtyPacks} packs · {m.movementDate}
                    </div>
                    {m.orderLineId && (
                      <Link
                        href={`/reconciliation/${m.orderLineId}`}
                        className="inline-flex items-center gap-1 text-[var(--df-primary)] font-semibold hover:underline"
                      >
                        Open check ({m.poNumber}) <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
