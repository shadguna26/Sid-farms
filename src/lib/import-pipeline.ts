import crypto from "crypto";
import { prisma } from "@/lib/db";
import { recomputeOrderLineRecon } from "@/lib/reconcile-sync";
import { VALID_REASON_CODES } from "@/lib/reconcile";

export type ImportChannel = "EXCEL" | "CSV" | "MANUAL" | "API_SIMULATED";
export type ImportDocType = "DISPATCH" | "SALE" | "PAYMENT";

export interface NormalizedImportRow {
  externalRef: string;
  poNumber?: string;
  date: string;
  partyCodeOrAlias?: string;
  skuCodeOrAlias?: string;
  fromLocationCode?: string;
  toLocationCode?: string;
  movementType?: string;
  qtyPacks?: number;
  amountPaise?: number;
  invoiceNumber?: string;
  mode?: string;
  reasonCode?: string;
  reasonQtyPacks?: number;
  notes?: string;
  vehicleRef?: string;
}

export interface ImportPipelineResult {
  batchId: string;
  status: "COMPLETED" | "DUPLICATE_FILE" | "PARTIAL" | "FAILED";
  totalRows: number;
  acceptedRows: number;
  duplicateRows: number;
  errorRows: number;
  reviewRows: number;
  rows: Array<{
    rowNumber: number;
    status: "ACCEPTED" | "DUPLICATE" | "ERROR" | "REVIEW";
    externalRef?: string;
    errorMessage?: string;
    resolvedEntityId?: string;
  }>;
}

export function sha256Hex(buffer: Buffer | string): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function computeNaturalKeyHash(docType: string, row: NormalizedImportRow): string {
  const canonical = JSON.stringify({
    docType: docType.toUpperCase(),
    externalRef: (row.externalRef || "").trim().toUpperCase(),
    date: (row.date || "").trim(),
    poNumber: (row.poNumber || "").trim().toUpperCase(),
    sku: (row.skuCodeOrAlias || "").trim().toUpperCase(),
    from: (row.fromLocationCode || "").trim().toUpperCase(),
    to: (row.toLocationCode || "").trim().toUpperCase(),
    party: (row.partyCodeOrAlias || "").trim().toUpperCase(),
  });
  return sha256Hex(canonical);
}

/**
 * Matches an OrderLine by natural business keys:
 * (partyId + destinationId + skuId + deliveryDate + optional poNumber).
 * Quantity is used ONLY to rank candidates if multiple exist, never as a key.
 * If multiple candidates remain tied, returns AMBIGUOUS so the row goes to REVIEW.
 */
async function matchOrderLine(opts: {
  poNumber?: string;
  partyId?: string | null;
  destinationId?: string | null;
  skuId?: string | null;
  deliveryDate?: string;
  qtyHint?: number;
}): Promise<{ status: "MATCHED"; orderLineId: string } | { status: "NONE" } | { status: "AMBIGUOUS"; count: number }> {
  if (opts.poNumber) {
    const byPo = await prisma.orderLine.findMany({
      where: {
        poNumber: opts.poNumber.trim(),
        ...(opts.skuId ? { skuId: opts.skuId } : {}),
      },
    });
    if (byPo.length === 1) return { status: "MATCHED", orderLineId: byPo[0].id };
    if (byPo.length > 1) {
      if (opts.qtyHint !== undefined) {
        const ranked = byPo.filter((ol) => ol.orderedQtyPacks === opts.qtyHint);
        if (ranked.length === 1) return { status: "MATCHED", orderLineId: ranked[0].id };
      }
      return { status: "AMBIGUOUS", count: byPo.length };
    }
  }

  if (opts.partyId && opts.destinationId && opts.skuId && opts.deliveryDate) {
    const byNatural = await prisma.orderLine.findMany({
      where: {
        partyId: opts.partyId,
        destinationId: opts.destinationId,
        skuId: opts.skuId,
        deliveryDate: opts.deliveryDate.trim(),
      },
    });
    if (byNatural.length === 1) return { status: "MATCHED", orderLineId: byNatural[0].id };
    if (byNatural.length > 1) {
      if (opts.qtyHint !== undefined) {
        const ranked = byNatural.filter((ol) => ol.orderedQtyPacks === opts.qtyHint);
        if (ranked.length === 1) return { status: "MATCHED", orderLineId: ranked[0].id };
      }
      return { status: "AMBIGUOUS", count: byNatural.length };
    }
  }

  return { status: "NONE" };
}

