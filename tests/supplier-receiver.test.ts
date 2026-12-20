import { describe, it, expect } from "vitest";
import { calculateReconciliation } from "@/lib/reconcile";
import { prisma } from "@/lib/db";

describe("Supplier-to-Receiver Reconciliation & Investigation", () => {
  it("Complete Scenario M: PO 100 -> Invoice 100 -> Dispatch 100 -> Receiver 90 -> 10-unit Exception -> Resolution", async () => {
    const ol = await prisma.orderLine.findFirst({
      where: { poNumber: "PO-M-100" },
      include: {
        invoices: true,
        movements: true,
        confirmations: true,
        complaints: true,
        reconResult: true,
        exceptions: true,
      },
    });

    expect(ol).not.toBeNull();
    expect(ol?.transactionRef).toBe("TXN-M-100");
    expect(ol?.invoices[0]?.invoicedQtyPacks).toBe(100);
    expect(ol?.invoices[0]?.movementId).toBe(ol?.movements[0]?.id);
    expect(ol?.confirmations[0]?.receivedQtyPacks).toBe(90);
    expect(ol?.complaints[0]?.reportedShortagePacks).toBe(10);

    expect(ol?.reconResult?.intendedQtyPacks).toBe(100);
    expect(ol?.reconResult?.invoicedQtyPacks).toBe(100);
    expect(ol?.reconResult?.dispatchedQtyPacks).toBe(100);
    expect(ol?.reconResult?.receivedQtyPacks).toBe(90);
    expect(ol?.reconResult?.receiverDevPacks).toBe(10);

    const exc = ol?.exceptions.find((e) => e.category === "RECEIVER_DISCREPANCY");
    expect(exc).toBeDefined();
    expect(exc?.unexplainedQtyPacks).toBe(10);
  });

  it("Never assumes an invoice proves product delivery when receiver confirmation is missing", () => {
    const calc = calculateReconciliation({
      orderedQtyPacks: 100,
      unitPricePaise: 9400,
      packSizeMl: 1000,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 100, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 100, dispatchedQtyPacks: 100, externalRef: "D1" },
      ],
      sales: [],
      invoices: [
        { id: "i1", invoicedQtyPacks: 100, preTaxPaise: 940000, gstPaise: 0, totalPaise: 940000, allocatedPaise: 0, adjustedPaise: 0 },
      ],
      receiverConfirmations: [],
    });

    expect(calc.invoicedQtyPacks).toBe(100);
    expect(calc.dispatchedQtyPacks).toBe(100);
    expect(calc.receivedQtyPacks).toBe(0);
    expect(calc.missingConfirmation).toBe(true);
    expect(calc.receiverDevPacks).toBe(0); // waiting for confirmation, not flagged as shortage yet
  });

  it("Supports partial dispatches and multiple invoices against a single order", () => {
    const calc = calculateReconciliation({
      orderedQtyPacks: 500,
      unitPricePaise: 4800,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 500, isSnapshot: true }],
      movements: [
        { id: "m1", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 300, dispatchedQtyPacks: 300, externalRef: "D-PART-1" },
        { id: "m2", movementType: "OUTWARD_DELIVERY", plannedQtyPacks: 200, dispatchedQtyPacks: 200, externalRef: "D-PART-2" },
      ],
      sales: [{ id: "s1", soldQtyPacks: 500, externalRef: "S1" }],
      invoices: [
        { id: "i1", invoicedQtyPacks: 300, preTaxPaise: 1440000, gstPaise: 0, totalPaise: 1440000, allocatedPaise: 1440000, adjustedPaise: 0 },
        { id: "i2", invoicedQtyPacks: 200, preTaxPaise: 960000, gstPaise: 0, totalPaise: 960000, allocatedPaise: 960000, adjustedPaise: 0 },
      ],
      receiverConfirmations: [
        { id: "rc1", receivedQtyPacks: 300, acknowledgementStatus: "CONFIRMED", externalRef: "RC-1" },
        { id: "rc2", receivedQtyPacks: 195, acknowledgementStatus: "SHORTAGE_REPORTED", externalRef: "RC-2" },
      ],
    });

    expect(calc.invoicedQtyPacks).toBe(500);
    expect(calc.dispatchedQtyPacks).toBe(500);
    expect(calc.receivedQtyPacks).toBe(495);
    expect(calc.receiverDevPacks).toBe(5);
    expect(calc.missingConfirmation).toBe(false);
    expect(calc.paymentStatus).toBe("PAID");
  });

  it("Enforces unique (sourceChannel, externalRef) on ReceiverConfirmation", async () => {
    const count = await prisma.receiverConfirmation.count({
      where: { sourceChannel: "EMAIL_LOG", externalRef: "RC-M-100" },
    });
    expect(count).toBe(1);
  });
});
