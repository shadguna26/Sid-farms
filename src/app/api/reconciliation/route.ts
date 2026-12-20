import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || undefined;
  const partyId = searchParams.get("partyId") || undefined;
  const skuId = searchParams.get("skuId") || undefined;
  const qtyStatus = searchParams.get("qtyStatus") || undefined;
  const salesStatus = searchParams.get("salesStatus") || undefined;
  const paymentStatus = searchParams.get("paymentStatus") || undefined;
  const q = searchParams.get("q")?.trim().toLowerCase() || undefined;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: Record<string, any> = {};
  if (date) where.deliveryDate = date;
  if (partyId) where.partyId = partyId;
  if (skuId) where.skuId = skuId;

  const orderLines = await prisma.orderLine.findMany({
    where,
    include: {
      party: true,
      destination: true,
      sku: true,
      reconResult: true,
      exceptions: { select: { id: true, status: true, category: true } },
    },
    orderBy: [{ deliveryDate: "desc" }, { poNumber: "asc" }],
  });

  const filtered = orderLines.filter((ol) => {
    const r = ol.reconResult;
    if (qtyStatus && r?.qtyStatus !== qtyStatus) return false;
    if (salesStatus && r?.salesStatus !== salesStatus) return false;
    if (paymentStatus && r?.paymentStatus !== paymentStatus) return false;
    if (q) {
      const hay = `${ol.poNumber} ${ol.party.name} ${ol.destination.name} ${ol.sku.code} ${ol.sku.name} ${ol.scenarioTag || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({ rows: filtered });
}
