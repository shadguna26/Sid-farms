import { prisma } from "@/lib/db";
import {
  calculateReconciliation,
  computeReconInputsHash,
  RECON_RULE_VERSION,
  type ReasonEvidenceInput,
} from "@/lib/reconcile";

export async function isOrderClosed(deliveryDate: string, closeTimeIso?: string | null): Promise<boolean> {
  if (closeTimeIso) {
    return Date.now() >= new Date(closeTimeIso).getTime();
  }
  const setting = await prisma.setting.findUnique({ where: { key: "order_close_time" } });
  const closeHourStr = setting?.value?.split(":")[0] || process.env.CLOSE_CUTOFF_HOUR || "22";
  const cutoffHour = Number(closeHourStr);
  const cutoff = new Date(`${deliveryDate}T${String(cutoffHour).padStart(2, "0")}:00:00+05:30`);
  return Date.now() >= cutoff.getTime();
}

export async function recomputeOrderLineRecon(orderLineId: string) {
  const ol = await prisma.orderLine.findUnique({
    where: { id: orderLineId },
    include: {
      sku: true,
      party: true,
      destination: true,
      planVersions: { orderBy: { versionNumber: "asc" } },
      movements: true,
      sales: true,
      invoices: {
        include: {
          allocations: true,
          adjustments: true,
        },
      },
      confirmations: true,
      evidence: true,
    },
  });

  if (!ol) return null;

  const reasonEvidence: ReasonEvidenceInput[] = ol.evidence
    .filter((e) => e.reasonCode && e.qtyPacks !== null && e.qtyPacks !== 0)
    .map((e) => ({
      boundary: e.boundary,
      qtyPacks: e.qtyPacks ?? 0,
      reasonCode: e.reasonCode!,
    }));

  // Also derive reason evidence from movements/sales with reason codes if not already in Evidence
  for (const m of ol.movements) {
    if (
      m.movementType === "RETURN" &&
      m.reasonCode &&
      !ol.evidence.some((e) => e.entityType === "MOVEMENT" && e.entityId === m.id)
    ) {
      reasonEvidence.push({
        boundary: "RETURN",
        qtyPacks: m.dispatchedQtyPacks,
        reasonCode: m.reasonCode,
      });
    }
  }

  for (const s of ol.sales) {
    if (
      s.reasonCode &&
      !ol.evidence.some((e) => e.entityType === "SALE" && e.entityId === s.id)
    ) {
      reasonEvidence.push({
        boundary: "SALES",
        qtyPacks: Math.max(0, ol.orderedQtyPacks - s.soldQtyPacks),
        reasonCode: s.reasonCode,
      });
    }
  }

  const invoicesInput = ol.invoices.map((inv) => ({
    id: inv.id,
    invoicedQtyPacks: inv.invoicedQtyPacks,
    preTaxPaise: inv.preTaxPaise,
    gstPaise: inv.gstPaise,
    totalPaise: inv.totalPaise,
    allocatedPaise: inv.allocations.reduce((sum, a) => sum + a.allocatedPaise, 0),
    adjustedPaise: inv.adjustments.reduce((sum, a) => sum + a.adjustmentPaise, 0),
  }));

  const closed = await isOrderClosed(ol.deliveryDate, ol.closeTimeIso);

  const reconInput = {
    orderedQtyPacks: ol.orderedQtyPacks,
    unitPricePaise: ol.sku.unitPricePaise,
    packSizeMl: ol.sku.packSizeMl,
    planVersions: ol.planVersions,
    movements: ol.movements,
    sales: ol.sales,
    invoices: invoicesInput,
    receiverConfirmations: ol.confirmations.map((c) => ({
      id: c.id,
      receivedQtyPacks: c.receivedQtyPacks,
      acknowledgementStatus: c.acknowledgementStatus,
      externalRef: c.externalRef,
    })),
    reasonEvidence,
    hasDuplicateRef: ol.hasDuplicateRef,
    hasAmbiguousRef: ol.hasAmbiguousRef,
    isClosed: closed,
  };
  const inputsHash = computeReconInputsHash(reconInput);
  const calc = calculateReconciliation(reconInput);

  const saved = await prisma.reconResult.upsert({
    where: { orderLineId: ol.id },
    create: {
      orderLineId: ol.id,
      ruleVersion: RECON_RULE_VERSION,
      inputsHash,
      intendedQtyPacks: calc.intendedQtyPacks,
      invoicedQtyPacks: calc.invoicedQtyPacks,
      dispatchedQtyPacks: calc.dispatchedQtyPacks,
      receivedQtyPacks: calc.receivedQtyPacks,
      soldQtyPacks: calc.soldQtyPacks,
      returnedQtyPacks: calc.returnedQtyPacks,
      dispatchDevPacks: calc.dispatchDevPacks,
      receiverDevPacks: calc.receiverDevPacks,
      salesDevPacks: calc.salesDevPacks,
      dispatchExplainedPacks: calc.dispatchExplainedPacks,
      dispatchUnexplainedPacks: calc.dispatchUnexplainedPacks,
      salesExplainedPacks: calc.salesExplainedPacks,
      salesUnexplainedPacks: calc.salesUnexplainedPacks,
      receivablePaise: calc.receivablePaise,
      invoicedPreTaxPaise: calc.invoicedPreTaxPaise,
      invoicedTotalPaise: calc.invoicedTotalPaise,
      adjustedPaise: calc.adjustedPaise,
      allocatedPaymentPaise: calc.allocatedPaymentPaise,
      paymentGapPaise: calc.paymentGapPaise,
      fulfilmentPct: calc.fulfilmentPct,
      qtyStatus: calc.qtyStatus,
      salesStatus: calc.salesStatus,
      paymentStatus: calc.paymentStatus,
      dataQualityStatus: calc.dataQualityStatus,
      computedAt: new Date(),
    },
    update: {
      ruleVersion: RECON_RULE_VERSION,
      inputsHash,
      intendedQtyPacks: calc.intendedQtyPacks,
      invoicedQtyPacks: calc.invoicedQtyPacks,
      dispatchedQtyPacks: calc.dispatchedQtyPacks,
      receivedQtyPacks: calc.receivedQtyPacks,
      soldQtyPacks: calc.soldQtyPacks,
      returnedQtyPacks: calc.returnedQtyPacks,
      dispatchDevPacks: calc.dispatchDevPacks,
      receiverDevPacks: calc.receiverDevPacks,
      salesDevPacks: calc.salesDevPacks,
      dispatchExplainedPacks: calc.dispatchExplainedPacks,
      dispatchUnexplainedPacks: calc.dispatchUnexplainedPacks,
      salesExplainedPacks: calc.salesExplainedPacks,
      salesUnexplainedPacks: calc.salesUnexplainedPacks,
      receivablePaise: calc.receivablePaise,
      invoicedPreTaxPaise: calc.invoicedPreTaxPaise,
      invoicedTotalPaise: calc.invoicedTotalPaise,
      adjustedPaise: calc.adjustedPaise,
      allocatedPaymentPaise: calc.allocatedPaymentPaise,
      paymentGapPaise: calc.paymentGapPaise,
      fulfilmentPct: calc.fulfilmentPct,
      qtyStatus: calc.qtyStatus,
      salesStatus: calc.salesStatus,
      paymentStatus: calc.paymentStatus,
      dataQualityStatus: calc.dataQualityStatus,
      computedAt: new Date(),
    },
  });

  // Auto-open exceptions for unexplained sales or dispatch gaps if none open yet
  if (calc.salesStatus === "UNEXPLAINED" && calc.salesUnexplainedPacks > 0) {
    const existing = await prisma.exception.findFirst({
      where: { orderLineId: ol.id, category: "SALES_GAP" },
    });
    if (!existing) {
      await prisma.exception.create({
        data: {
          orderLineId: ol.id,
          title: `Unexplained sales gap on ${ol.poNumber} (${calc.salesUnexplainedPacks} packs)`,
          category: "SALES_GAP",
          severity: calc.salesUnexplainedPacks >= 10 ? "HIGH" : "MEDIUM",
          status: "OPEN",
          unexplainedQtyPacks: calc.salesUnexplainedPacks,
          unexplainedPaise: calc.salesUnexplainedPacks * ol.sku.unitPricePaise,
          summary: `Dispatched ${calc.dispatchedQtyPacks} packs of ${ol.sku.code} to ${ol.destination.name}, but only ${calc.soldQtyPacks} packs sold (${calc.salesExplainedPacks} explained, ${calc.salesUnexplainedPacks} unexplained).`,
        },
      });
    }
  }

  if (calc.qtyStatus === "UNEXPLAINED" && calc.dispatchUnexplainedPacks > 0) {
    const existing = await prisma.exception.findFirst({
      where: { orderLineId: ol.id, category: "DISPATCH_GAP" },
    });
    if (!existing) {
      await prisma.exception.create({
        data: {
          orderLineId: ol.id,
          title: `Unexplained dispatch gap on ${ol.poNumber} (${calc.dispatchUnexplainedPacks} packs)`,
          category: "DISPATCH_GAP",
          severity: calc.dispatchUnexplainedPacks >= 20 ? "HIGH" : "MEDIUM",
          status: "OPEN",
          unexplainedQtyPacks: calc.dispatchUnexplainedPacks,
          unexplainedPaise: calc.dispatchUnexplainedPacks * ol.sku.unitPricePaise,
          summary: `Intended ${calc.intendedQtyPacks} packs of ${ol.sku.code}, dispatched ${calc.dispatchedQtyPacks} packs (${calc.dispatchExplainedPacks} explained, ${calc.dispatchUnexplainedPacks} unexplained).`,
        },
      });
    }
  }

  // Auto-open exception when customer receiver confirmation reports a discrepancy vs dispatched qty
  if (ol.confirmations.length > 0 && calc.receiverDevPacks !== 0) {
    const absGap = Math.abs(calc.receiverDevPacks);
    const existing = await prisma.exception.findFirst({
      where: { orderLineId: ol.id, category: "RECEIVER_DISCREPANCY" },
    });
    if (!existing) {
      await prisma.exception.create({
        data: {
          orderLineId: ol.id,
          title: `Receiver discrepancy on ${ol.poNumber} (${absGap} packs ${calc.receiverDevPacks > 0 ? "short" : "excess"})`,
          category: "RECEIVER_DISCREPANCY",
          severity: absGap >= 10 ? "HIGH" : "MEDIUM",
          status: "OPEN",
          unexplainedQtyPacks: absGap,
          unexplainedPaise: absGap * ol.sku.unitPricePaise,
          summary: `Invoiced ${calc.invoicedQtyPacks || ol.orderedQtyPacks} packs, dispatched ${calc.dispatchedQtyPacks} packs, customer ${ol.party.name} reported receiving ${calc.receivedQtyPacks} packs (${absGap} packs difference).`,
        },
      });
    }
  }

  return saved;
}

export async function recomputeAllRecon() {
  const orderLines = await prisma.orderLine.findMany({ select: { id: true } });
  const results = [];
  for (const ol of orderLines) {
    const res = await recomputeOrderLineRecon(ol.id);
    if (res) results.push(res);
  }
  return results;
}
