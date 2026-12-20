import { NextResponse } from "next/server";
import { z } from "zod";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { prisma } from "@/lib/db";

const ComplaintSchema = z.object({
  orderLineId: z.string().optional(),
  invoiceId: z.string().optional(),
  movementId: z.string().optional(),
  partyId: z.string().optional(),
  subject: z.string().min(2),
  channel: z.enum(["EMAIL", "PORTAL_UPLOAD", "PHONE"]).default("EMAIL"),
  senderEmail: z.string().optional(),
  reportedShortagePacks: z.number().int().min(0).default(0),
  description: z.string().min(3),
  evidenceRef: z.string().optional(),
});

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const orderLineId = searchParams.get("orderLineId") || undefined;

  const complaints = await prisma.customerComplaint.findMany({
    where: orderLineId ? { orderLineId } : undefined,
    include: {
      orderLine: { select: { poNumber: true, transactionRef: true } },
      invoice: { select: { invoiceNumber: true } },
      movement: { select: { externalRef: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ complaints });
}

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot log complaints." }, { status: 403 });
  }

  const parsed = ComplaintSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid complaint payload.", issues: parsed.error.issues }, { status: 400 });
  }

  const d = parsed.data;
  let partyId = d.partyId;
  let transactionRef: string | null = null;
  let invoiceId = d.invoiceId || null;
  let movementId = d.movementId || null;

  if (d.orderLineId) {
    const ol = await prisma.orderLine.findUnique({
      where: { id: d.orderLineId },
      include: { invoices: true, movements: true },
    });
    if (!ol) return NextResponse.json({ error: "Order line not found." }, { status: 404 });
    partyId = ol.partyId;
    transactionRef = ol.transactionRef || ol.poNumber;
    if (!invoiceId && ol.invoices[0]) invoiceId = ol.invoices[0].id;
    if (!movementId) {
      const m = ol.movements.find((x) => x.movementType === "OUTWARD_DELIVERY");
      if (m) movementId = m.id;
    }
  }

  if (!partyId) {
    return NextResponse.json({ error: "Provide orderLineId or partyId." }, { status: 400 });
  }

  const complaint = await prisma.customerComplaint.create({
    data: {
      orderLineId: d.orderLineId || null,
      invoiceId,
      movementId,
      partyId,
      subject: d.subject.trim(),
      channel: d.channel,
      senderEmail: d.senderEmail?.trim() || null,
      reportedShortagePacks: d.reportedShortagePacks,
      description: d.description.trim(),
      evidenceRef: d.evidenceRef?.trim() || null,
      status: d.orderLineId ? "LINKED" : "OPEN",
      transactionRef,
      createdBy: user.name,
    },
  });

  if (d.orderLineId) {
    await prisma.evidence.create({
      data: {
        orderLineId: d.orderLineId,
        entityType: "CUSTOMER_COMPLAINT",
        entityId: complaint.id,
        boundary: "RECEIVER",
        qtyPacks: d.reportedShortagePacks,
        summary: `Customer complaint (${d.channel}): ${d.subject}`,
        sourceRef: d.evidenceRef || complaint.id,
      },
    });
  }

  await prisma.auditEvent.create({
    data: {
      entityType: "CUSTOMER_COMPLAINT",
      entityId: complaint.id,
      action: "COMPLAINT_LOGGED",
      actorName: user.name,
      actorRole: user.role,
      afterJson: JSON.stringify({
        orderLineId: d.orderLineId || null,
        invoiceId,
        movementId,
        reportedShortagePacks: d.reportedShortagePacks,
      }),
    },
  });

  return NextResponse.json({ complaint });
}
