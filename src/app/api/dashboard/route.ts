import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildDonutSeries, STATUS_COLORS, CATEGORICAL_COLORS } from "@/lib/donut";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || undefined;
  const partyId = searchParams.get("partyId") || undefined;
  const skuId = searchParams.get("skuId") || undefined;
  const destinationId = searchParams.get("destinationId") || undefined;
  const dcId = searchParams.get("dcId") || undefined;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: Record<string, any> = {};
  if (date) where.deliveryDate = date;
  if (partyId) where.partyId = partyId;
  if (skuId) where.skuId = skuId;
  if (destinationId) where.destinationId = destinationId;
  if (dcId) {
    where.movements = {
      some: {
        movementType: "OUTWARD_DELIVERY",
        fromLocationId: dcId,
      },
    };
  }

  const orderLines = await prisma.orderLine.findMany({
    where,
    include: {
      reconResult: true,
      sku: true,
      party: true,
      destination: true,
      evidence: true,
      movements: true,
    },
    orderBy: [{ deliveryDate: "asc" }, { poNumber: "asc" }],
  });

  // Aggregate strictly from ReconResult / Sale / OUTWARD_DELIVERY (NEVER INTERNAL_TRANSFER)
  let totalSalesPacks = 0;
  let totalIntendedPacks = 0;
  let totalActualDeliveriesPacks = 0;
  let totalDispatchDevPacks = 0;
  let totalSalesDevPacks = 0;
  let totalReturnedPacks = 0;
  let totalReceivablePaise = 0;
  let totalInvoicedTotalPaise = 0;
  let totalAdjustedPaise = 0;
  let totalAllocatedPaymentPaise = 0;
  let totalPaymentGapPaise = 0;

  const qtyStatusCounts: Record<string, number> = { MATCHED: 0, EXPLAINED: 0, UNEXPLAINED: 0, PENDING: 0 };
  const salesStatusCounts: Record<string, number> = { MATCHED: 0, EXPLAINED: 0, UNEXPLAINED: 0, PENDING: 0 };
  const paymentStatusCounts: Record<string, number> = { PAID: 0, PARTIAL: 0, UNPAID: 0, OVERPAID: 0, PENDING: 0 };
  const dqStatusCounts: Record<string, number> = { CLEAN: 0, DUPLICATE: 0, AMBIGUOUS: 0, MISSING: 0 };
  const reasonMap = new Map<string, number>();
  const byDateMap = new Map<string, { date: string; intended: number; dispatched: number; sold: number }>();

  for (const ol of orderLines) {
    const r = ol.reconResult;
    if (!r) continue;
    totalSalesPacks += r.soldQtyPacks;
    totalIntendedPacks += r.intendedQtyPacks;
    totalActualDeliveriesPacks += r.dispatchedQtyPacks;
    totalDispatchDevPacks += r.dispatchDevPacks;
    totalSalesDevPacks += r.salesDevPacks;
    totalReturnedPacks += r.returnedQtyPacks;
    totalReceivablePaise += r.receivablePaise;
    totalInvoicedTotalPaise += r.invoicedTotalPaise;
    totalAdjustedPaise += r.adjustedPaise;
    totalAllocatedPaymentPaise += r.allocatedPaymentPaise;
    totalPaymentGapPaise += r.paymentGapPaise;

    qtyStatusCounts[r.qtyStatus] = (qtyStatusCounts[r.qtyStatus] || 0) + 1;
    salesStatusCounts[r.salesStatus] = (salesStatusCounts[r.salesStatus] || 0) + 1;
    paymentStatusCounts[r.paymentStatus] = (paymentStatusCounts[r.paymentStatus] || 0) + 1;
    dqStatusCounts[r.dataQualityStatus] = (dqStatusCounts[r.dataQualityStatus] || 0) + 1;

    for (const ev of ol.evidence) {
      if (ev.reasonCode && ev.qtyPacks) {
        reasonMap.set(ev.reasonCode, (reasonMap.get(ev.reasonCode) || 0) + Math.abs(ev.qtyPacks));
      }
    }

    const day = byDateMap.get(ol.deliveryDate) || {
      date: ol.deliveryDate,
      intended: 0,
      dispatched: 0,
      sold: 0,
    };
    day.intended += r.intendedQtyPacks;
    day.dispatched += r.dispatchedQtyPacks;
    day.sold += r.soldQtyPacks;
    byDateMap.set(ol.deliveryDate, day);
  }

  // Count internal transfers separately for transparency (never added to deliveries or sales!)
  const internalMoves = await prisma.movement.aggregate({
    where: { movementType: "INTERNAL_TRANSFER", ...(date ? { movementDate: date } : {}) },
    _sum: { dispatchedQtyPacks: true },
    _count: true,
  });

  const openExceptions = await prisma.exception.count({
    where: { status: { in: ["OPEN", "IN_REVIEW", "REOPENED"] } },
  });

  const fulfilmentPct =
    totalIntendedPacks > 0
      ? Math.round((totalActualDeliveriesPacks / totalIntendedPacks) * 1000) / 10
      : null;

  const reasonBreakdown = Array.from(reasonMap.entries())
    .map(([code, qtyPacks]) => ({ code, qtyPacks }))
    .sort((a, b) => b.qtyPacks - a.qtyPacks);

  // Server-side Donut Series 1: "Why packs fell short" (packs)
  const outOfStock = reasonMap.get("out_of_stock") || 0;
  const damaged = reasonMap.get("damaged") || 0;
  const lateChange = reasonMap.get("post_cutoff_change") || 0;
  const customerReturn = reasonMap.get("customer_return") || 0;
  const knownKeys = new Set(["out_of_stock", "damaged", "post_cutoff_change", "customer_return"]);
  let otherReason = 0;
  for (const [k, v] of reasonMap.entries()) {
    if (!knownKeys.has(k)) otherReason += v;
  }
  const needsReasonPacks = orderLines.reduce(
    (sum, ol) =>
      sum +
      (ol.reconResult
        ? ol.reconResult.dispatchUnexplainedPacks + ol.reconResult.salesUnexplainedPacks
        : 0),
    0
  );
  const reasonsDonut = buildDonutSeries([
    { key: "out_of_stock", label: "Out of stock", value: outOfStock, color: CATEGORICAL_COLORS[0] },
    { key: "damaged", label: "Damaged", value: damaged, color: CATEGORICAL_COLORS[2] },
    { key: "late_change", label: "Late change", value: lateChange, color: STATUS_COLORS.WAITING },
    { key: "customer_return", label: "Customer return", value: customerReturn, color: STATUS_COLORS.EXPLAINED },
    { key: "other_reason", label: "Other reason", value: otherReason, color: CATEGORICAL_COLORS[5] },
    { key: "needs_a_reason", label: "Needs a reason", value: needsReasonPacks, color: STATUS_COLORS.NEEDS_REASON },
  ]);

  // Server-side Donut Series 2: "Check results" (order line count)
  const checkResultsDonut = buildDonutSeries([
    { key: "MATCHED", label: "Matched", value: qtyStatusCounts.MATCHED || 0, color: STATUS_COLORS.MATCHED },
    { key: "EXPLAINED", label: "Reason found", value: qtyStatusCounts.EXPLAINED || 0, color: STATUS_COLORS.EXPLAINED },
    { key: "UNEXPLAINED", label: "Needs a reason", value: qtyStatusCounts.UNEXPLAINED || 0, color: STATUS_COLORS.NEEDS_REASON },
    { key: "PENDING", label: "Waiting for data", value: qtyStatusCounts.PENDING || 0, color: STATUS_COLORS.WAITING },
  ]);

  // Server-side Donut Series 3: "Money status" (rupees, derived from integer paise)
  const paymentsAgg = await prisma.payment.aggregate({ _sum: { amountPaise: true } });
  const totalPaymentsPaise = paymentsAgg._sum.amountPaise || 0;
  const allocatedAllAgg = await prisma.paymentAllocation.aggregate({ _sum: { allocatedPaise: true } });
  const unallocatedPaise = Math.max(0, totalPaymentsPaise - (allocatedAllAgg._sum.allocatedPaise || 0));

  let paidRupeesPaise = 0;
  let partialRupeesPaise = 0;
  let unpaidRupeesPaise = 0;
  for (const ol of orderLines) {
    const r = ol.reconResult;
    if (!r) continue;
    const due = Math.max(0, r.invoicedTotalPaise - r.adjustedPaise);
    if (r.paymentStatus === "PAID" || r.paymentStatus === "OVERPAID") paidRupeesPaise += r.allocatedPaymentPaise;
    else if (r.paymentStatus === "PARTIAL") {
      paidRupeesPaise += r.allocatedPaymentPaise;
      partialRupeesPaise += Math.max(0, due - r.allocatedPaymentPaise);
    } else if (r.paymentStatus === "UNPAID") {
      unpaidRupeesPaise += due;
    }
  }
  const moneyStatusDonut = buildDonutSeries([
    { key: "PAID", label: "Paid", value: Math.round(paidRupeesPaise / 100), color: STATUS_COLORS.PAID },
    { key: "PARTIAL", label: "Partly paid", value: Math.round(partialRupeesPaise / 100), color: STATUS_COLORS.PARTIAL },
    { key: "UNPAID", label: "Not paid", value: Math.round(unpaidRupeesPaise / 100), color: STATUS_COLORS.UNPAID },
    { key: "UNMATCHED", label: "Payment not matched yet", value: Math.round(unallocatedPaise / 100), color: STATUS_COLORS.UNMATCHED },
  ]);

  const [dates, parties, skus, destinations, dcs] = await Promise.all([
    prisma.orderLine.findMany({ distinct: ["deliveryDate"], select: { deliveryDate: true }, orderBy: { deliveryDate: "asc" } }),
    prisma.party.findMany({ select: { id: true, code: true, name: true, type: true }, orderBy: { name: "asc" } }),
    prisma.sku.findMany({ select: { id: true, code: true, name: true }, orderBy: { code: "asc" } }),
    prisma.location.findMany({ where: { isExternal: true }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
    prisma.location.findMany({ where: { type: "DC" }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return NextResponse.json({
    kpis: {
      totalSalesPacks,
      totalIntendedPacks,
      totalActualDeliveriesPacks,
      totalDispatchDevPacks,
      totalSalesDevPacks,
      totalDeviationPacks: totalDispatchDevPacks + totalSalesDevPacks,
      totalReturnedPacks,
      fulfilmentPct,
      totalReceivablePaise,
      totalInvoicedTotalPaise,
      totalAdjustedPaise,
      totalAllocatedPaymentPaise,
      totalPaymentGapPaise,
      orderLineCount: orderLines.length,
      openExceptions,
      excludedInternalTransferPacks: internalMoves._sum.dispatchedQtyPacks || 0,
      excludedInternalTransferCount: internalMoves._count || 0,
    },
    reasonBreakdown,
    charts: {
      reasonsDonut,
      checkResultsDonut,
      moneyStatusDonut,
    },
    statusCounts: {
      qty: qtyStatusCounts,
      sales: salesStatusCounts,
      payment: paymentStatusCounts,
      dataQuality: dqStatusCounts,
    },
    dailyTrend: Array.from(byDateMap.values()),
    filters: {
      dates: dates.map((d) => d.deliveryDate),
      parties,
      skus,
      destinations,
      dcs,
    },
  });
}
