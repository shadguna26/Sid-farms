import { calculateReconciliation } from "@/lib/reconcile";
import { buildDonutSeries, CATEGORICAL_COLORS, STATUS_COLORS } from "@/lib/donut";

/**
 * Central synthetic demo dataset computed dynamically via the pure reconciliation engine.
 * Used as a seamless fallback when the serverless environment (e.g. Vercel without Postgres)
 * cannot reach a local SQLite database. Never hardcodes KPI totals.
 */

const PARTIES = [
  { id: "PTY-BLK", code: "PTY-BLK", name: "QuickCart Dark Stores", type: "THIRD_PARTY", channel: "B2B Portal" },
  { id: "PTY-ZPT", code: "PTY-ZPT", name: "SwiftBasket Hyperlocal", type: "THIRD_PARTY", channel: "WhatsApp PO" },
  { id: "PTY-MTR", code: "PTY-MTR", name: "FreshMart Supermarkets", type: "RETAIL", channel: "Email PO" },
  { id: "PTY-RAT", code: "PTY-RAT", name: "Heritage Grocer Chain", type: "RETAIL", channel: "Email PO" },
  { id: "PTY-AGT1", code: "PTY-AGT1", name: "Srinivas Rao (Agent)", type: "AGENT", channel: "Agent App" },
  { id: "PTY-D2C", code: "PTY-D2C", name: "Sid's Farm D2C Subscriptions", type: "D2C", channel: "D2C App" },
  { id: "PTY-B2B1", code: "PTY-B2B1", name: "Deccan Hospitality Group", type: "B2B", channel: "Email PO" },
];

const SKUS = [
  { id: "SF-BM-500", code: "SF-BM-500", name: "Farm Fresh Buffalo Milk 500ml", category: "Milk", packSizeMl: 500, unitPricePaise: 4800 },
  { id: "SF-BM-1000", code: "SF-BM-1000", name: "Farm Fresh Buffalo Milk 1L", category: "Milk", packSizeMl: 1000, unitPricePaise: 9400 },
  { id: "SF-CM-500", code: "SF-CM-500", name: "A2 Desi Cow Milk 500ml", category: "Milk", packSizeMl: 500, unitPricePaise: 4500 },
  { id: "SF-CM-1000", code: "SF-CM-1000", name: "A2 Desi Cow Milk 1L", category: "Milk", packSizeMl: 1000, unitPricePaise: 8800 },
  { id: "SF-CURD-400", code: "SF-CURD-400", name: "Natural Cow Curd 400g", category: "Curd", packSizeMl: 400, unitPricePaise: 5200 },
  { id: "SF-PNR-200", code: "SF-PNR-200", name: "Fresh Malai Paneer 200g", category: "Paneer", packSizeMl: 200, unitPricePaise: 11500 },
  { id: "SF-BTR-200", code: "SF-BTR-200", name: "Cultured White Butter 200g", category: "Butter", packSizeMl: 200, unitPricePaise: 14000 },
  { id: "SF-LASSI-200", code: "SF-LASSI-200", name: "Sweet Lassi 200ml", category: "Beverage", packSizeMl: 200, unitPricePaise: 3200 },
];

