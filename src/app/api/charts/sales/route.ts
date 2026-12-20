import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildDonutSeries, CATEGORICAL_COLORS } from "@/lib/donut";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const channel = searchParams.get("channel") || undefined;

  const sales = await prisma.sale.findMany({
    include: {
      party: true,
      sku: true,
      destination: true,
    },
    orderBy: { saleDate: "desc" },
  });

  const channelTotals = new Map<string, number>();
  for (const s of sales) {
    const ch = s.party.type === "THIRD_PARTY" ? "THIRD_PARTY" : s.party.type;
    channelTotals.set(ch, (channelTotals.get(ch) || 0) + s.soldQtyPacks);
  }

  const labelMap: Record<string, string> = {
    B2B: "B2B",
    D2C: "D2C",
    AGENT: "Agent",
    RETAIL: "Retail",
    THIRD_PARTY: "Third party",
  };

  const salesByChannelDonut = buildDonutSeries(
    Array.from(channelTotals.entries()).map(([key, value], idx) => ({
      key,
      label: labelMap[key] || key,
      value,
      color: CATEGORICAL_COLORS[idx % CATEGORICAL_COLORS.length],
    }))
  );

  const filteredSales = channel
    ? sales.filter((s) => s.party.type === channel)
    : sales;

  return NextResponse.json({ salesByChannelDonut, sales: filteredSales });
}
