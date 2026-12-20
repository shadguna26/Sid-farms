"use client";

import React, { useState } from "react";
import { PlusSquare, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TermHint } from "@/components/TermHint";
import { TERMS } from "@/lib/labels";

export default function AddEntryPage() {
  const [docType, setDocType] = useState<"DISPATCH" | "SALE" | "PAYMENT">("DISPATCH");
  const [externalRef, setExternalRef] = useState("DISP-K-001");
  const [poNumber, setPoNumber] = useState("PO-K-IDEMP");
  const [date, setDate] = useState("2026-12-19");
  const [partyCodeOrAlias, setPartyCodeOrAlias] = useState("PTY-ZPT");
  const [skuCodeOrAlias, setSkuCodeOrAlias] = useState("SF-CM-1000");
  const [fromLocationCode, setFromLocationCode] = useState("DC-HYD-W");
  const [toLocationCode, setToLocationCode] = useState("DEST-ZPT-02");
  const [qtyPacks, setQtyPacks] = useState("200");
  const [amountPaise, setAmountPaise] = useState("1000000");
  const [invoiceNumber, setInvoiceNumber] = useState("INV-D-50K");
  const [mode, setMode] = useState("NEFT");
  const [reasonCode, setReasonCode] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ rows: Array<{ status: string; errorMessage?: string }> } | null>(null);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setResult(null);
    setSubmitting(true);
    try {
      const row =
        docType === "DISPATCH"
          ? { externalRef, poNumber, date, fromLocationCode, toLocationCode, skuCodeOrAlias, qtyPacks: Number(qtyPacks), reasonCode: reasonCode || undefined, notes }
          : docType === "SALE"
          ? { externalRef, poNumber, date, partyCodeOrAlias, toLocationCode, skuCodeOrAlias, qtyPacks: Number(qtyPacks), reasonCode: reasonCode || undefined, notes }
          : { externalRef, date, partyCodeOrAlias, invoiceNumber, amountPaise: Number(amountPaise), mode, notes };

      const res = await fetch("/api/imports/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docType, row }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to submit entry.");
      else setResult(data);
    } catch {
      setError("Network error.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Add entry"
      subtitle="Manual form feeding the same single pipeline as Excel/CSV uploads and the simulated API connector."
    >
      <div className="df-card p-6 max-w-2xl space-y-4">
        <div className="flex items-center gap-2">
          {(
            [
              { id: "DISPATCH", label: "Delivery / sent" },
              { id: "SALE", label: "Sale" },
              { id: "PAYMENT", label: "Payment" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setDocType(t.id);
                setResult(null);
                setError("");
                if (t.id === "DISPATCH") setExternalRef("DISP-K-001");
                if (t.id === "SALE") setExternalRef("SALE-MAN-001");
                if (t.id === "PAYMENT") setExternalRef("PAY-MAN-001");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                docType === t.id
                  ? "bg-[var(--df-primary)] text-white"
                  : "bg-[var(--df-surface-subtle)] text-[var(--df-ink)] hover:bg-[var(--df-primary-soft)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">External ref (no duplicates)</label>
            <input
              type="text"
              required
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Date (YYYY-MM-DD)</label>
            <input
              type="text"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs"
            />
          </div>

          {docType !== "PAYMENT" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">PO number (optional)</label>
                <input
                  type="text"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">
                  <TermHint term={TERMS.product} /> code or alias
                </label>
                <input
                  type="text"
                  required
                  value={skuCodeOrAlias}
                  onChange={(e) => setSkuCodeOrAlias(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs font-mono"
                />
              </div>
            </>
          )}

          {docType === "DISPATCH" && (
            <div>
              <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">From site code</label>
              <input
                type="text"
                required
                value={fromLocationCode}
                onChange={(e) => setFromLocationCode(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs font-mono"
              />
            </div>
          )}

          {docType !== "DISPATCH" && (
            <div>
              <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Customer code or alias</label>
              <input
                type="text"
                required
                value={partyCodeOrAlias}
                onChange={(e) => setPartyCodeOrAlias(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs font-mono"
              />
            </div>
          )}

          {docType !== "PAYMENT" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">To location code</label>
                <input
                  type="text"
                  required
                  value={toLocationCode}
                  onChange={(e) => setToLocationCode(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Packs (integer)</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={qtyPacks}
                  onChange={(e) => setQtyPacks(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Reason code (optional)</label>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] px-3 py-2 text-xs bg-[var(--df-surface)]"
                >
                  <option value="">None</option>
                  <option value="out_of_stock">out_of_stock</option>
                  <option value="damaged">damaged</option>
                  <option value="over_dispatch">over_dispatch</option>
                  <option value="sku_substitution">sku_substitution</option>
                  <option value="post_cutoff_change">post_cutoff_change (Late change)</option>
                  <option value="late_rejection">late_rejection</option>
                  <option value="near_expiry_rejection">near_expiry_rejection</option>
                  <option value="customer_return">customer_return</option>
                  <option value="held_at_destination">held_at_destination</option>
                  <option value="return_pending">return_pending</option>
                </select>
              </div>
            </>
          )}

          {docType === "PAYMENT" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Invoice number (optional)</label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Amount (integer paise)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={amountPaise}
                  onChange={(e) => setAmountPaise(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] px-3 py-2 text-xs bg-[var(--df-surface)]"
                >
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="UPI">UPI</option>
                  <option value="CHEQUE">CHEQUE</option>
                </select>
              </div>
            </>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              {submitting ? "Saving..." : "Save entry"}
            </button>
          </div>
        </form>

        {error && (
          <div role="alert" className="rounded-lg bg-[var(--df-error-soft)] border border-[var(--df-error)]/30 px-3 py-2 text-xs text-[var(--df-error)] font-medium">
            {error}
          </div>
        )}

        {result && result.rows[0] && (
          <div className="rounded-lg bg-[var(--df-surface-subtle)] border border-[var(--df-border)] p-3 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[var(--df-success)] shrink-0 mt-0.5" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[var(--df-ink)]">Result:</span>
                <StatusBadge status={result.rows[0].status} />
              </div>
              <div className="text-[var(--df-muted)] mt-0.5">
                {result.rows[0].errorMessage || "Entry saved and checked."}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
