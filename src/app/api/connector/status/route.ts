import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [recentBatches, auditEvents] = await Promise.all([
    prisma.importBatch.findMany({
      where: { sourceChannel: "API_SIMULATED" },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { rows: { take: 50, orderBy: { rowNumber: "asc" } } },
    }),
    prisma.auditEvent.findMany({
      where: { entityType: "IMPORT_BATCH" },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return NextResponse.json({
    status: "SIMULATED_READY",
    mode: "SIMULATED",
    endpoint: "/api/connector/ingest",
    authHeader: "x-api-key",
    disclaimer:
      "This connector is a local simulated HTTP endpoint for prototype demonstration. It does NOT connect to live ERPNext, OMS, or bank APIs.",
    recentBatches,
    auditEvents,
  });
}
