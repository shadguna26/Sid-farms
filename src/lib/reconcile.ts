import crypto from "crypto";

export const RECON_RULE_VERSION = "1.0.0";

export type QtyStatus = "MATCHED" | "EXPLAINED" | "UNEXPLAINED" | "PENDING";
export type SalesStatus = "MATCHED" | "EXPLAINED" | "UNEXPLAINED" | "PENDING";
export type PaymentStatus = "PAID" | "PARTIAL" | "UNPAID" | "OVERPAID" | "PENDING";
export type DataQualityStatus = "CLEAN" | "DUPLICATE" | "AMBIGUOUS" | "MISSING";

export const VALID_REASON_CODES = new Set([
  "out_of_stock",
  "damaged",
  "over_dispatch",
  "sku_substitution",
  "post_cutoff_change",
  "late_rejection",
  "near_expiry_rejection",
  "customer_return",
  "held_at_destination",
  "return_pending",
]);

export interface PlanVersionInput {
  versionNumber: number;
  intendedQtyPacks: number;
  reason?: string | null;
  isSnapshot: boolean;
}

export interface MovementInput {
  id: string;
  movementType: "INTERNAL_TRANSFER" | "OUTWARD_DELIVERY" | "RETURN" | string;
  plannedQtyPacks: number;
  dispatchedQtyPacks: number;
  reasonCode?: string | null;
  externalRef: string;
}

export interface SaleInput {
  id: string;
  soldQtyPacks: number;
  reasonCode?: string | null;
  externalRef: string;
}

export interface InvoiceInput {
  id: string;
  invoicedQtyPacks?: number;
  preTaxPaise: number;
  gstPaise: number;
  totalPaise: number;
  allocatedPaise: number;
  adjustedPaise: number;
}

export interface ReceiverConfirmationInput {
  id: string;
  receivedQtyPacks: number;
  acknowledgementStatus: string;
  externalRef: string;
}

export interface ReasonEvidenceInput {
  boundary: "DISPATCH" | "SALES" | "RETURN" | "PLAN" | "RECEIVER" | string;
  qtyPacks: number;
  reasonCode: string;
}

export interface ReconOrderInput {
  orderedQtyPacks: number;
  unitPricePaise: number;
  packSizeMl: number;
  planVersions: PlanVersionInput[];
  movements: MovementInput[];
  sales: SaleInput[];
  invoices: InvoiceInput[];
  receiverConfirmations?: ReceiverConfirmationInput[];
  reasonEvidence?: ReasonEvidenceInput[];
  hasDuplicateRef?: boolean;
  hasAmbiguousRef?: boolean;
  /** Whether the delivery day close cutoff has passed. If false, incomplete deliveries remain PENDING. */
  isClosed?: boolean;
}

export interface ReconCalculation {
  intendedQtyPacks: number;
  invoicedQtyPacks: number;
  dispatchedQtyPacks: number;
  receivedQtyPacks: number;
  internalTransferQtyPacks: number;
  soldQtyPacks: number;
  returnedQtyPacks: number;
  dispatchDevPacks: number;
  receiverDevPacks: number;
  salesDevPacks: number;
  dispatchExplainedPacks: number;
  dispatchUnexplainedPacks: number;
  salesExplainedPacks: number;
  salesUnexplainedPacks: number;
  missingConfirmation: boolean;
  receivablePaise: number;
  invoicedPreTaxPaise: number;
  invoicedTotalPaise: number;
  adjustedPaise: number;
  allocatedPaymentPaise: number;
  paymentGapPaise: number;
  fulfilmentPct: number | null;
  intendedLitres: number;
  dispatchedLitres: number;
  soldLitres: number;
  qtyStatus: QtyStatus;
  salesStatus: SalesStatus;
  paymentStatus: PaymentStatus;
  dataQualityStatus: DataQualityStatus;
  hasPlanSnapshot: boolean;
  postCutoffChange: boolean;
}

