import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildDonutSeries, CATEGORICAL_COLORS } from "@/lib/donut";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || undefined;
  const skuId = searchParams.get("skuId") || undefined;

  const [locations, movements, dates, skus] = await Promise.all([
    prisma.location.findMany({ orderBy: { code: "asc" } }),
    prisma.movement.findMany({
      where: {
        ...(date ? { movementDate: date } : {}),
        ...(skuId ? { skuId } : {}),
      },
      include: {
        fromLocation: true,
        toLocation: true,
        sku: true,
        orderLine: { include: { reconResult: true, party: true } },
      },
      orderBy: { movementDate: "asc" },
    }),
    prisma.movement.findMany({
      distinct: ["movementDate"],
      select: { movementDate: true },
      orderBy: { movementDate: "asc" },
    }),
    prisma.sku.findMany({ select: { id: true, code: true, name: true }, orderBy: { code: "asc" } }),
  ]);

  // Group movements into directed lanes (fromLocationId -> toLocationId)
  const laneMap = new Map<
    string,
    {
      id: string;
      from: typeof locations[number];
      to: typeof locations[number];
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
  >();

  const severityRank: Record<string, number> = {
    UNEXPLAINED: 4,
    EXPLAINED: 3,
    PENDING: 2,
    MATCHED: 1,
    RETURN: 2,
    INTERNAL: 0,
  };

  for (const m of movements) {
    const key = `${m.fromLocationId}->${m.toLocationId}`;
    let laneStatus: "MATCHED" | "EXPLAINED" | "UNEXPLAINED" | "PENDING" | "INTERNAL" | "RETURN" =
      "MATCHED";
    if (m.movementType === "INTERNAL_TRANSFER") {
      laneStatus = "INTERNAL";
    } else if (m.movementType === "RETURN") {
      laneStatus = "RETURN";
    } else if (m.orderLine?.reconResult) {
      const r = m.orderLine.reconResult;
      if (r.qtyStatus === "UNEXPLAINED" || r.salesStatus === "UNEXPLAINED") laneStatus = "UNEXPLAINED";
      else if (r.qtyStatus === "EXPLAINED" || r.salesStatus === "EXPLAINED") laneStatus = "EXPLAINED";
      else if (r.qtyStatus === "PENDING") laneStatus = "PENDING";
      else laneStatus = "MATCHED";
    }

    const existing = laneMap.get(key);
    const mvItem = {
      id: m.id,
      externalRef: m.externalRef,
      movementDate: m.movementDate,
      movementType: m.movementType,
      skuCode: m.sku.code,
      skuName: m.sku.name,
      plannedQtyPacks: m.plannedQtyPacks,
      dispatchedQtyPacks: m.dispatchedQtyPacks,
      poNumber: m.orderLine?.poNumber || null,
      orderLineId: m.orderLineId,
      partyName: m.orderLine?.party.name || null,
      qtyStatus: m.orderLine?.reconResult?.qtyStatus || null,
      salesStatus: m.orderLine?.reconResult?.salesStatus || null,
    };

    if (!existing) {
      laneMap.set(key, {
        id: key,
        from: m.fromLocation,
        to: m.toLocation,
        movementType: m.movementType,
        totalPlannedPacks: m.plannedQtyPacks,
        totalDispatchedPacks: m.dispatchedQtyPacks,
        deviationStatus: laneStatus,
        movements: [mvItem],
      });
    } else {
      existing.totalPlannedPacks += m.plannedQtyPacks;
      existing.totalDispatchedPacks += m.dispatchedQtyPacks;
      if (severityRank[laneStatus] > severityRank[existing.deviationStatus]) {
        existing.deviationStatus = laneStatus;
      }
      existing.movements.push(mvItem);
    }
  }

  // Server-side Donut Series 4: "Delivered by place" (OUTWARD_DELIVERY ONLY, never INTERNAL_TRANSFER)
  const destTotals = new Map<string, { code: string; name: string; packs: number }>();
  for (const m of movements) {
    if (m.movementType !== "OUTWARD_DELIVERY") continue;
    const prev = destTotals.get(m.toLocation.code) || {
      code: m.toLocation.code,
      name: m.toLocation.name,
      packs: 0,
    };
    prev.packs += m.dispatchedQtyPacks;
    destTotals.set(m.toLocation.code, prev);
  }
  const deliveredByPlaceDonut = buildDonutSeries(
    Array.from(destTotals.values())
      .sort((a, b) => b.packs - a.packs)
      .map((d, idx) => ({
        key: d.code,
        label: d.name,
        value: d.packs,
        color: CATEGORICAL_COLORS[idx % CATEGORICAL_COLORS.length],
      })),
    { maxSlices: 6 }
  );

  return NextResponse.json({
    locations,
    lanes: Array.from(laneMap.values()),
    deliveredByPlaceDonut,
    filters: {
      dates: dates.map((d) => d.movementDate),
      skus,
    },
    disclaimer: "Synthetic lat/lng coordinates around Hyderabad. No live vehicle GPS.",
  });
}