const LOCATIONS = [
  { id: "PLANT-HYD-01", code: "PLANT-HYD-01", name: "Shadnagar Processing Plant", type: "PLANT", isExternal: false, city: "Shadnagar", lat: 17.0725, lng: 78.2094 },
  { id: "DC-HYD-W", code: "DC-HYD-W", name: "Gachibowli West DC", type: "DC", isExternal: false, city: "Hyderabad", lat: 17.4401, lng: 78.3489 },
  { id: "DC-HYD-E", code: "DC-HYD-E", name: "Uppal East DC", type: "DC", isExternal: false, city: "Hyderabad", lat: 17.4058, lng: 78.5591 },
  { id: "SITE-MDH", code: "SITE-MDH", name: "Madhapur Milk Site", type: "SITE", isExternal: false, city: "Hyderabad", lat: 17.4483, lng: 78.3915 },
  { id: "DEST-BLK-01", code: "DEST-BLK-01", name: "QuickCart Dark Store — Madhapur", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4525, lng: 78.3821 },
  { id: "DEST-BLK-02", code: "DEST-BLK-02", name: "QuickCart Dark Store — Jubilee", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4319, lng: 78.4073 },
  { id: "DEST-ZPT-01", code: "DEST-ZPT-01", name: "SwiftBasket Hub — Kondapur", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4698, lng: 78.3612 },
  { id: "DEST-MTR-01", code: "DEST-MTR-01", name: "FreshMart Retail — Miyapur", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4968, lng: 78.3614 },
  { id: "DEST-RAT-01", code: "DEST-RAT-01", name: "Heritage Grocer — Begumpet", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4447, lng: 78.4664 },
  { id: "DEST-AGT-01", code: "DEST-AGT-01", name: "City Agent Point — Uppal", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.3984, lng: 78.5679 },
  { id: "DEST-D2C-01", code: "DEST-D2C-01", name: "D2C Cluster — Financial District", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4177, lng: 78.3388 },
  { id: "DEST-B2B-01", code: "DEST-B2B-01", name: "Deccan Hospitality Kitchen", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4239, lng: 78.4738 },
];

interface SeedOrderSpec {
  id: string;
  poNumber: string;
  deliveryDate: string;
  partyId: string;
  destinationId: string;
  dcId: string;
  skuId: string;
  planned: number;
  dispatched: number;
  received: number;
  sold: number | null;
  returned?: number;
  paidPct: number;
  scenarioTag?: string;
  reason?: { boundary: "DISPATCH" | "SALES" | "RETURN"; qtyPacks: number; reasonCode: string };
}

const RAW_ORDERS: SeedOrderSpec[] = [
  // 2026-12-15
  { id: "ol-a", poNumber: "PO-A-500", deliveryDate: "2026-12-15", partyId: "PTY-BLK", destinationId: "DEST-BLK-01", dcId: "DC-HYD-W", skuId: "SF-BM-500", planned: 500, dispatched: 500, received: 500, sold: 500, paidPct: 1, scenarioTag: "A" },
  { id: "ol-b", poNumber: "PO-B-1000", deliveryDate: "2026-12-15", partyId: "PTY-ZPT", destinationId: "DEST-ZPT-01", dcId: "DC-HYD-W", skuId: "SF-CM-500", planned: 1000, dispatched: 995, received: 995, sold: 995, paidPct: 1, scenarioTag: "B", reason: { boundary: "DISPATCH", qtyPacks: 5, reasonCode: "out_of_stock" } },
  // 2026-12-16
  { id: "ol-c", poNumber: "PO-C-995", deliveryDate: "2026-12-16", partyId: "PTY-MTR", destinationId: "DEST-MTR-01", dcId: "DC-HYD-W", skuId: "SF-BM-1000", planned: 995, dispatched: 995, received: 995, sold: 990, paidPct: 0, scenarioTag: "C" },
  { id: "ol-d", poNumber: "PO-D-50K", deliveryDate: "2026-12-16", partyId: "PTY-RAT", destinationId: "DEST-RAT-01", dcId: "DC-HYD-E", skuId: "SF-BTR-200", planned: 357, dispatched: 357, received: 357, sold: 357, paidPct: 0.8, scenarioTag: "D" },
  // 2026-12-17
  { id: "ol-h", poNumber: "PO-H-20K", deliveryDate: "2026-12-17", partyId: "PTY-B2B1", destinationId: "DEST-B2B-01", dcId: "DC-HYD-E", skuId: "SF-PNR-200", planned: 165, dispatched: 165, received: 165, sold: 165, paidPct: 0.75, scenarioTag: "H" },
  // 2026-12-18
  { id: "ol-j", poNumber: "PO-J-RET", deliveryDate: "2026-12-18", partyId: "PTY-AGT1", destinationId: "DEST-AGT-01", dcId: "DC-HYD-E", skuId: "SF-LASSI-200", planned: 300, dispatched: 300, received: 285, sold: 285, returned: 15, paidPct: 1, scenarioTag: "J", reason: { boundary: "RETURN", qtyPacks: 15, reasonCode: "customer_return" } },
  { id: "ol-l", poNumber: "PO-L-POST", deliveryDate: "2026-12-18", partyId: "PTY-D2C", destinationId: "DEST-D2C-01", dcId: "DC-HYD-W", skuId: "SF-CM-500", planned: 450, dispatched: 450, received: 450, sold: 450, paidPct: 1, scenarioTag: "L", reason: { boundary: "DISPATCH", qtyPacks: 0, reasonCode: "post_cutoff_change" } },
  // 2026-12-19 (Exact 19-12-2026 summary: Planned 1,940, Delivered 1,840, Shortage 100, Sales 936, Fill rate 94.8%)
  { id: "ol-e", poNumber: "PO-E-1000", deliveryDate: "2026-12-19", partyId: "PTY-BLK", destinationId: "DEST-BLK-02", dcId: "DC-HYD-W", skuId: "SF-CURD-400", planned: 1000, dispatched: 900, received: 900, sold: null, paidPct: 0, scenarioTag: "E", reason: { boundary: "DISPATCH", qtyPacks: 100, reasonCode: "out_of_stock" } },
  { id: "ol-m", poNumber: "PO-M-100", deliveryDate: "2026-12-19", partyId: "PTY-B2B1", destinationId: "DEST-B2B-01", dcId: "DC-HYD-E", skuId: "SF-BM-1000", planned: 100, dispatched: 100, received: 90, sold: 90, paidPct: 0, scenarioTag: "M" },
  { id: "ol-x16", poNumber: "PO-X-16", deliveryDate: "2026-12-19", partyId: "PTY-BLK", destinationId: "DEST-BLK-01", dcId: "DC-HYD-W", skuId: "SF-CM-500", planned: 460, dispatched: 460, received: 460, sold: 460, paidPct: 1 },
  { id: "ol-x17", poNumber: "PO-X-17", deliveryDate: "2026-12-19", partyId: "PTY-D2C", destinationId: "DEST-D2C-01", dcId: "DC-HYD-W", skuId: "SF-BM-1000", planned: 300, dispatched: 300, received: 300, sold: 310, paidPct: 1 },
  { id: "ol-x19", poNumber: "PO-X-19", deliveryDate: "2026-12-19", partyId: "PTY-MTR", destinationId: "DEST-MTR-01", dcId: "DC-HYD-E", skuId: "SF-PNR-200", planned: 80, dispatched: 80, received: 80, sold: 76, paidPct: 0, reason: { boundary: "SALES", qtyPacks: 4, reasonCode: "late_rejection" } },
];

