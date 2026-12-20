import { NextResponse } from "next/server";
import { z } from "zod";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { runImportPipeline, type ImportDocType, type NormalizedImportRow } from "@/lib/import-pipeline";

const ManualEntrySchema = z.object({
  docType: z.enum(["DISPATCH", "SALE", "PAYMENT"]).optional().default("DISPATCH"),
  row: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot submit entries." }, { status: 403 });
  }

  try {
    const raw = await req.json();
    const parsed = ManualEntrySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid manual entry payload.", issues: parsed.error.issues }, { status: 400 });
    }

    const docType = parsed.data.docType as ImportDocType;
    const row = (parsed.data.row || raw) as NormalizedImportRow;

    const result = await runImportPipeline({
      sourceChannel: "MANUAL",
      docType,
      rows: [row],
      uploadedBy: user.name,
      actorRole: user.role,
      fileName: `manual-${docType.toLowerCase()}`,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Manual entry error:", err);
    return NextResponse.json({ error: "Failed to save manual entry." }, { status: 500 });
  }
}
