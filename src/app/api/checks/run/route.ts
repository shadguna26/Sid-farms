import { NextResponse } from "next/server";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { recomputeAllRecon, recomputeOrderLineRecon } from "@/lib/reconcile-sync";

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot run checks." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  if (body?.orderLineId) {
    const result = await recomputeOrderLineRecon(String(body.orderLineId));
    return NextResponse.json({ count: result ? 1 : 0, result });
  }

  const results = await recomputeAllRecon();
  return NextResponse.json({ count: results.length });
}