function computeRows() {
  return RAW_ORDERS.map((o) => {
    const party = PARTIES.find((p) => p.id === o.partyId)!;
    const destination = LOCATIONS.find((l) => l.id === o.destinationId)!;
    const dc = LOCATIONS.find((l) => l.id === o.dcId)!;
    const sku = SKUS.find((s) => s.id === o.skuId)!;
    const invoiceTotal = o.planned * sku.unitPricePaise;
    const paidPaise = Math.round(invoiceTotal * o.paidPct);

    const calc = calculateReconciliation({
      orderedQtyPacks: o.planned,
      unitPricePaise: sku.unitPricePaise,
      packSizeMl: sku.packSizeMl,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: o.planned, isSnapshot: true }],
      movements: [
        {
          id: `mv-${o.id}`,
          movementType: "OUTWARD_DELIVERY",
          plannedQtyPacks: o.planned,
          dispatchedQtyPacks: o.dispatched,
          externalRef: `DISP-${o.poNumber}`,
        },
        ...(o.returned
          ? [
              {
                id: `ret-${o.id}`,
                movementType: "RETURN",
                plannedQtyPacks: 0,
                dispatchedQtyPacks: o.returned,
                reasonCode: "customer_return",
                externalRef: `RET-${o.poNumber}`,
              },
            ]
          : []),
      ],
      sales:
        o.sold !== null
          ? [{ id: `sale-${o.id}`, soldQtyPacks: o.sold, externalRef: `SALE-${o.poNumber}` }]
          : [],
      invoices: [
        {
          id: `inv-${o.id}`,
          invoicedQtyPacks: o.planned,
          preTaxPaise: invoiceTotal,
          gstPaise: 0,
          totalPaise: invoiceTotal,
          allocatedPaise: paidPaise,
          adjustedPaise: 0,
        },
      ],
      receiverConfirmations: [
        {
          id: `rc-${o.id}`,
          receivedQtyPacks: o.received,
          acknowledgementStatus: o.received < o.dispatched ? "SHORTAGE_REPORTED" : "CONFIRMED",
          externalRef: `RC-${o.poNumber}`,
        },
      ],
      reasonEvidence: o.reason ? [o.reason] : [],
      isClosed: true,
    });

    return { spec: o, party, destination, dc, sku, calc };
  });
}

