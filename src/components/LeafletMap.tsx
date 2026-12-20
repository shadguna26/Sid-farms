"use client";

import React, { useEffect, useRef, useState } from "react";
import type LType from "leaflet";

export interface MapLocation {
  id: string;
  code: string;
  name: string;
  type: string;
  isExternal: boolean;
  lat: number;
  lng: number;
}

export interface MapLane {
  id: string;
  from: MapLocation;
  to: MapLocation;
  movementType: string;
  totalPlannedPacks: number;
  totalDispatchedPacks: number;
  deviationStatus: "MATCHED" | "EXPLAINED" | "UNEXPLAINED" | "PENDING" | "INTERNAL" | "RETURN";
  movements: Array<{
    id: string;
    externalRef: string;
    movementDate: string;
    movementType: string;
    skuCode: string;
    skuName: string;
    plannedQtyPacks: number;
    dispatchedQtyPacks: number;
    poNumber: string | null;
    orderLineId: string | null;
    partyName: string | null;
    qtyStatus: string | null;
    salesStatus: string | null;
  }>;
}

export const LANE_COLORS: Record<string, string> = {
  MATCHED: "#15803d",
  EXPLAINED: "#0284c7",
  UNEXPLAINED: "#dc2626",
  PENDING: "#64748b",
  INTERNAL: "#94a3b8",
  RETURN: "#a21caf",
};

export function LeafletMap({
  locations,
  lanes,
  selectedLaneId,
  onSelectLane,
  useSchematic,
  onTileFailure,
}: {
  locations: MapLocation[];
  lanes: MapLane[];
  selectedLaneId: string | null;
  onSelectLane: (lane: MapLane) => void;
  useSchematic: boolean;
  onTileFailure: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);
  const [leafletReady, setLeafletReady] = useState(false);

  // Initialize Leaflet only when not in schematic mode
  useEffect(() => {
    if (useSchematic || !containerRef.current) return;
    let cancelled = false;
    let tileErrors = 0;

    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current, {
        center: [17.39, 78.42],
        zoom: 11,
        scrollWheelZoom: true,
      });

      const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors | Synthetic coordinates",
        maxZoom: 18,
      });

      tiles.on("tileerror", () => {
        tileErrors++;
        if (tileErrors >= 3) {
          onTileFailure();
        }
      });

      tiles.addTo(map);
      layerGroupRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setLeafletReady(true);
    });

    return () => {
      cancelled = true;
      setLeafletReady(false);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useSchematic]);

  // Draw markers & lanes on Leaflet
  useEffect(() => {
    if (useSchematic || !leafletReady || !mapRef.current || !layerGroupRef.current) return;

    import("leaflet").then((L) => {
      const group = layerGroupRef.current;
      if (!group) return;
      group.clearLayers();

      for (const lane of lanes) {
        const color = LANE_COLORS[lane.deviationStatus] || "#64748b";
        const isSelected = lane.id === selectedLaneId;
        const line = L.polyline(
          [
            [lane.from.lat, lane.from.lng],
            [lane.to.lat, lane.to.lng],
          ],
          {
            color,
            weight: isSelected ? 6 : lane.deviationStatus === "INTERNAL" ? 2.5 : 3.5,
            opacity: isSelected ? 1 : 0.78,
            dashArray: lane.deviationStatus === "INTERNAL" ? "6 6" : lane.deviationStatus === "RETURN" ? "4 4" : undefined,
          }
        );
        line.on("click", () => onSelectLane(lane));
        line.bindTooltip(
          `<strong>${lane.from.code} → ${lane.to.code}</strong><br/>Status: ${lane.deviationStatus}<br/>Dispatched: ${lane.totalDispatchedPacks} packs (${lane.movements.length} moves)`
        );
        line.addTo(group);
      }

      for (const loc of locations) {
        const color =
          loc.type === "PLANT"
            ? "#0d3b26"
            : loc.type === "DC"
            ? "#0284c7"
            : loc.isExternal
            ? "#ea580c"
            : "#475569";
        const radius = loc.type === "PLANT" ? 9 : loc.type === "DC" ? 7 : 5;
        const marker = L.circleMarker([loc.lat, loc.lng], {
          radius,
          color: "#ffffff",
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95,
        });
        marker.bindTooltip(`<strong>${loc.name}</strong><br/>${loc.code} (${loc.type})`);
        marker.addTo(group);
      }
    });
  }, [locations, lanes, selectedLaneId, leafletReady, useSchematic, onSelectLane]);

  if (useSchematic) {
    // Schematic SVG fallback (projects synthetic lat/lng to 800x460 canvas)
    const lats = locations.map((l) => l.lat);
    const lngs = locations.map((l) => l.lng);
    const minLat = Math.min(...lats, 17.05);
    const maxLat = Math.max(...lats, 17.52);
    const minLng = Math.min(...lngs, 78.18);
    const maxLng = Math.max(...lngs, 78.60);

    const project = (lat: number, lng: number) => {
      const x = 60 + ((lng - minLng) / (maxLng - minLng || 1)) * 680;
      const y = 410 - ((lat - minLat) / (maxLat - minLat || 1)) * 360;
      return { x, y };
    };

    return (
      <div className="relative w-full h-[460px] bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
        <div className="absolute top-3 left-3 z-10 bg-white/90 border border-slate-200 rounded-md px-2.5 py-1 text-[11px] font-semibold text-slate-700">
          Schematic SVG Fallback (no external map tiles required)
        </div>
        <svg viewBox="0 0 800 460" className="w-full h-full">
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e8f0" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width="800" height="460" fill="url(#grid)" />

          {lanes.map((lane) => {
            const p1 = project(lane.from.lat, lane.from.lng);
            const p2 = project(lane.to.lat, lane.to.lng);
            const color = LANE_COLORS[lane.deviationStatus] || "#64748b";
            const isSelected = lane.id === selectedLaneId;
            return (
              <line
                key={lane.id}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={color}
                strokeWidth={isSelected ? 5 : 2.8}
                strokeDasharray={lane.deviationStatus === "INTERNAL" ? "6 5" : undefined}
                opacity={isSelected ? 1 : 0.8}
                className="cursor-pointer transition-opacity hover:opacity-100"
                onClick={() => onSelectLane(lane)}
              >
                <title>
                  {lane.from.code} → {lane.to.code} ({lane.deviationStatus}, {lane.totalDispatchedPacks} packs)
                </title>
              </line>
            );
          })}

          {locations.map((loc) => {
            const p = project(loc.lat, loc.lng);
            const fill =
              loc.type === "PLANT"
                ? "#0d3b26"
                : loc.type === "DC"
                ? "#0284c7"
                : loc.isExternal
                ? "#ea580c"
                : "#475569";
            const r = loc.type === "PLANT" ? 8 : loc.type === "DC" ? 6.5 : 4.5;
            return (
              <g key={loc.id}>
                <circle cx={p.x} cy={p.y} r={r} fill={fill} stroke="#ffffff" strokeWidth="2" />
                {(loc.type === "PLANT" || loc.type === "DC") && (
                  <text x={p.x + 10} y={p.y + 4} fontSize="10" fontWeight="700" fill="#1e293b">
                    {loc.code}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-[460px] rounded-xl border border-slate-200 overflow-hidden bg-slate-100"
    />
  );
}
