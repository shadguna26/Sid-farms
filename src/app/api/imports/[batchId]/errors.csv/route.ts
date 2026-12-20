import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toCsv } from "@/lib/format";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { batchId } = await params;
  const rows = await prisma.importRow.findMany({
    where: { batchId, status: { not: "ACCEPTED" } },
    orderBy: { rowNumber: "asc" },
  });

  const csv = toCsv(
    ["rowNumber", "status", "externalRef", "errorMessage", "rawJson"],
    rows.map((r) => ({
      rowNumber: r.rowNumber,
      status: r.status,
      externalRef: r.externalRef || "",
      errorMessage: r.errorMessage || "",
      rawJson: r.rawJson,
    }))
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="batch_${batchId}_errors.csv"`,
    },
  });
}