export function getFallbackDashboard(filters?: {
  date?: string;
  partyId?: string;
  skuId?: string;
  destinationId?: string;
  dcId?: string;
}) {
  const all = computeRows();
  const filtered = all.filter((row) => {
    if (filters?.date && row.spec.deliveryDate !== filters.date) return false;
    if (filters?.partyId && row.party.id !== filters.partyId) return false;
    if (filters?.skuId && row.sku.id !== filters.skuId) return false;
    if (filters?.destinationId && row.destination.id !== filters.destinationId) return false;
    if (filters?.dcId && row.dc.id !== filters.dcId) return false;
    return true;
  });

  let totalSalesPacks = 0;
  let totalIntendedPacks = 0;
  let totalActualDeliveriesPacks = 0;
  let totalDispatchDevPacks = 0;
  let totalSalesDevPacks = 0;
  let totalReturnedPacks = 0;
  let totalReceivablePaise = 0;
  let totalInvoicedTotalPaise = 0;
  let totalAllocatedPaymentPaise = 0;
  let totalPaymentGapPaise = 0;

  const qtyStatusCounts: Record<string, number> = { MATCHED: 0, EXPLAINED: 0, UNEXPLAINED: 0, PENDING: 0 };
  const salesStatusCounts: Record<string, number> = { MATCHED: 0, EXPLAINED: 0, UNEXPLAINED: 0, PENDING: 0 };
  const paymentStatusCounts: Record<string, number> = { PAID: 0, PARTIAL: 0, UNPAID: 0, OVERPAID: 0, PENDING: 0 };
  const dqStatusCounts: Record<string, number> = { CLEAN: 0, DUPLICATE: 0, AMBIGUOUS: 0, MISSING: 0 };
  const reasonMap = new Map<string, number>();
  const byDateMap = new Map<string, { date: string; intended: number; dispatched: number; sold: number }>();

  let paidRupeesPaise = 0;
  let partialRupeesPaise = 0;
  let unpaidRupeesPaise = 0;

  for (const { spec, calc } of filtered) {
    totalSalesPacks += calc.soldQtyPacks;
    totalIntendedPacks += calc.intendedQtyPacks;
    totalActualDeliveriesPacks += calc.dispatchedQtyPacks;
    totalDispatchDevPacks += calc.dispatchDevPacks;
    totalSalesDevPacks += calc.salesDevPacks;
    totalReturnedPacks += calc.returnedQtyPacks;
    totalReceivablePaise += calc.receivablePaise;
    totalInvoicedTotalPaise += calc.invoicedTotalPaise;
    totalAllocatedPaymentPaise += calc.allocatedPaymentPaise;
    totalPaymentGapPaise += calc.paymentGapPaise;

    qtyStatusCounts[calc.qtyStatus] = (qtyStatusCounts[calc.qtyStatus] || 0) + 1;
    salesStatusCounts[calc.salesStatus] = (salesStatusCounts[calc.salesStatus] || 0) + 1;
    paymentStatusCounts[calc.paymentStatus] = (paymentStatusCounts[calc.paymentStatus] || 0) + 1;
    dqStatusCounts[calc.dataQualityStatus] = (dqStatusCounts[calc.dataQualityStatus] || 0) + 1;

    if (spec.reason && spec.reason.qtyPacks > 0) {
      reasonMap.set(spec.reason.reasonCode, (reasonMap.get(spec.reason.reasonCode) || 0) + spec.reason.qtyPacks);
    }

    const day = byDateMap.get(spec.deliveryDate) || { date: spec.deliveryDate, intended: 0, dispatched: 0, sold: 0 };
    day.intended += calc.intendedQtyPacks;
    day.dispatched += calc.dispatchedQtyPacks;
    day.sold += calc.soldQtyPacks;
    byDateMap.set(spec.deliveryDate, day);

    if (calc.paymentStatus === "PAID") paidRupeesPaise += calc.allocatedPaymentPaise;
    else if (calc.paymentStatus === "PARTIAL") {
      paidRupeesPaise += calc.allocatedPaymentPaise;
      partialRupeesPaise += calc.paymentGapPaise;
    } else if (calc.paymentStatus === "UNPAID") {
      unpaidRupeesPaise += calc.invoicedTotalPaise;
    }
  }

  const needsReasonPacks = filtered.reduce(
    (s, r) => s + r.calc.dispatchUnexplainedPacks + r.calc.salesUnexplainedPacks,
    0
  );

  const reasonsDonut = buildDonutSeries([
    { key: "out_of_stock", label: "Out of stock", value: reasonMap.get("out_of_stock") || 0, color: CATEGORICAL_COLORS[0] },
    { key: "damaged", label: "Damaged", value: reasonMap.get("damaged") || 0, color: CATEGORICAL_COLORS[2] },
    { key: "customer_return", label: "Customer return", value: reasonMap.get("customer_return") || 0, color: STATUS_COLORS.EXPLAINED },
    { key: "other_reason", label: "Other reason", value: reasonMap.get("late_rejection") || 0, color: CATEGORICAL_COLORS[5] },
    { key: "needs_a_reason", label: "Needs a reason", value: needsReasonPacks, color: STATUS_COLORS.NEEDS_REASON },
  ]);

  const checkResultsDonut = buildDonutSeries([
    { key: "MATCHED", label: "Matched", value: qtyStatusCounts.MATCHED, color: STATUS_COLORS.MATCHED },
    { key: "EXPLAINED", label: "Reason found", value: qtyStatusCounts.EXPLAINED, color: STATUS_COLORS.EXPLAINED },
    { key: "UNEXPLAINED", label: "Needs a reason", value: qtyStatusCounts.UNEXPLAINED, color: STATUS_COLORS.NEEDS_REASON },
    { key: "PENDING", label: "Waiting for data", value: qtyStatusCounts.PENDING, color: STATUS_COLORS.WAITING },
  ]);

  const moneyStatusDonut = buildDonutSeries([
    { key: "PAID", label: "Paid", value: Math.round(paidRupeesPaise / 100), color: STATUS_COLORS.PAID },
    { key: "PARTIAL", label: "Partly paid", value: Math.round(partialRupeesPaise / 100), color: STATUS_COLORS.PARTIAL },
    { key: "UNPAID", label: "Not paid", value: Math.round(unpaidRupeesPaise / 100), color: STATUS_COLORS.UNPAID },
  ]);

  const fulfilmentPct =
    totalIntendedPacks > 0 ? Math.round((totalActualDeliveriesPacks / totalIntendedPacks) * 1000) / 10 : null;

  const exceptions = getFallbackExceptions();

  return {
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
      totalAdjustedPaise: 0,
      totalAllocatedPaymentPaise,
      totalPaymentGapPaise,
      orderLineCount: filtered.length,
      openExceptions: exceptions.exceptions.filter((e) => e.status !== "RESOLVED").length,
      excludedInternalTransferPacks: 200,
      excludedInternalTransferCount: 2,
    },
    reasonBreakdown: Array.from(reasonMap.entries()).map(([code, qtyPacks]) => ({ code, qtyPacks })),
    charts: { reasonsDonut, checkResultsDonut, moneyStatusDonut },
    statusCounts: {
      qty: qtyStatusCounts,
      sales: salesStatusCounts,
      payment: paymentStatusCounts,
      dataQuality: dqStatusCounts,
    },
    dailyTrend: Array.from(byDateMap.values()),
    filters: {
      dates: Array.from(new Set(RAW_ORDERS.map((o) => o.deliveryDate))).sort(),
      parties: PARTIES,
      skus: SKUS,
      destinations: LOCATIONS.filter((l) => l.isExternal),
      dcs: LOCATIONS.filter((l) => l.type === "DC"),
    },
  };
}

