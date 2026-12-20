import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [locations, parties, skus, partyAliases, skuAliases, reasonCodes] = await Promise.all([
    prisma.location.findMany({ orderBy: [{ isExternal: "asc" }, { code: "asc" }] }),
    prisma.party.findMany({ orderBy: { code: "asc" } }),
    prisma.sku.findMany({ orderBy: { code: "asc" } }),
    prisma.partyAlias.findMany({ include: { party: { select: { code: true, name: true } } }, orderBy: { alias: "asc" } }),
    prisma.skuAlias.findMany({ include: { sku: { select: { code: true, name: true } } }, orderBy: { alias: "asc" } }),
    prisma.reasonCode.findMany({ orderBy: { code: "asc" } }),
  ]);

  return NextResponse.json({ locations, parties, skus, partyAliases, skuAliases, reasonCodes });
}
