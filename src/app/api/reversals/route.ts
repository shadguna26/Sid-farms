import { NextResponse } from "next/server";
import { z } from "zod";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { createMovementReversal, createSaleReversal } from "@/lib/reversal-service";

const ReversalSchema = z.object({
  entityType: z.enum(["MOVEMENT", "SALE"]),
  entityId: z.string().min(1),
  reason: z.string().min(3),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot create reversals." }, { status: 403 });
  }

  const parsed = ReversalSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reversal request.", issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const { entityType, entityId, reason } = parsed.data;
    const reversal =
      entityType === "MOVEMENT"
        ? await createMovementReversal({ movementId: entityId, reason, actorName: user.name, actorRole: user.role })
        : await createSaleReversal({ saleId: entityId, reason, actorName: user.name, actorRole: user.role });

    return NextResponse.json({ reversal });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Reversal failed.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
