import { NextResponse } from "next/server";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resetAndSeedDatabase } from "@/lib/seed-service";

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  if (process.env.DEMO_MODE !== "true") {
    return NextResponse.json({ error: "Demo reset is disabled (DEMO_MODE is not true)." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "ADMIN")) {
    return NextResponse.json({ error: "Forbidden: Admin role required." }, { status: 403 });
  }

  const res = await resetAndSeedDatabase(prisma);
  return NextResponse.json({ ok: true, ...res });
}