async function resolvePartyId(codeOrAlias?: string): Promise<string | null> {
  if (!codeOrAlias) return null;
  const trimmed = codeOrAlias.trim();
  const byCode = await prisma.party.findUnique({ where: { code: trimmed } });
  if (byCode) return byCode.id;
  const byAlias = await prisma.partyAlias.findUnique({ where: { alias: trimmed } });
  if (byAlias) return byAlias.partyId;
  const byName = await prisma.party.findFirst({ where: { name: trimmed } });
  return byName?.id ?? null;
}

async function resolveSkuId(codeOrAlias?: string): Promise<string | null> {
  if (!codeOrAlias) return null;
  const trimmed = codeOrAlias.trim();
  const byCode = await prisma.sku.findUnique({ where: { code: trimmed } });
  if (byCode) return byCode.id;
  const byAlias = await prisma.skuAlias.findUnique({ where: { alias: trimmed } });
  if (byAlias) return byAlias.skuId;
  return null;
}

async function resolveLocationId(code?: string): Promise<string | null> {
  if (!code) return null;
  const trimmed = code.trim();
  const byCode = await prisma.location.findUnique({ where: { code: trimmed } });
  if (byCode) return byCode.id;
  const byName = await prisma.location.findFirst({ where: { name: trimmed } });
  return byName?.id ?? null;
}

/**
 * SINGLE unified idempotent import pipeline used by:
 * - Excel/CSV Upload Centre
 * - Manual Entry forms
 * - Simulated API Connector (POST /api/connector/ingest)
 *
 * Key invariant: Same record arriving via Excel, Manual, or API uses the same
 * (sourceSystem: "HYBRID_UNIFIED", docType, externalRef) unique constraint so it
 * creates ONE record and records subsequent attempts as DUPLICATE.
 */