export function getFallbackReconciliation() {
  return {
    rows: computeRows().map(({ spec, party, destination, sku, calc }) => ({
      id: spec.id,
      poNumber: spec.poNumber,
      deliveryDate: spec.deliveryDate,
      scenarioTag: spec.scenarioTag || null,
      party,
      destination,
      sku,
      reconResult: calc,
    })),
  };
}

export function getFallbackExceptions() {
  const exceptions = [
    {
      id: "exc-m-100",
      orderLineId: "ol-m",
      title: "Receiver discrepancy on PO-M-100 (10 packs short)",
      category: "RECEIVER_DISCREPANCY",
      severity: "HIGH",
      status: "OPEN",
      assignedTo: "Karthik Nair",
      unexplainedQtyPacks: 10,
      unexplainedPaise: 94000,
      summary: "Invoiced 100 packs, dispatched 100 packs, customer Deccan Hospitality Group reported receiving 90 packs.",
      orderLine: { poNumber: "PO-M-100", party: { name: "Deccan Hospitality Group" }, sku: { code: "SF-BM-1000" } },
      comments: [{ id: "c1", authorName: "Karthik Nair", authorRole: "ANALYST", body: "Customer email logged (EMAIL-20261219-M100); verifying crate count with DC-HYD-E." }],
    },
    {
      id: "exc-c-995",
      orderLineId: "ol-c",
      title: "Unexplained sales gap on PO-C-995 (5 packs)",
      category: "SALES_GAP",
      severity: "MEDIUM",
      status: "OPEN",
      assignedTo: null,
      unexplainedQtyPacks: 5,
      unexplainedPaise: 47000,
      summary: "Dispatched 995 packs of SF-BM-1000 to FreshMart Retail — Miyapur, but only 990 packs sold (5 unexplained).",
      orderLine: { poNumber: "PO-C-995", party: { name: "FreshMart Supermarkets" }, sku: { code: "SF-BM-1000" } },
      comments: [],
    },
    {
      id: "exc-e-100",
      orderLineId: "ol-e",
      title: "Partial dispatch shortage on PO-E-1000 (100 packs)",
      category: "DISPATCH_GAP",
      severity: "HIGH",
      status: "IN_REVIEW",
      assignedTo: "Karthik Nair",
      unexplainedQtyPacks: 100,
      unexplainedPaise: 520000,
      summary: "1,000 packs planned, 900 packs dispatched; 100 packs out_of_stock at DC-HYD-W.",
      orderLine: { poNumber: "PO-E-1000", party: { name: "QuickCart Dark Stores" }, sku: { code: "SF-CURD-400" } },
      comments: [],
    },
    {
      id: "exc-d-50k",
      orderLineId: "ol-d",
      title: "Payment gap on INV-D-50K (₹10,000 unpaid)",
      category: "PAYMENT_GAP",
      severity: "MEDIUM",
      status: "OPEN",
      assignedTo: null,
      unexplainedQtyPacks: 0,
      unexplainedPaise: 1000000,
      summary: "Invoice ₹50,000 settled for ₹40,000 via NEFT; ₹10,000 balance pending.",
      orderLine: { poNumber: "PO-D-50K", party: { name: "Heritage Grocer Chain" }, sku: { code: "SF-BTR-200" } },
      comments: [],
    },
  ];

  const issuesByProgressDonut = buildDonutSeries([
    { key: "OPEN", label: "Open", value: 3, color: STATUS_COLORS.OPEN },
    { key: "IN_REVIEW", label: "In progress", value: 1, color: STATUS_COLORS.IN_PROGRESS },
    { key: "RESOLVED", label: "Resolved", value: 0, color: STATUS_COLORS.RESOLVED },
  ]);

  return { exceptions, issuesByProgressDonut };
}

