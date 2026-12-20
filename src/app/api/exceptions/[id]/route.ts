import { NextResponse } from "next/server";
import { z } from "zod";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import { prisma } from "@/lib/db";

const PatchExceptionSchema = z.object({
  assignedTo: z.string().optional(),
  status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "REOPENED"]).optional(),
  resolution: z.string().optional(),
});

const CommentSchema = z.object({
  body: z.string().min(1),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot modify exceptions." }, { status: 403 });
  }

  const { id } = await params;
  const parsed = PatchExceptionSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload.", issues: parsed.error.issues }, { status: 400 });
  }

  const existing = await prisma.exception.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Exception not found." }, { status: 404 });

  const data: Record<string, unknown> = {};
  if (typeof parsed.data.assignedTo === "string") data.assignedTo = parsed.data.assignedTo.trim() || null;
  if (parsed.data.status) data.status = parsed.data.status;
  if (typeof parsed.data.resolution === "string") data.resolution = parsed.data.resolution.trim() || null;

  const updated = await prisma.exception.update({
    where: { id },
    data,
    include: {
      orderLine: { include: { party: true, sku: true, destination: true } },
      comments: { orderBy: { createdAt: "asc" } },
    },
  });

  await prisma.auditEvent.create({
    data: {
      entityType: "EXCEPTION",
      entityId: id,
      action: `EXCEPTION_UPDATED_${data.status || "EDIT"}`,
      actorName: user.name,
      actorRole: user.role,
      beforeJson: JSON.stringify({ status: existing.status, assignedTo: existing.assignedTo }),
      afterJson: JSON.stringify({ status: updated.status, assignedTo: updated.assignedTo }),
      detailsJson: JSON.stringify(data),
    },
  });

  return NextResponse.json({ exception: updated });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot comment." }, { status: 403 });
  }

  const { id } = await params;
  const parsed = CommentSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Comment text is required." }, { status: 400 });
  }

  const comment = await prisma.exceptionComment.create({
    data: {
      exceptionId: id,
      authorName: user.name,
      authorRole: user.role,
      body: parsed.data.body.trim(),
    },
  });

  await prisma.auditEvent.create({
    data: {
      entityType: "EXCEPTION",
      entityId: id,
      action: "EXCEPTION_COMMENT_ADDED",
      actorName: user.name,
      actorRole: user.role,
      afterJson: JSON.stringify({ commentId: comment.id }),
      detailsJson: JSON.stringify({ commentId: comment.id }),
    },
  });

  return NextResponse.json({ comment });
}
