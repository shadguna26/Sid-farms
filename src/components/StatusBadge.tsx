"use client";

import React from "react";
import {
  CheckCircle2,
  Info,
  AlertTriangle,
  XCircle,
  Clock,
  ArrowLeftRight,
  RotateCcw,
} from "lucide-react";
import { STATUS_DISPLAY } from "@/lib/labels";

const TONE_CLASSES: Record<string, string> = {
  success: "bg-[var(--df-success-soft)] text-[var(--df-success)] border-[var(--df-success)]/30",
  accent: "bg-[var(--df-accent-soft)] text-[var(--df-accent)] border-[var(--df-accent)]/30",
  info: "bg-[var(--df-primary-soft)] text-[var(--df-primary)] border-[var(--df-primary)]/30",
  warning: "bg-[var(--df-warning-soft)] text-[var(--df-warning-ink)] border-[var(--df-warning)]/40",
  error: "bg-[var(--df-error-soft)] text-[var(--df-error)] border-[var(--df-error)]/30",
  neutral: "bg-[var(--df-surface-subtle)] text-[var(--df-muted)] border-[var(--df-border)]",
};

function renderStatusIcon(status: string) {
  const cls = "w-3 h-3 shrink-0";
  switch (status) {
    case "MATCHED":
    case "PAID":
    case "CLEAN":
    case "COMPLETED":
    case "ACCEPTED":
    case "RESOLVED":
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case "EXPLAINED":
    case "IN_REVIEW":
    case "OVERPAID":
      return <Info className={cls} aria-hidden="true" />;
    case "PARTIAL":
    case "REVIEW":
    case "DUPLICATE":
    case "DUPLICATE_FILE":
    case "AMBIGUOUS":
    case "MISSING":
    case "MEDIUM":
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case "UNEXPLAINED":
    case "UNPAID":
    case "OPEN":
    case "REOPENED":
    case "ERROR":
    case "FAILED":
    case "HIGH":
      return <XCircle className={cls} aria-hidden="true" />;
    case "INTERNAL":
      return <ArrowLeftRight className={cls} aria-hidden="true" />;
    case "RETURN":
      return <RotateCcw className={cls} aria-hidden="true" />;
    default:
      return <Clock className={cls} aria-hidden="true" />;
  }
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const display = STATUS_DISPLAY[status] || {
    label: status.replace(/_/g, " "),
    tone: "neutral" as const,
  };
  const cls = TONE_CLASSES[display.tone] || TONE_CLASSES.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cls}`}
    >
      {renderStatusIcon(status)}
      <span>{label || display.label}</span>
    </span>
  );
}