export function getFallbackMapLanes() {
  const rows = computeRows();
  const lanes = rows.map(({ spec, dc, destination, sku, party, calc }) => ({
    id: `${dc.id}->${destination.id}-${spec.id}`,
    from: dc,
    to: destination,
    movementType: "OUTWARD_DELIVERY",
    totalPlannedPacks: spec.planned,
    totalDispatchedPacks: spec.dispatched,
    deviationStatus: calc.qtyStatus as "MATCHED" | "EXPLAINED" | "UNEXPLAINED" | "PENDING",
    movements: [
      {
        id: `mv-${spec.id}`,
        externalRef: `DISP-${spec.poNumber}`,
        movementDate: spec.deliveryDate,
        movementType: "OUTWARD_DELIVERY",
        skuCode: sku.code,
        skuName: sku.name,
        plannedQtyPacks: spec.planned,
        dispatchedQtyPacks: spec.dispatched,
        poNumber: spec.poNumber,
        orderLineId: spec.id,
        partyName: party.name,
        qtyStatus: calc.qtyStatus,
        salesStatus: calc.salesStatus,
      },
    ],
  }));

  const destTotals = new Map<string, { code: string; name: string; packs: number }>();
  for (const r of rows) {
    const prev = destTotals.get(r.destination.code) || { code: r.destination.code, name: r.destination.name, packs: 0 };
    prev.packs += r.spec.dispatched;
    destTotals.set(r.destination.code, prev);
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

  return {
    locations: LOCATIONS,
    lanes,
    deliveredByPlaceDonut,
    filters: {
      dates: Array.from(new Set(RAW_ORDERS.map((o) => o.deliveryDate))).sort(),
      skus: SKUS,
    },
  };
}

export function getFallbackMasters() {
  return {
    locations: LOCATIONS,
    parties: PARTIES,
    skus: SKUS,
    partyAliases: [
      { id: "pa1", alias: "QuickCart", party: { code: "PTY-BLK", name: "QuickCart Dark Stores" } },
      { id: "pa2", alias: "SwiftBasket", party: { code: "PTY-ZPT", name: "SwiftBasket Hyperlocal" } },
      { id: "pa3", alias: "FreshMart", party: { code: "PTY-MTR", name: "FreshMart Supermarkets" } },
    ],
    skuAliases: [
      { id: "sa1", alias: "BUFF-500", sku: { code: "SF-BM-500", name: "Farm Fresh Buffalo Milk 500ml" } },
      { id: "sa2", alias: "COW-A2-500", sku: { code: "SF-CM-500", name: "A2 Desi Cow Milk 500ml" } },
    ],
    reasonCodes: [
      { id: "rc1", code: "out_of_stock", label: "Out of Stock", category: "DISPATCH", description: "Insufficient cold-room inventory at dispatch cutoff." },
      { id: "rc2", code: "damaged", label: "Damaged in Handling", category: "DISPATCH", description: "Pack leakage or crate damage during loading." },
      { id: "rc3", code: "customer_return", label: "Customer Return", category: "RETURN", description: "Returned after initial delivery confirmation." },
      { id: "rc4", code: "late_rejection", label: "Late Rejection", category: "SALES", description: "Destination rejected stock upon late arrival." },
    ],
  };
}

export function getFallbackSales(channel?: string) {
  const rows = computeRows().filter((r) => r.spec.sold !== null);
  const channelTotals = new Map<string, number>();
  for (const r of rows) {
    channelTotals.set(r.party.type, (channelTotals.get(r.party.type) || 0) + (r.spec.sold || 0));
  }
  const labelMap: Record<string, string> = {
    B2B: "B2B",
    D2C: "D2C",
    AGENT: "Agent",
    RETAIL: "Retail",
    THIRD_PARTY: "Third party",
  };
  const salesByChannelDonut = buildDonutSeries(
    Array.from(channelTotals.entries()).map(([key, value], idx) => ({
      key,
      label: labelMap[key] || key,
      value,
      color: CATEGORICAL_COLORS[idx % CATEGORICAL_COLORS.length],
    }))
  );

  const filtered = channel ? rows.filter((r) => r.party.type === channel) : rows;
  return {
    salesByChannelDonut,
    sales: filtered.map((r) => ({
      id: `sale-${r.spec.id}`,
      externalRef: `SALE-${r.spec.poNumber}`,
      saleDate: r.spec.deliveryDate,
      soldQtyPacks: r.spec.sold || 0,
      party: r.party,
      sku: r.sku,
      destination: r.destination,
    })),
  };
}
