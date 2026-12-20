import { prisma } from "@/lib/db";
import { recomputeOrderLineRecon } from "@/lib/reconcile-sync";

export async function createMovementReversal(opts: {
  movementId: string;
  reason: string;
  actorName: string;
  actorRole: string;
}) {
  const orig = await prisma.movement.findUnique({ where: { id: opts.movementId } });
  if (!orig) throw new Error("Movement not found.");
  if (orig.isReversal) throw new Error("Cannot reverse a reversal entry.");

  const existingRev = await prisma.movement.findFirst({ where: { reversesId: orig.id } });
  if (existingRev) throw new Error("Movement has already been reversed.");

  const rev = await prisma.movement.create({
    data: {
      movementType: orig.movementType,
      fromLocationId: orig.toLocationId,
      toLocationId: orig.fromLocationId,
      skuId: orig.skuId,
      orderLineId: orig.orderLineId,
      plannedQtyPacks: -orig.plannedQtyPacks,
      dispatchedQtyPacks: -orig.dispatchedQtyPacks,
      movementDate: orig.movementDate,
      reasonCode: orig.reasonCode,
      sourceSystem: "REVERSAL",
      docType: orig.docType,
      externalRef: `REV-${orig.externalRef}`,
      isReversal: true,
      reversesId: orig.id,
      notes: `Reversal of ${orig.externalRef}: ${opts.reason}`,
    },
  });

  await prisma.auditEvent.create({
    data: {
      entityType: "MOVEMENT",
      entityId: orig.id,
      action: "MOVEMENT_REVERSED",
      actorName: opts.actorName,
      actorRole: opts.actorRole,
      reason: opts.reason,
      beforeJson: JSON.stringify({ id: orig.id, dispatchedQtyPacks: orig.dispatchedQtyPacks }),
      afterJson: JSON.stringify({ reversalId: rev.id, dispatchedQtyPacks: rev.dispatchedQtyPacks }),
    },
  });

  if (orig.orderLineId) {
    await recomputeOrderLineRecon(orig.orderLineId);
  }

  return rev;
}

export async function createSaleReversal(opts: {
  saleId: string;
  reason: string;
  actorName: string;
  actorRole: string;
}) {
  const orig = await prisma.sale.findUnique({ where: { id: opts.saleId } });
  if (!orig) throw new Error("Sale not found.");
  if (orig.isReversal) throw new Error("Cannot reverse a reversal entry.");

  const existingRev = await prisma.sale.findFirst({ where: { reversesId: orig.id } });
  if (existingRev) throw new Error("Sale has already been reversed.");

  const rev = await prisma.sale.create({
    data: {
      orderLineId: orig.orderLineId,
      partyId: orig.partyId,
      destinationId: orig.destinationId,
      skuId: orig.skuId,
      soldQtyPacks: -orig.soldQtyPacks,
      saleDate: orig.saleDate,
      reasonCode: orig.reasonCode,
      sourceSystem: "REVERSAL",
      docType: orig.docType,
      externalRef: `REV-${orig.externalRef}`,
      isReversal: true,
      reversesId: orig.id,
      notes: `Reversal of ${orig.externalRef}: ${opts.reason}`,
    },
  });

  await prisma.auditEvent.create({
    data: {
      entityType: "SALE",
      entityId: orig.id,
      action: "SALE_REVERSED",
      actorName: opts.actorName,
      actorRole: opts.actorRole,
      reason: opts.reason,
      beforeJson: JSON.stringify({ id: orig.id, soldQtyPacks: orig.soldQtyPacks }),
      afterJson: JSON.stringify({ reversalId: rev.id, soldQtyPacks: rev.soldQtyPacks }),
    },
  });

  if (orig.orderLineId) {
    await recomputeOrderLineRecon(orig.orderLineId);
  }

  return rev;
}
