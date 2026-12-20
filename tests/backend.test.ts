import { describe, it, expect } from "vitest";
import { validateFileMagicAndExt } from "@/lib/file-validation";
import { csvEscape } from "@/lib/format";
import { computeReconInputsHash, RECON_RULE_VERSION } from "@/lib/reconcile";
import { prisma } from "@/lib/db";
import { runImportPipeline } from "@/lib/import-pipeline";
import { createMovementReversal } from "@/lib/reversal-service";
import { canPerformAction } from "@/lib/auth";

describe("Backend Security, Import & Consistency Suite", () => {
  it("validates file extension AND magic bytes (rejects spoofed xlsx or binary csv)", () => {
    const validXlsx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(validateFileMagicAndExt("sheet.xlsx", validXlsx)).toBe(".xlsx");

    const spoofedXlsx = Buffer.from("not-a-zip-file");
    expect(() => validateFileMagicAndExt("fake.xlsx", spoofedXlsx)).toThrow(/magic bytes/i);

    const validCsv = Buffer.from("externalRef,qtyPacks\nD1,10\n", "utf8");
    expect(validateFileMagicAndExt("data.csv", validCsv)).toBe(".csv");

    const binaryCsv = Buffer.from([0x41, 0x00, 0x42]);
    expect(() => validateFileMagicAndExt("evil.csv", binaryCsv)).toThrow(/NUL bytes/i);
  });

  it("prevents CSV formula injection by prefixing =, +, -, @ with single quote", () => {
    expect(csvEscape("=CMD()")).toBe("'=CMD()");
    expect(csvEscape("+1+1")).toBe("'+1+1");
    expect(csvEscape("-100")).toBe("'-100");
    expect(csvEscape("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(csvEscape("PO-A-500")).toBe("PO-A-500");
  });

  it("produces deterministic inputsHash and ruleVersion for reproducible reconciliation", () => {
    const input = {
      orderedQtyPacks: 500,
      unitPricePaise: 4800,
      packSizeMl: 500,
      planVersions: [{ versionNumber: 1, intendedQtyPacks: 500, isSnapshot: true }],
      movements: [],
      sales: [],
      invoices: [],
    };
    const h1 = computeReconInputsHash(input);
    const h2 = computeReconInputsHash(input);
    expect(RECON_RULE_VERSION).toBe("1.0.0");
    expect(h1).toBe(h2);
    expect(h1.length).toBe(64);
  });

  it("verifies seeded summary totals equal sum of detail rows in DB", async () => {
    const results = await prisma.reconResult.findMany();
    expect(results.length).toBeGreaterThanOrEqual(30);

    const sumIntended = results.reduce((s, r) => s + r.intendedQtyPacks, 0);
    const sumDispatched = results.reduce((s, r) => s + r.dispatchedQtyPacks, 0);
    const sumSold = results.reduce((s, r) => s + r.soldQtyPacks, 0);

    const outwardMoves = await prisma.movement.aggregate({
      where: { movementType: "OUTWARD_DELIVERY", orderLineId: { not: null } },
      _sum: { dispatchedQtyPacks: true },
    });
    expect(sumDispatched).toBe(outwardMoves._sum.dispatchedQtyPacks);

    const salesAgg = await prisma.sale.aggregate({
      where: { orderLineId: { not: null } },
      _sum: { soldQtyPacks: true },
    });
    expect(sumSold).toBe(salesAgg._sum.soldQtyPacks);
    expect(sumIntended).toBeGreaterThan(0);
  });

  it("enforces idempotent import across Excel, Manual, and Simulated API (1 record)", async () => {
    const uniqueRef = `DISP-TEST-IDEMP-${Date.now()}`;
    const row = {
      externalRef: uniqueRef,
      poNumber: "PO-A-500",
      date: "2026-12-19",
      fromLocationCode: "DC-HYD-W",
      toLocationCode: "DEST-BLK-01",
      skuCodeOrAlias: "SF-BM-500",
      qtyPacks: 0,
    };

    const r1 = await runImportPipeline({
      sourceChannel: "EXCEL",
      docType: "DISPATCH",
      rows: [row],
      uploadedBy: "Test",
      actorRole: "ANALYST",
    });
    const r2 = await runImportPipeline({
      sourceChannel: "MANUAL",
      docType: "DISPATCH",
      rows: [row],
      uploadedBy: "Test",
      actorRole: "ANALYST",
    });
    const r3 = await runImportPipeline({
      sourceChannel: "API_SIMULATED",
      docType: "DISPATCH",
      rows: [row],
      uploadedBy: "Test",
      actorRole: "ADMIN",
    });

    expect(r1.acceptedRows).toBe(1);
    expect(r2.duplicateRows).toBe(1);
    expect(r3.duplicateRows).toBe(1);

    const count = await prisma.movement.count({ where: { externalRef: uniqueRef } });
    expect(count).toBe(1);

    // Clean up test movement + batches + audit events
    await prisma.auditEvent.deleteMany({ where: { entityId: { in: [r1.batchId, r2.batchId, r3.batchId] } } });
    await prisma.movement.deleteMany({ where: { externalRef: uniqueRef } });
    await prisma.importBatch.deleteMany({ where: { id: { in: [r1.batchId, r2.batchId, r3.batchId] } } });
  });

  it("records AuditEvent with afterJson on both successful and failed manual imports", async () => {
    const okRef = `DISP-AUDIT-OK-${Date.now()}`;
    const okRes = await runImportPipeline({
      sourceChannel: "MANUAL",
      docType: "DISPATCH",
      rows: [
        {
          externalRef: okRef,
          poNumber: "PO-A-500",
          date: "2026-12-19",
          fromLocationCode: "DC-HYD-W",
          toLocationCode: "DEST-BLK-01",
          skuCodeOrAlias: "SF-BM-500",
          qtyPacks: 10,
        },
      ],
      uploadedBy: "Ananya Rao",
      actorRole: "ADMIN",
    });
    expect(okRes.status).toBe("COMPLETED");
    expect(okRes.acceptedRows).toBe(1);

    const okAudit = await prisma.auditEvent.findFirst({
      where: { entityType: "IMPORT_BATCH", entityId: okRes.batchId },
    });
    expect(okAudit).not.toBeNull();
    expect(okAudit?.afterJson).toContain('"acceptedRows":1');

    const failRes = await runImportPipeline({
      sourceChannel: "MANUAL",
      docType: "DISPATCH",
      rows: [
        {
          externalRef: `DISP-AUDIT-FAIL-${Date.now()}`,
          date: "not-a-date",
          fromLocationCode: "DC-HYD-W",
          toLocationCode: "DEST-BLK-01",
          skuCodeOrAlias: "SF-BM-500",
          qtyPacks: 10,
        },
      ],
      uploadedBy: "Ananya Rao",
      actorRole: "ADMIN",
    });
    expect(failRes.status).toBe("FAILED");
    expect(failRes.errorRows).toBe(1);
    expect(failRes.rows[0].status).toBe("ERROR");

    const failAudit = await prisma.auditEvent.findFirst({
      where: { entityType: "IMPORT_BATCH", entityId: failRes.batchId },
    });
    expect(failAudit).not.toBeNull();
    expect(failAudit?.afterJson).toContain('"errorRows":1');

    await prisma.auditEvent.deleteMany({ where: { entityId: { in: [okRes.batchId, failRes.batchId] } } });
    await prisma.movement.deleteMany({ where: { externalRef: okRef } });
    await prisma.importBatch.deleteMany({ where: { id: { in: [okRes.batchId, failRes.batchId] } } });
  });

  it("creates append-only reversal entries without deleting original record and logs AuditEvent", async () => {
    const uniqueRef = `DISP-TEST-REV-${Date.now()}`;
    const res = await runImportPipeline({
      sourceChannel: "MANUAL",
      docType: "DISPATCH",
      rows: [
        {
          externalRef: uniqueRef,
          date: "2026-12-19",
          fromLocationCode: "DC-HYD-W",
          toLocationCode: "DEST-BLK-01",
          skuCodeOrAlias: "SF-BM-500",
          qtyPacks: 25,
        },
      ],
      uploadedBy: "Karthik Nair",
      actorRole: "ANALYST",
    });
    expect(res.acceptedRows).toBe(1);
    const origId = res.rows[0].resolvedEntityId!;

    const rev = await createMovementReversal({
      movementId: origId,
      reason: "Test data entry correction",
      actorName: "Karthik Nair",
      actorRole: "ANALYST",
    });

    expect(rev.isReversal).toBe(true);
    expect(rev.reversesId).toBe(origId);
    expect(rev.dispatchedQtyPacks).toBe(-25);

    const origStillExists = await prisma.movement.findUnique({ where: { id: origId } });
    expect(origStillExists).not.toBeNull();

    const audit = await prisma.auditEvent.findFirst({
      where: { entityType: "MOVEMENT", entityId: origId, action: "MOVEMENT_REVERSED" },
    });
    expect(audit).not.toBeNull();
    expect(audit?.reason).toBe("Test data entry correction");

    // Clean up test rows
    await prisma.movement.deleteMany({ where: { id: { in: [origId, rev.id] } } });
    await prisma.importBatch.deleteMany({ where: { id: res.batchId } });
  });

  it("enforces role permissions (Viewer read-only, Analyst write, Admin full)", () => {
    expect(canPerformAction("VIEWER", "WRITE")).toBe(false);
    expect(canPerformAction("VIEWER", "ADMIN")).toBe(false);
    expect(canPerformAction("ANALYST", "WRITE")).toBe(true);
    expect(canPerformAction("ANALYST", "ADMIN")).toBe(false);
    expect(canPerformAction("ADMIN", "ADMIN")).toBe(true);
  });
});
