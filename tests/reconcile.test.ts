import { describe, it, expect } from "vitest";
import { calculateReconciliation } from "@/lib/reconcile";
import { canPerformAction } from "@/lib/auth";

describe("DairyFlow Reconciliation Engine (pure rules)", () => {
  it("Scenario A: perfect match (500 intended, 500 dispatched, 500 sold, paid)", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 500,
      unitPricePaise: 4800,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 500, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 500, dispatchedQtyPacks: 500, externalRef: "D1" },
      ],
      sales: [{ id: "s1", soldQtyPacks: 500, externalRef: "S1" }],
      invoices: [
        { id: "i1", preTaxPaise: 2400000, gstPaise: 0, totalPaise: 2400000, allocatedPaise: 2400000, adjustedPaise: 0 },
      ],
      isClosed: true,
    });

    expect(res.intendedQtyPacks).toBe(500);
    expect(res.dispatchedQtyPacks).toBe(500);
    expect(res.soldQtyPacks).toBe(500);
    expect(res.dispatchDevPacks).toBe(0);
    expect(res.salesDevPacks).toBe(0);
    expect(res.fulfilmentPct).toBe(100);
    expect(res.qtyStatus).toBe("MATCHED");
    expect(res.salesStatus).toBe("MATCHED");
    expect(res.paymentStatus).toBe("PAID");
    expect(res.dataQualityStatus).toBe("CLEAN");
  });

  it("Scenario B: 1,000 intended, 995 dispatched (3 out_of_stock + 2 damaged), 995 sold = EXPLAINED", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 1000,
      unitPricePaise: 4500,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 1000, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 1000, dispatchedQtyPacks: 995, externalRef: "D2" },
      ],
      sales: [{ id: "s1", soldQtyPacks: 995, externalRef: "S2" }],
      invoices: [
        { id: "i1", preTaxPaise: 4500000, gstPaise: 0, totalPaise: 4500000, allocatedPaise: 4477500, adjustedPaise: 22500 },
      ],
      reasonEvidence: [
        { boundary: "DISPATCH", qtyPacks: 3, reasonCode: "out_of_stock" },
        { boundary: "DISPATCH", qtyPacks: 2, reasonCode: "damaged" },
      ],
      isClosed: true,
    });

    expect(res.dispatchDevPacks).toBe(5);
    expect(res.dispatchExplainedPacks).toBe(5);
    expect(res.dispatchUnexplainedPacks).toBe(0);
    expect(res.salesDevPacks).toBe(0); // first-boundary: dispatch shortage NOT double-counted in sales
    expect(res.qtyStatus).toBe("EXPLAINED");
    expect(res.salesStatus).toBe("MATCHED");
    expect(res.paymentStatus).toBe("PAID");
  });

  it("Scenario C: 995 dispatched, 990 sold, 5 unexplained", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 995,
      unitPricePaise: 9400,
      packSizeMl: 1000,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 995, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 995, dispatchedQtyPacks: 995, externalRef: "D3" },
      ],
      sales: [{ id: "s1", soldQtyPacks: 990, externalRef: "S3" }],
      invoices: [],
      isClosed: true,
    });

    expect(res.qtyStatus).toBe("MATCHED");
    expect(res.salesDevPacks).toBe(5);
    expect(res.salesExplainedPacks).toBe(0);
    expect(res.salesUnexplainedPacks).toBe(5);
    expect(res.salesStatus).toBe("UNEXPLAINED");
  });

  it("Scenario D: invoice ₹50,000 paid ₹40,000 -> PARTIAL with ₹10,000 gap", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 357,
      unitPricePaise: 14000,
      packSizeMl: 200,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 357, isSnapshot: true }],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 357, dispatchedQtyPacks: 357, externalRef: "D" }],
      sales: [{ id: "s", soldQtyPacks: 357, externalRef: "S" }],
      invoices: [{ id: "i", preTaxPaise: 4464300, gstPaise: 535700, totalPaise: 5000000, allocatedPaise: 4000000, adjustedPaise: 0 }],
    });

    expect(res.paymentStatus).toBe("PARTIAL");
    expect(res.paymentGapPaise).toBe(1000000);
  });

  it("Scenario E: partial dispatches 600 + 300, 100 pending before close time", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 1000,
      unitPricePaise: 5200,
      packSizeMl: 400,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 1000, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 600, dispatchedQtyPacks: 600, externalRef: "D1" },
        { id: "m2", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 300, dispatchedQtyPacks: 300, externalRef: "D2" },
      ],
      sales: [],
      invoices: [],
      isClosed: false,
    });

    expect(res.dispatchedQtyPacks).toBe(900);
    expect(res.dispatchDevPacks).toBe(100);
    expect(res.qtyStatus).toBe("PENDING");
    expect(res.salesStatus).toBe("PENDING");
  });

  it("Scenario F: INTERNAL_TRANSFER never counted in deliveries or sales", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 0,
      unitPricePaise: 4800,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 0, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "INTERNAL_TRANSFER", plannedQtyPacks: 100, dispatchedQtyPacks: 100, externalRef: "INT1" },
        { id: "m2", movementType: "INTERNAL_TRANSFER", plannedQtyPacks: 100, dispatchedQtyPacks: 100, externalRef: "INT2" },
      ],
      sales: [],
      invoices: [],
      isClosed: true,
    });

    expect(res.dispatchedQtyPacks).toBe(0);
    expect(res.internalTransferQtyPacks).toBe(200);
    expect(res.soldQtyPacks).toBe(0);
    expect(res.fulfilmentPct).toBeNull(); // zero-qty safety!
    expect(res.qtyStatus).toBe("PENDING");
  });

  it("Scenario G: duplicate ref flags DUPLICATE data quality status", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 250,
      unitPricePaise: 3600,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 250, isSnapshot: true }],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 250, dispatchedQtyPacks: 250, externalRef: "D" }],
      sales: [{ id: "s", soldQtyPacks: 250, externalRef: "S" }],
      invoices: [],
      hasDuplicateRef: true,
    });

    expect(res.dataQualityStatus).toBe("DUPLICATE");
  });

  it("Scenario H: invoice ₹20,000 paid ₹10,000 + ₹5,000 = ₹15,000 allocated", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 165,
      unitPricePaise: 11500,
      packSizeMl: 200,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 165, isSnapshot: true }],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 165, dispatchedQtyPacks: 165, externalRef: "D" }],
      sales: [{ id: "s", soldQtyPacks: 165, externalRef: "S" }],
      invoices: [{ id: "i", preTaxPaise: 1904800, gstPaise: 95200, totalPaise: 2000000, allocatedPaise: 1500000, adjustedPaise: 0 }],
    });

    expect(res.paymentStatus).toBe("PARTIAL");
    expect(res.paymentGapPaise).toBe(500000);
  });

  it("Scenario I: one payment split across two invoices", () => {
    const res1 = calculateReconciliation({
      orderedQtyPacks: 19,
      unitPricePaise: 85000,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 19, isSnapshot: true }],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 19, dispatchedQtyPacks: 19, externalRef: "D1" }],
      sales: [{ id: "s", soldQtyPacks: 19, externalRef: "S1" }],
      invoices: [{ id: "i1", preTaxPaise: 1607100, gstPaise: 192900, totalPaise: 1800000, allocatedPaise: 1800000, adjustedPaise: 0 }],
    });
    const res2 = calculateReconciliation({
      orderedQtyPacks: 218,
      unitPricePaise: 5500,
      packSizeMl: 400,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 218, isSnapshot: true }],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 218, dispatchedQtyPacks: 218, externalRef: "D2" }],
      sales: [{ id: "s", soldQtyPacks: 218, externalRef: "S2" }],
      invoices: [{ id: "i2", preTaxPaise: 1200000, gstPaise: 0, totalPaise: 1200000, allocatedPaise: 1200000, adjustedPaise: 0 }],
    });

    expect(res1.paymentStatus).toBe("PAID");
    expect(res2.paymentStatus).toBe("PAID");
  });

  it("Scenario J: RETURN movement shown separately and explains sales gap", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 300,
      unitPricePaise: 3200,
      packSizeMl: 200,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 300, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 300, dispatchedQtyPacks: 300, externalRef: "D1" },
        { id: "r1", movementType: "RETURN", plannedQtyPacks: 0, dispatchedQtyPacks: 15, reasonCode: "customer_return", externalRef: "R1" },
      ],
      sales: [{ id: "s1", soldQtyPacks: 285, externalRef: "S1" }],
      invoices: [],
      reasonEvidence: [{ boundary: "RETURN", qtyPacks: 15, reasonCode: "customer_return" }],
    });

    expect(res.dispatchedQtyPacks).toBe(300);
    expect(res.returnedQtyPacks).toBe(15);
    expect(res.salesDevPacks).toBe(15);
    expect(res.salesExplainedPacks).toBe(15);
    expect(res.salesUnexplainedPacks).toBe(0);
    expect(res.salesStatus).toBe("EXPLAINED");
  });

  it("Scenario L: post-cutoff change uses latest PlanVersion snapshot without overwriting v1", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 400,
      unitPricePaise: 4500,
      packSizeMl: 500,
      planVersions: [
        { versionNumber: 1, intendedQtyPacks: 400, isSnapshot: true },
        { versionNumber: 2, intendedQtyPacks: 450, reason: "post_cutoff_change", isSnapshot: true },
      ],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 450, dispatchedQtyPacks: 450, externalRef: "D" }],
      sales: [{ id: "s", soldQtyPacks: 450, externalRef: "S" }],
      invoices: [],
    });

    expect(res.intendedQtyPacks).toBe(450);
    expect(res.postCutoffChange).toBe(true);
    expect(res.qtyStatus).toBe("MATCHED");
  });

  it("Ambiguous reference flags AMBIGUOUS data quality status", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 100,
      unitPricePaise: 4500,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 100, isSnapshot: true }],
      movements: [],
      sales: [],
      invoices: [],
      hasAmbiguousRef: true,
    });

    expect(res.dataQualityStatus).toBe("AMBIGUOUS");
  });

  it("First-boundary rule: dispatch shortage is not recounted as a sales shortage", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 500,
      unitPricePaise: 4800,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 500, isSnapshot: true }],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 500, dispatchedQtyPacks: 480, externalRef: "D" }],
      sales: [{ id: "s", soldQtyPacks: 480, externalRef: "S" }],
      invoices: [],
      isClosed: true,
    });

    expect(res.dispatchDevPacks).toBe(20);
    expect(res.dispatchUnexplainedPacks).toBe(20);
    expect(res.qtyStatus).toBe("UNEXPLAINED");
    expect(res.salesDevPacks).toBe(0);
    expect(res.salesUnexplainedPacks).toBe(0);
    expect(res.salesStatus).toBe("MATCHED");
  });

  it("Caps explained_qty at the gap magnitude", () => {
    const res = calculateReconciliation({
      orderedQtyPacks: 100,
      unitPricePaise: 4800,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 100, isSnapshot: true }],
      movements: [{ id: "m", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 100, dispatchedQtyPacks: 95, externalRef: "D" }],
      sales: [{ id: "s", soldQtyPacks: 95, externalRef: "S" }],
      invoices: [],
      reasonEvidence: [{ boundary: "DISPATCH", qtyPacks: 50, reasonCode: "out_of_stock" }],
      isClosed: true,
    });

    expect(res.dispatchExplainedPacks).toBe(5);
    expect(res.dispatchUnexplainedPacks).toBe(0);
  });

  it("Role permission checks: Viewer read-only, Analyst write, Admin full", () => {
    expect(canPerformAction("VIEWER", "READ")).toBe(true);
    expect(canPerformAction("VIEWER", "WRITE")).toBe(false);
    expect(canPerformAction("VIEWER", "ADMIN")).toBe(false);
    expect(canPerformAction("ANALYST", "READ")).toBe(true);
    expect(canPerformAction("ANALYST", "WRITE")).toBe(true);
    expect(canPerformAction("ANALYST", "ADMIN")).toBe(false);
    expect(canPerformAction("ADMIN", "ADMIN")).toBe(true);
  });
});