export async function runImportPipeline(opts: {
  sourceChannel: ImportChannel;
  docType: ImportDocType;
  rows: NormalizedImportRow[];
  uploadedBy: string;
  actorRole: string;
  fileName?: string;
  fileHash?: string;
}): Promise<ImportPipelineResult> {
  const { sourceChannel, docType, rows, uploadedBy, actorRole, fileName, fileHash } = opts;

  // Duplicate file check via SHA-256
  if (fileHash) {
    const existingBatch = await prisma.importBatch.findFirst({
      where: { fileHash, status: { in: ["COMPLETED", "PARTIAL"] } },
    });
    if (existingBatch) {
      const dupBatch = await prisma.importBatch.create({
        data: {
          sourceChannel,
          docType,
          fileName,
          fileHash,
          totalRows: rows.length,
          acceptedRows: 0,
          duplicateRows: rows.length,
          errorRows: 0,
          reviewRows: 0,
          status: "DUPLICATE_FILE",
          uploadedBy,
        },
      });
      await prisma.auditEvent.create({
        data: {
          entityType: "IMPORT_BATCH",
          entityId: dupBatch.id,
          action: "DUPLICATE_FILE_REJECTED",
          actorName: uploadedBy,
          actorRole,
          detailsJson: JSON.stringify({ fileName, fileHash, originalBatchId: existingBatch.id }),
        },
      });
      return {
        batchId: dupBatch.id,
        status: "DUPLICATE_FILE",
        totalRows: rows.length,
        acceptedRows: 0,
        duplicateRows: rows.length,
        errorRows: 0,
        reviewRows: 0,
        rows: rows.map((r, i) => ({
          rowNumber: i + 1,
          status: "DUPLICATE",
          externalRef: r.externalRef,
          errorMessage: `Duplicate file (matches batch ${existingBatch.id} SHA-256).`,
        })),
      };
    }
  }

  const batch = await prisma.importBatch.create({
    data: {
      sourceChannel,
      docType,
      fileName,
      fileHash,
      totalRows: rows.length,
      status: "COMPLETED",
      uploadedBy,
    },
  });

  let acceptedRows = 0;
  let duplicateRows = 0;
  let errorRows = 0;
  let reviewRows = 0;
  const affectedOrderLineIds = new Set<string>();
  const rowResults: ImportPipelineResult["rows"] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNumber = i + 1;
    const externalRef = (row.externalRef || "").trim();

    if (!externalRef) {
      errorRows++;
      const msg = "Missing externalRef (required for idempotency).";
      await prisma.importRow.create({
        data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg },
      });
      rowResults.push({ rowNumber, status: "ERROR", errorMessage: msg });
      continue;
    }

    if (!row.date || !/^\d{4}-\d{2}-\d{2}$/.test(row.date.trim())) {
      errorRows++;
      const msg = `Invalid date "${row.date}" (expected YYYY-MM-DD).`;
      await prisma.importRow.create({
        data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg, externalRef },
      });
      rowResults.push({ rowNumber, status: "ERROR", externalRef, errorMessage: msg });
      continue;
    }

    try {
      if (docType === "DISPATCH") {
        // Idempotency check across ALL channels
        const existing = await prisma.movement.findFirst({
          where: { docType: "DISPATCH", externalRef },
        });
        if (existing) {
          duplicateRows++;
          const msg = `Idempotent match: dispatch "${externalRef}" already exists (source: ${existing.sourceSystem}).`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "DUPLICATE", errorMessage: msg, resolvedEntityId: existing.id, externalRef },
          });
          rowResults.push({ rowNumber, status: "DUPLICATE", externalRef, errorMessage: msg, resolvedEntityId: existing.id });
          continue;
        }

        const skuId = await resolveSkuId(row.skuCodeOrAlias);
        const fromId = await resolveLocationId(row.fromLocationCode || "DC-HYD-W");
        const toId = await resolveLocationId(row.toLocationCode);
        if (!skuId || !fromId || !toId) {
          errorRows++;
          const msg = `Unresolved master reference (sku=${row.skuCodeOrAlias}, from=${row.fromLocationCode}, to=${row.toLocationCode}).`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg, externalRef },
          });
          rowResults.push({ rowNumber, status: "ERROR", externalRef, errorMessage: msg });
          continue;
        }

        const qty = Number(row.qtyPacks);
        if (!Number.isInteger(qty) || qty < 0) {
          errorRows++;
          const msg = `Invalid qtyPacks "${row.qtyPacks}" (must be non-negative integer).`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg, externalRef },
          });
          rowResults.push({ rowNumber, status: "ERROR", externalRef, errorMessage: msg });
          continue;
        }

        // OrderLine match (never silently match ambiguous rows!)
        let orderLineId: string | null = null;
        const matchRes = await matchOrderLine({
          poNumber: row.poNumber,
          destinationId: toId,
          skuId,
          deliveryDate: row.date,
          qtyHint: qty,
        });
        if (matchRes.status === "MATCHED") {
          orderLineId = matchRes.orderLineId;
        } else if (matchRes.status === "AMBIGUOUS") {
          reviewRows++;
          const msg = `Ambiguous match (${matchRes.count} order lines) for PO "${row.poNumber || ""}" — sent to review queue.`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "REVIEW", errorMessage: msg, externalRef },
          });
          rowResults.push({ rowNumber, status: "REVIEW", externalRef, errorMessage: msg });
          continue;
        }

        const fromLoc = await prisma.location.findUnique({ where: { id: fromId } });
        const toLoc = await prisma.location.findUnique({ where: { id: toId } });
        // Enforce movementType rule: own -> own is INTERNAL_TRANSFER
        let movementType = row.movementType || "OUTWARD_DELIVERY";
        if (fromLoc && toLoc && !fromLoc.isExternal && !toLoc.isExternal && movementType !== "RETURN") {
          movementType = "INTERNAL_TRANSFER";
        }

        const created = await prisma.movement.create({
          data: {
            movementType,
            fromLocationId: fromId,
            toLocationId: toId,
            skuId,
            orderLineId,
            plannedQtyPacks: qty,
            dispatchedQtyPacks: qty,
            movementDate: row.date.trim(),
            reasonCode: row.reasonCode && VALID_REASON_CODES.has(row.reasonCode) ? row.reasonCode : null,
            sourceSystem: sourceChannel === "API_SIMULATED" ? "API_SIMULATED" : sourceChannel,
            docType: "DISPATCH",
            externalRef,
            batchId: batch.id,
            vehicleRef: row.vehicleRef || null,
            notes: row.notes || null,
          },
        });

        if (orderLineId) {
          await prisma.evidence.create({
            data: {
              orderLineId,
              entityType: "MOVEMENT",
              entityId: created.id,
              boundary: movementType === "RETURN" ? "RETURN" : "DISPATCH",
              qtyPacks: row.reasonQtyPacks ?? qty,
              reasonCode: row.reasonCode && VALID_REASON_CODES.has(row.reasonCode) ? row.reasonCode : null,
              summary: `${sourceChannel} ${movementType}: ${qty} packs (${externalRef})`,
              sourceRef: externalRef,
            },
          });
          affectedOrderLineIds.add(orderLineId);
        }

        acceptedRows++;
        await prisma.importRow.create({
          data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ACCEPTED", resolvedEntityId: created.id, externalRef },
        });
        rowResults.push({ rowNumber, status: "ACCEPTED", externalRef, resolvedEntityId: created.id });
      } else if (docType === "SALE") {
        const existing = await prisma.sale.findFirst({ where: { docType: "SALE", externalRef } });
        if (existing) {
          duplicateRows++;
          const msg = `Idempotent match: sale "${externalRef}" already exists.`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "DUPLICATE", errorMessage: msg, resolvedEntityId: existing.id, externalRef },
          });
          rowResults.push({ rowNumber, status: "DUPLICATE", externalRef, errorMessage: msg, resolvedEntityId: existing.id });
          continue;
        }

        const partyId = await resolvePartyId(row.partyCodeOrAlias);
        const skuId = await resolveSkuId(row.skuCodeOrAlias);
        const destId = await resolveLocationId(row.toLocationCode);
        if (!partyId || !skuId || !destId) {
          errorRows++;
          const msg = `Unresolved master reference (party=${row.partyCodeOrAlias}, sku=${row.skuCodeOrAlias}, dest=${row.toLocationCode}).`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg, externalRef },
          });
          rowResults.push({ rowNumber, status: "ERROR", externalRef, errorMessage: msg });
          continue;
        }

        const qty = Number(row.qtyPacks);
        if (!Number.isInteger(qty) || qty < 0) {
          errorRows++;
          const msg = `Invalid soldQtyPacks "${row.qtyPacks}".`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg, externalRef },
          });
          rowResults.push({ rowNumber, status: "ERROR", externalRef, errorMessage: msg });
          continue;
        }

        let orderLineId: string | null = null;
        const saleMatch = await matchOrderLine({
          poNumber: row.poNumber,
          partyId,
          destinationId: destId,
          skuId,
          deliveryDate: row.date,
          qtyHint: qty,
        });
        if (saleMatch.status === "MATCHED") {
          orderLineId = saleMatch.orderLineId;
        } else if (saleMatch.status === "AMBIGUOUS") {
          reviewRows++;
          const msg = `Ambiguous match (${saleMatch.count} order lines) — sent to review queue.`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "REVIEW", errorMessage: msg, externalRef },
          });
          rowResults.push({ rowNumber, status: "REVIEW", externalRef, errorMessage: msg });
          continue;
        }

        const created = await prisma.sale.create({
          data: {
            orderLineId,
            partyId,
            destinationId: destId,
            skuId,
            soldQtyPacks: qty,
            saleDate: row.date.trim(),
            reasonCode: row.reasonCode && VALID_REASON_CODES.has(row.reasonCode) ? row.reasonCode : null,
            sourceSystem: sourceChannel,
            docType: "SALE",
            externalRef,
            batchId: batch.id,
            notes: row.notes || null,
          },
        });
        if (orderLineId) {
          await prisma.evidence.create({
            data: {
              orderLineId,
              entityType: "SALE",
              entityId: created.id,
              boundary: "SALES",
              qtyPacks: row.reasonQtyPacks ?? qty,
              reasonCode: row.reasonCode && VALID_REASON_CODES.has(row.reasonCode) ? row.reasonCode : null,
              summary: `${sourceChannel} SALE: ${qty} packs (${externalRef})`,
              sourceRef: externalRef,
            },
          });
          affectedOrderLineIds.add(orderLineId);
        }
        acceptedRows++;
        await prisma.importRow.create({
          data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ACCEPTED", resolvedEntityId: created.id, externalRef },
        });
        rowResults.push({ rowNumber, status: "ACCEPTED", externalRef, resolvedEntityId: created.id });
      } else if (docType === "PAYMENT") {
        const existing = await prisma.payment.findFirst({ where: { docType: "PAYMENT", externalRef } });
        if (existing) {
          duplicateRows++;
          const msg = `Idempotent match: payment "${externalRef}" already exists.`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "DUPLICATE", errorMessage: msg, resolvedEntityId: existing.id, externalRef },
          });
          rowResults.push({ rowNumber, status: "DUPLICATE", externalRef, errorMessage: msg, resolvedEntityId: existing.id });
          continue;
        }

        const partyId = await resolvePartyId(row.partyCodeOrAlias);
        const amountPaise = Number(row.amountPaise);
        if (!partyId || !Number.isInteger(amountPaise) || amountPaise <= 0) {
          errorRows++;
          const msg = `Invalid party (${row.partyCodeOrAlias}) or amountPaise (${row.amountPaise}).`;
          await prisma.importRow.create({
            data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg, externalRef },
          });
          rowResults.push({ rowNumber, status: "ERROR", externalRef, errorMessage: msg });
          continue;
        }

        const created = await prisma.payment.create({
          data: {
            paymentRef: externalRef,
            partyId,
            paymentDate: row.date.trim(),
            amountPaise,
            mode: row.mode || "NEFT",
            sourceSystem: sourceChannel,
            docType: "PAYMENT",
            externalRef,
            batchId: batch.id,
            notes: row.notes || null,
          },
        });

        if (row.invoiceNumber) {
          const inv = await prisma.invoice.findUnique({ where: { invoiceNumber: row.invoiceNumber.trim() } });
          if (inv) {
            await prisma.paymentAllocation.create({
              data: { paymentId: created.id, invoiceId: inv.id, allocatedPaise: amountPaise },
            });
            if (inv.orderLineId) affectedOrderLineIds.add(inv.orderLineId);
          }
        }

        acceptedRows++;
        await prisma.importRow.create({
          data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ACCEPTED", resolvedEntityId: created.id, externalRef },
        });
        rowResults.push({ rowNumber, status: "ACCEPTED", externalRef, resolvedEntityId: created.id });
      }
    } catch (err) {
      errorRows++;
      const msg = err instanceof Error ? err.message : "Unexpected import error.";
      await prisma.importRow.create({
        data: { batchId: batch.id, rowNumber, rawJson: JSON.stringify(row), status: "ERROR", errorMessage: msg, externalRef },
      });
      rowResults.push({ rowNumber, status: "ERROR", externalRef, errorMessage: msg });
    }
  }

  for (const olId of affectedOrderLineIds) {
    await recomputeOrderLineRecon(olId);
  }

  const finalStatus =
    errorRows === rows.length && rows.length > 0
      ? "FAILED"
      : errorRows > 0 || reviewRows > 0
      ? "PARTIAL"
      : "COMPLETED";

  await prisma.importBatch.update({
    where: { id: batch.id },
    data: { acceptedRows, duplicateRows, errorRows, reviewRows, status: finalStatus },
  });

  await prisma.auditEvent.create({
    data: {
      entityType: "IMPORT_BATCH",
      entityId: batch.id,
      action: `${sourceChannel}_${docType}_IMPORT`,
      actorName: uploadedBy,
      actorRole,
      afterJson: JSON.stringify({ totalRows: rows.length, acceptedRows, duplicateRows, errorRows, reviewRows }),
      detailsJson: JSON.stringify({ totalRows: rows.length, acceptedRows, duplicateRows, errorRows, reviewRows }),
    },
  });

  return {
    batchId: batch.id,
    status: finalStatus,
    totalRows: rows.length,
    acceptedRows,
    duplicateRows,
    errorRows,
    reviewRows,
    rows: rowResults,
  };
}
