import { NextResponse } from "next/server";
import { z } from "zod";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { prisma } from "@/lib/db";

const UpdateSettingSchema = z.object({
  key: z.enum([
    "sale_basis",
    "invoice_basis",
    "plan_cutoff",
    "payment_grain",
    "price_basis",
    "order_close_time",
    "delivery_basis",
  ]),
  value: z.string().min(1),
  reason: z.string().optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const settings = await prisma.setting.findMany({ orderBy: { key: "asc" } });
  return NextResponse.json({ settings });
}

export async function PATCH(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "ADMIN")) {
    return NextResponse.json({ error: "Forbidden: Admin role required to change settings." }, { status: 403 });
  }

  const parsed = UpdateSettingSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid setting payload.", issues: parsed.error.issues }, { status: 400 });
  }

  const { key, value, reason } = parsed.data;
  const before = await prisma.setting.findUnique({ where: { key } });
  const updated = await prisma.setting.upsert({
    where: { key },
    create: { key, value, description: key, updatedBy: user.name },
    update: { value, updatedBy: user.name },
  });

  await prisma.auditEvent.create({
    data: {
      entityType: "SETTING",
      entityId: updated.id,
      action: "SETTING_UPDATED",
      actorName: user.name,
      actorRole: user.role,
      reason: reason || "Admin updated setting",
      beforeJson: JSON.stringify(before ? { key: before.key, value: before.value } : null),
      afterJson: JSON.stringify({ key: updated.key, value: updated.value }),
    },
  });

  return NextResponse.json({ setting: updated });
}
