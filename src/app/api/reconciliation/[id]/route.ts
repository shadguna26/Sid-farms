import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const orderLine = await prisma.orderLine.findUnique({
    where: { id },
    include: {
      party: true,
      destination: true,
      sku: true,
      planVersions: { orderBy: { versionNumber: "asc" } },
      movements: {
        include: { fromLocation: true, toLocation: true, sku: true },
        orderBy: { movementDate: "asc" },
      },
      sales: { orderBy: { saleDate: "asc" } },
      invoices: {
        include: {
          movement: { select: { id: true, externalRef: true, dispatchedQtyPacks: true } },
          adjustments: true,
          allocations: { include: { payment: true } },
        },
        orderBy: { invoiceDate: "asc" },
      },
      confirmations: { orderBy: { createdAt: "asc" } },
      complaints: { orderBy: { createdAt: "desc" } },
      evidence: { orderBy: { createdAt: "asc" } },
      reconResult: true,
      exceptions: {
        include: { comments: { orderBy: { createdAt: "asc" } } },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!orderLine) {
    return NextResponse.json({ error: "Order line not found." }, { status: 404 });
  }

  return NextResponse.json({ orderLine });
}