export function computeReconInputsHash(input: ReconOrderInput): string {
  const canonical = JSON.stringify({
    ruleVersion: RECON_RULE_VERSION,
    orderedQtyPacks: input.orderedQtyPacks,
    unitPricePaise: input.unitPricePaise,
    packSizeMl: input.packSizeMl,
    planVersions: input.planVersions,
    movements: input.movements,
    sales: input.sales,
    invoices: input.invoices,
    receiverConfirmations: input.receiverConfirmations || [],
    reasonEvidence: input.reasonEvidence || [],
    hasDuplicateRef: Boolean(input.hasDuplicateRef),
    hasAmbiguousRef: Boolean(input.hasAmbiguousRef),
    isClosed: input.isClosed !== false,
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

/**
 * Pure, deterministic reconciliation calculation for one OrderLine.
 *
 * Hard rules enforced:
 * - INTERNAL_TRANSFER movements never count in dispatched (actual deliveries) or sales.
 * - RETURN movements are tracked separately, not added to sales or outward deliveries.
 * - Sales quantity comes exclusively from Sale records.
 * - First-boundary shortage rule: dispatch shortage is counted at dispatch boundary only;
 *   sales_dev compares dispatched - sold, never re-counting the dispatch shortage.
 * - Fulfilment % is guarded for zero intended quantity (returns null).
 * - Money is integer paise; quantities are integer packs. Pre-tax receivable = dispatched * unitPricePaise.
 * - Missing data stays PENDING instead of being treated as a shortage.
 */
export function calculateReconciliation(input: ReconOrderInput): ReconCalculation {
  const {
    unitPricePaise,
    packSizeMl,
    planVersions,
    movements,
    sales,
    invoices,
    receiverConfirmations = [],
    reasonEvidence = [],
    hasDuplicateRef = false,
    hasAmbiguousRef = false,
    isClosed = true,
  } = input;

  // Intended quantity comes from the latest approved snapshot plan version.
  const snapshots = planVersions
    .filter((p) => p.isSnapshot)
    .sort((a, b) => a.versionNumber - b.versionNumber);
  const hasPlanSnapshot = snapshots.length > 0;
  const latestPlan = hasPlanSnapshot ? snapshots[snapshots.length - 1] : null;
  const intendedQtyPacks = latestPlan ? latestPlan.intendedQtyPacks : input.orderedQtyPacks;
  const postCutoffChange =
    snapshots.length > 1 &&
    snapshots.some((p) => p.reason === "post_cutoff_change" || p.versionNumber > 1);

  // Separate movements strictly by movementType
  let dispatchedQtyPacks = 0;
  let internalTransferQtyPacks = 0;
  let returnedQtyPacks = 0;
  let movementCountOutward = 0;

  for (const m of movements) {
    if (m.movementType === "OUTWARD_DELIVERY") {
      dispatchedQtyPacks += m.dispatchedQtyPacks;
      movementCountOutward += 1;
    } else if (m.movementType === "INTERNAL_TRANSFER") {
      internalTransferQtyPacks += m.dispatchedQtyPacks;
    } else if (m.movementType === "RETURN") {
      returnedQtyPacks += m.dispatchedQtyPacks;
    }
  }

  // Sales qty strictly from Sale records
  let soldQtyPacks = 0;
  for (const s of sales) {
    soldQtyPacks += s.soldQtyPacks;
  }

  // Invoiced & Receiver-confirmed quantities (an invoice never proves delivery)
  const invoicedQtyPacks = invoices.reduce((acc, inv) => acc + (inv.invoicedQtyPacks || 0), 0);
  const receivedQtyPacks = receiverConfirmations.reduce((acc, rc) => acc + rc.receivedQtyPacks, 0);
  const missingConfirmation = dispatchedQtyPacks > 0 && receiverConfirmations.length === 0;
  const receiverDevPacks =
    receiverConfirmations.length > 0 ? dispatchedQtyPacks - receivedQtyPacks : 0;

  // Deviations (first-boundary rule)
  const dispatchDevPacks = intendedQtyPacks - dispatchedQtyPacks;
  const salesDevPacks = dispatchedQtyPacks - soldQtyPacks;

  // Explained quantities strictly from attached reason-coded evidence (capped at |gap|)
  let rawDispatchExplained = 0;
  let rawSalesExplained = 0;

  for (const ev of reasonEvidence) {
    if (!ev.reasonCode || !VALID_REASON_CODES.has(ev.reasonCode)) continue;
    const absQty = Math.abs(ev.qtyPacks || 0);
    if (ev.boundary === "DISPATCH") {
      rawDispatchExplained += absQty;
    } else if (ev.boundary === "SALES" || ev.boundary === "RETURN") {
      rawSalesExplained += absQty;
    }
  }

  // Also include reason-coded returns if not already listed in reasonEvidence
  const hasReturnEvidence = reasonEvidence.some(
    (e) => e.boundary === "RETURN" || e.reasonCode === "customer_return"
  );
  if (!hasReturnEvidence && returnedQtyPacks > 0 && salesDevPacks > 0) {
    rawSalesExplained += returnedQtyPacks;
  }

  const dispatchAbsGap = Math.abs(dispatchDevPacks);
  const dispatchExplainedPacks =
    dispatchAbsGap === 0 ? 0 : Math.min(rawDispatchExplained, dispatchAbsGap);
  const dispatchUnexplainedPacks = Math.max(0, dispatchAbsGap - dispatchExplainedPacks);

  const salesAbsGap = Math.abs(salesDevPacks);
  const salesExplainedPacks =
    salesAbsGap === 0 ? 0 : Math.min(rawSalesExplained, salesAbsGap);
  const salesUnexplainedPacks = Math.max(0, salesAbsGap - salesExplainedPacks);

  // Fulfilment % guarded for zero
  const fulfilmentPct =
    intendedQtyPacks > 0
      ? Math.round((dispatchedQtyPacks / intendedQtyPacks) * 1000) / 10
      : null;

  // Financials (integer paise, pre-tax receivable = delivered/dispatched qty * unit price)
  const receivablePaise = dispatchedQtyPacks * unitPricePaise;
  const invoicedPreTaxPaise = invoices.reduce((acc, inv) => acc + inv.preTaxPaise, 0);
  const invoicedTotalPaise = invoices.reduce((acc, inv) => acc + inv.totalPaise, 0);
  const adjustedPaise = invoices.reduce((acc, inv) => acc + inv.adjustedPaise, 0);
  const allocatedPaymentPaise = invoices.reduce((acc, inv) => acc + inv.allocatedPaise, 0);

  // Effective invoice amount due after any short-supply adjustments (uses imported totalPaise, never recomputes GST)
  const effectiveDuePaise = Math.max(0, invoicedTotalPaise - adjustedPaise);
  const paymentGapPaise =
    invoices.length > 0 ? effectiveDuePaise - allocatedPaymentPaise : 0;

  // Litres derived from pack size
  const intendedLitres = Math.round(((intendedQtyPacks * packSizeMl) / 1000) * 100) / 100;
  const dispatchedLitres = Math.round(((dispatchedQtyPacks * packSizeMl) / 1000) * 100) / 100;
  const soldLitres = Math.round(((soldQtyPacks * packSizeMl) / 1000) * 100) / 100;

  // Status 1: Quantity (dispatch boundary)
  let qtyStatus: QtyStatus;
  if (movementCountOutward === 0) {
    qtyStatus = "PENDING";
  } else if (dispatchDevPacks === 0) {
    qtyStatus = "MATCHED";
  } else if (!isClosed && dispatchDevPacks > 0 && dispatchUnexplainedPacks > 0) {
    // Partial dispatch before close cutoff remains PENDING rather than shortage
    qtyStatus = "PENDING";
  } else if (dispatchUnexplainedPacks === 0) {
    qtyStatus = "EXPLAINED";
  } else {
    qtyStatus = "UNEXPLAINED";
  }

  // Status 2: Sales (destination boundary)
  let salesStatus: SalesStatus;
  if (movementCountOutward === 0) {
    salesStatus = "PENDING";
  } else if (sales.length === 0 && dispatchedQtyPacks > 0) {
    salesStatus = "PENDING";
  } else if (salesDevPacks === 0) {
    salesStatus = "MATCHED";
  } else if (salesUnexplainedPacks === 0) {
    salesStatus = "EXPLAINED";
  } else {
    salesStatus = "UNEXPLAINED";
  }

  // Status 3: Payment
  let paymentStatus: PaymentStatus;
  if (invoices.length === 0) {
    paymentStatus = "PENDING";
  } else if (allocatedPaymentPaise > effectiveDuePaise) {
    paymentStatus = "OVERPAID";
  } else if (allocatedPaymentPaise === effectiveDuePaise) {
    paymentStatus = "PAID";
  } else if (allocatedPaymentPaise > 0) {
    paymentStatus = "PARTIAL";
  } else {
    paymentStatus = "UNPAID";
  }

  // Status 4: Data quality
  let dataQualityStatus: DataQualityStatus;
  if (hasDuplicateRef) {
    dataQualityStatus = "DUPLICATE";
  } else if (hasAmbiguousRef) {
    dataQualityStatus = "AMBIGUOUS";
  } else if (!hasPlanSnapshot) {
    dataQualityStatus = "MISSING";
  } else {
    dataQualityStatus = "CLEAN";
  }

  return {
    intendedQtyPacks,
    invoicedQtyPacks,
    dispatchedQtyPacks,
    receivedQtyPacks,
    internalTransferQtyPacks,
    soldQtyPacks,
    returnedQtyPacks,
    dispatchDevPacks,
    receiverDevPacks,
    salesDevPacks,
    dispatchExplainedPacks,
    dispatchUnexplainedPacks,
    salesExplainedPacks,
    salesUnexplainedPacks,
    missingConfirmation,
    receivablePaise,
    invoicedPreTaxPaise,
    invoicedTotalPaise,
    adjustedPaise,
    allocatedPaymentPaise,
    paymentGapPaise,
    fulfilmentPct,
    intendedLitres,
    dispatchedLitres,
    soldLitres,
    qtyStatus,
    salesStatus,
    paymentStatus,
    dataQualityStatus,
    hasPlanSnapshot,
    postCutoffChange,
  };
}
