import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buildDonutSeries, STATUS_COLORS } from "@/lib/donut";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;

  const [exceptions, allExceptions] = await Promise.all([
    prisma.exception.findMany({
      where: status ? { status } : undefined,
      include: {
        orderLine: {
          include: { party: true, sku: true, destination: true },
        },
        comments: { orderBy: { createdAt: "asc" } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    prisma.exception.findMany({ select: { status: true } }),
  ]);

  let openCount = 0;
  let inProgressCount = 0;
  let resolvedCount = 0;
  for (const e of allExceptions) {
    if (e.status === "OPEN" || e.status === "REOPENED") openCount++;
    else if (e.status === "IN_REVIEW") inProgressCount++;
    else if (e.status === "RESOLVED") resolvedCount++;
  }

  const issuesByProgressDonut = buildDonutSeries([
    { key: "OPEN", label: "Open", value: openCount, color: STATUS_COLORS.OPEN },
    { key: "IN_REVIEW", label: "In progress", value: inProgressCount, color: STATUS_COLORS.IN_PROGRESS },
    { key: "RESOLVED", label: "Resolved", value: resolvedCount, color: STATUS_COLORS.RESOLVED },
  ]);

  return NextResponse.json({ exceptions, issuesByProgressDonut });
}
