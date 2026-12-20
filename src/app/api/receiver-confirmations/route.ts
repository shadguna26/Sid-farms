import { NextResponse } from "next/server";
import { z } from "zod";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recomputeOrderLineRecon } from "@/lib/reconcile-sync";

const ReceiverConfirmationSchema = z.object({
  orderLineId: z.string().min(1),
  invoiceId: z.string().optional(),
  movementId: z.string().optional(),
  receivedQtyPacks: z.number().int().min(0),
  confirmedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceChannel: z.enum(["MANUAL", "EMAIL_LOG", "CSV", "API_SIMULATED"]).default("MANUAL"),
  externalRef: z.string().min(1),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const orderLineId = searchParams.get("orderLineId") || undefined;

  const confirmations = await prisma.receiverConfirmation.findMany({
    where: orderLineId ? { orderLineId } : undefined,
    include: {
      orderLine: { include: { party: true, sku: true, destination: true } },
      invoice: { select: { invoiceNumber: true, invoicedQtyPacks: true } },
      movement: { select: { externalRef: true, dispatchedQtyPacks: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ confirmations });
}

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot record confirmations." }, { status: 403 });
  }

  const parsed = ReceiverConfirmationSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid confirmation payload.", issues: parsed.error.issues }, { status: 400 });
  }

  const data = parsed.data;
  const ol = await prisma.orderLine.findUnique({
    where: { id: data.orderLineId },
    include: { movements: true, invoices: true },
  });
  if (!ol) return NextResponse.json({ error: "Order line not found." }, { status: 404 });

  // Idempotency check on (sourceChannel, externalRef)
  const existing = await prisma.receiverConfirmation.findUnique({
    where: {
      sourceChannel_externalRef: {
        sourceChannel: data.sourceChannel,
        externalRef: data.externalRef.trim(),
      },
    },
  });
  if (existing) {
    return NextResponse.json({ duplicate: true, confirmation: existing });
  }

  const dispatchedTotal = ol.movements
    .filter((m) => m.movementType === "OUTWARD_DELIVERY")
    .reduce((sum, m) => sum + m.dispatchedQtyPacks, 0);

  const acknowledgementStatus =
    data.receivedQtyPacks < dispatchedTotal
      ? "SHORTAGE_REPORTED"
      : data.receivedQtyPacks > dispatchedTotal
      ? "EXCESS_REPORTED"
      : "CONFIRMED";

  const confirmation = await prisma.receiverConfirmation.create({
    data: {
      orderLineId: ol.id,
      invoiceId: data.invoiceId || ol.invoices[0]?.id || null,
      movementId: data.movementId || ol.movements.find((m) => m.movementType === "OUTWARD_DELIVERY")?.id || null,
      partyId: ol.partyId,
      receivedQtyPacks: data.receivedQtyPacks,
      acknowledgementStatus,
      confirmedDate: data.confirmedDate,
      confirmedBy: user.name,
      transactionRef: ol.transactionRef || ol.poNumber,
      sourceChannel: data.sourceChannel,
      externalRef: data.externalRef.trim(),
      notes: data.notes?.trim() || null,
    },
  });

  await prisma.evidence.create({
    data: {
      orderLineId: ol.id,
      entityType: "RECEIVER_CONFIRMATION",
      entityId: confirmation.id,
      boundary: "RECEIVER",
      qtyPacks: data.receivedQtyPacks,
      summary: `Receiver confirmation (${data.sourceChannel}): ${data.receivedQtyPacks} packs received (${acknowledgementStatus})`,
      sourceRef: confirmation.externalRef,
    },
  });

  await prisma.auditEvent.create({
    data: {
      entityType: "RECEIVER_CONFIRMATION",
      entityId: confirmation.id,
      action: "RECEIVER_CONFIRMATION_RECORDED",
      actorName: user.name,
      actorRole: user.role,
      afterJson: JSON.stringify({
        orderLineId: ol.id,
        receivedQtyPacks: data.receivedQtyPacks,
        acknowledgementStatus,
      }),
    },
  });

  const recon = await recomputeOrderLineRecon(ol.id);
  return NextResponse.json({ duplicate: false, confirmation, recon });
}
