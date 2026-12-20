"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Truck,
  ShoppingBag,
  Receipt,
  CreditCard,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { TermHint } from "@/components/TermHint";
import { TERMS } from "@/lib/labels";
import { formatNumber, formatPaiseToINR, packsToLitres } from "@/lib/format";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OrderDetail = Record<string, any>;

export default function CheckDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [ol, setOl] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSuggestion, setShowSuggestion] = useState(false);

  // Receiver confirmation inline form
  const [rcQty, setRcQty] = useState("");
  const [rcDate, setRcDate] = useState("2026-12-20");
  const [rcChannel, setRcChannel] = useState<"MANUAL" | "EMAIL_LOG" | "CSV" | "API_SIMULATED">("MANUAL");
  const [rcRef, setRcRef] = useState("");
  const [rcNotes, setRcNotes] = useState("");
  const [rcMsg, setRcMsg] = useState("");

  // Customer complaint inline form
  const [compSubject, setCompSubject] = useState("");
  const [compEmail, setCompEmail] = useState("");
  const [compShortage, setCompShortage] = useState("0");
  const [compDesc, setCompDesc] = useState("");
  const [compMsg, setCompMsg] = useState("");

  const loadDetail = () => {
    fetch(`/api/reconciliation/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setOl(d?.orderLine || null);
        if (d?.orderLine && !rcRef) {
          setRcRef(`RC-${d.orderLine.poNumber}-${Date.now().toString().slice(-4)}`);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleRecordConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ol) return;
    setRcMsg("");
    const res = await fetch("/api/receiver-confirmations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderLineId: ol.id,
        receivedQtyPacks: Number(rcQty),
        confirmedDate: rcDate,
        sourceChannel: rcChannel,
        externalRef: rcRef || `RC-${ol.poNumber}-${Date.now()}`,
        notes: rcNotes,
      }),
    });
    const json = await res.json();
    if (!res.ok) setRcMsg(json.error || "Failed to record confirmation.");
    else {
      setRcMsg(json.duplicate ? "Duplicate reference ignored." : "Receiver confirmation recorded and checked.");
      setRcQty("");
      setRcNotes("");
      loadDetail();
    }
  };

  const handleLogComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ol) return;
    setCompMsg("");
    const res = await fetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderLineId: ol.id,
        subject: compSubject,
        channel: "EMAIL",
        senderEmail: compEmail || undefined,
        reportedShortagePacks: Number(compShortage) || 0,
        description: compDesc,
      }),
    });
    const json = await res.json();
    if (!res.ok) setCompMsg(json.error || "Failed to log complaint.");
    else {
      setCompMsg("Customer complaint logged and linked to order & invoice.");
      setCompSubject("");
      setCompDesc("");
      loadDetail();
    }
  };

  if (loading) {
    return (
      <AppShell title="Check details" subtitle="Loading proof chain...">
        <div className="df-card p-8 text-center text-sm text-[var(--df-muted)]">Loading...</div>
      </AppShell>
    );
  }

  if (!ol) {
    return (
      <AppShell title="Check details">
        <div className="df-card p-8 text-center text-sm text-[var(--df-muted)]">
          Order line not found.{" "}
          <Link href="/reconciliation" className="text-[var(--df-primary)] underline">
            Back to Checks
          </Link>
        </div>
      </AppShell>
    );
  }

  const r = ol.reconResult;

  return (
    <AppShell
      title={`Check: ${ol.poNumber}${ol.scenarioTag ? ` (Scenario ${ol.scenarioTag})` : ""}`}
      subtitle={`${ol.party.name} (${ol.party.type}) → ${ol.destination.name} · ${ol.sku.code} — ${ol.sku.name} · ${ol.deliveryDate}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/reconciliation"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--df-primary)] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Checks
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[var(--df-muted)]">Qty:</span> {r && <StatusBadge status={r.qtyStatus} />}
          <span className="text-[var(--df-muted)] ml-1">Sales:</span> {r && <StatusBadge status={r.salesStatus} />}
          <span className="text-[var(--df-muted)] ml-1">Payment:</span> {r && <StatusBadge status={r.paymentStatus} />}
          <span className="text-[var(--df-muted)] ml-1">Quality:</span> {r && <StatusBadge status={r.dataQualityStatus} />}
        </div>
      </div>

      {r && (
        <div className="df-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--df-muted)]">
              4-Way Quantity Check (Supplier vs Receiver)
            </div>
            <div className="text-[11px] font-mono text-[var(--df-muted)]">
              Txn Ref: <strong className="text-[var(--df-ink)]">{ol.transactionRef || ol.poNumber}</strong>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg bg-[var(--df-surface-subtle)] border border-[var(--df-border)] p-3">
              <div className="text-[11px] text-[var(--df-muted)]">Ordered / Planned</div>
              <div className="text-lg font-bold text-[var(--df-ink)]">{formatNumber(r.intendedQtyPacks)} packs</div>
            </div>
            <div className="rounded-lg bg-[var(--df-surface-subtle)] border border-[var(--df-border)] p-3">
              <div className="text-[11px] text-[var(--df-muted)]">Sid&apos;s Farm Invoiced</div>
              <div className="text-lg font-bold text-[var(--df-ink)]">{formatNumber(r.invoicedQtyPacks || ol.orderedQtyPacks)} packs</div>
            </div>
            <div className="rounded-lg bg-[var(--df-surface-subtle)] border border-[var(--df-border)] p-3">
              <div className="text-[11px] text-[var(--df-muted)]">Dispatched (Sent)</div>
              <div className="text-lg font-bold text-[var(--df-ink)]">{formatNumber(r.dispatchedQtyPacks)} packs</div>
            </div>
            <div className="rounded-lg bg-[var(--df-surface-subtle)] border border-[var(--df-border)] p-3">
              <div className="text-[11px] text-[var(--df-muted)]">Customer Received</div>
              <div className={`text-lg font-bold ${ol.confirmations?.length === 0 ? "text-[var(--df-warning-ink)]" : r.receiverDevPacks !== 0 ? "text-[var(--df-error)]" : "text-[var(--df-success)]"}`}>
                {ol.confirmations?.length > 0 ? `${formatNumber(r.receivedQtyPacks)} packs` : "Waiting"}
              </div>
              {ol.confirmations?.length > 0 && r.receiverDevPacks !== 0 && (
                <div className="text-[11px] font-semibold text-[var(--df-error)]">
                  {Math.abs(r.receiverDevPacks)} packs {r.receiverDevPacks > 0 ? "short" : "excess"}
                </div>
              )}
            </div>
          </div>
          {r.dispatchedQtyPacks > 0 && (!ol.confirmations || ol.confirmations.length === 0) && (
            <div className="rounded-lg bg-[var(--df-warning-soft)] border border-[var(--df-warning)]/40 px-3 py-2 text-xs text-[var(--df-warning-ink)] font-medium">
              Invoice does not prove product delivery — waiting for customer receiver confirmation.
            </div>
          )}
        </div>
      )}

      {r && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="df-card p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--df-muted)]">
              <TermHint term={TERMS.sent} /> <TermHint term={TERMS.difference} />
            </div>
            <div className="text-sm font-mono text-[var(--df-ink)]">
              {formatNumber(r.intendedQtyPacks)} (planned) − {formatNumber(r.dispatchedQtyPacks)} (sent) ={" "}
              <strong>{formatNumber(r.dispatchDevPacks)}</strong>
            </div>
            <div className="text-xs text-[var(--df-muted)]">
              <TermHint term={TERMS.reasonFound} />: <strong className="text-[var(--df-ink)]">{r.dispatchExplainedPacks}</strong> ·{" "}
              <TermHint term={TERMS.needsReason} />:{" "}
              <strong className={r.dispatchUnexplainedPacks > 0 ? "text-[var(--df-error)]" : "text-[var(--df-ink)]"}>
                {r.dispatchUnexplainedPacks}
              </strong>
            </div>
            <div className="text-[11px] text-[var(--df-muted)]">
              Volume: {packsToLitres(r.intendedQtyPacks, ol.sku.packSizeMl)} · <TermHint term={TERMS.fillRate} />:{" "}
              {r.fulfilmentPct !== null ? `${r.fulfilmentPct}%` : "N/A"}
            </div>
          </div>

          <div className="df-card p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--df-muted)]">
              Sales <TermHint term={TERMS.difference} />
            </div>
            <div className="text-sm font-mono text-[var(--df-ink)]">
              {formatNumber(r.dispatchedQtyPacks)} (sent) − {formatNumber(r.soldQtyPacks)} (sold) ={" "}
              <strong>{formatNumber(r.salesDevPacks)}</strong>
            </div>
            <div className="text-xs text-[var(--df-muted)]">
              <TermHint term={TERMS.reasonFound} />: <strong className="text-[var(--df-ink)]">{r.salesExplainedPacks}</strong> ·{" "}
              <TermHint term={TERMS.needsReason} />:{" "}
              <strong className={r.salesUnexplainedPacks > 0 ? "text-[var(--df-error)]" : "text-[var(--df-ink)]"}>
                {r.salesUnexplainedPacks}
              </strong>
            </div>
            <div className="text-[11px] text-[var(--df-muted)]">
              Returns (separate): <strong>{r.returnedQtyPacks}</strong> packs
            </div>
          </div>

          <div className="df-card p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--df-muted)]">
              Money check
            </div>
            <div className="text-xs flex justify-between">
              <span className="text-[var(--df-muted)]"><TermHint term={TERMS.amountDue} />:</span>
              <strong>{formatPaiseToINR(r.receivablePaise)}</strong>
            </div>
            <div className="text-xs flex justify-between">
              <span className="text-[var(--df-muted)]">Imported invoice:</span>
              <strong>{formatPaiseToINR(r.invoicedTotalPaise)}</strong>
            </div>
            <div className="text-xs flex justify-between">
              <span className="text-[var(--df-muted)]"><TermHint term={TERMS.shortSupplyCredit} />:</span>
              <strong>−{formatPaiseToINR(r.adjustedPaise)}</strong>
            </div>
            <div className="text-xs text-[var(--df-success)] flex justify-between">
              <span>Payments matched:</span>
              <strong>{formatPaiseToINR(r.allocatedPaymentPaise)}</strong>
            </div>
            <div className="text-xs text-[var(--df-warning-ink)] flex justify-between border-t border-[var(--df-border)] pt-1">
              <span>Gap:</span>
              <strong>{formatPaiseToINR(r.paymentGapPaise)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Optional suggestion summary (OFF by default) */}
      <div className="df-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--df-ink)]">
            <Sparkles className="w-4 h-4 text-[var(--df-muted)]" />
            Optional plain summary (off by default — labelled <strong>suggestion</strong>)
          </div>
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={showSuggestion}
              onChange={(e) => setShowSuggestion(e.target.checked)}
              className="rounded border-[var(--df-border)]"
            />
            Show suggestion
          </label>
        </div>
        {showSuggestion && r && (
          <div className="mt-3 rounded-lg bg-[var(--df-surface-subtle)] border border-dashed border-[var(--df-border)] p-3 text-xs text-[var(--df-ink)]">
            <span className="inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--df-warning-soft)] text-[var(--df-warning-ink)] mr-2">
              Suggestion
            </span>
            For {ol.poNumber} ({ol.sku.code}), {r.intendedQtyPacks} packs were planned and {r.dispatchedQtyPacks} sent (difference {r.dispatchDevPacks}: {r.dispatchExplainedPacks} reason found, {r.dispatchUnexplainedPacks} needs a reason).{" "}
            {r.soldQtyPacks} packs sold (difference {r.salesDevPacks}: {r.salesExplainedPacks} reason found, {r.salesUnexplainedPacks} needs a reason). Payment gap is {formatPaiseToINR(r.paymentGapPaise)}.
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="df-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-[var(--df-ink)]">Full proof chain</h3>

          <div className="border-l-2 border-[var(--df-primary)] pl-3 space-y-1.5">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[var(--df-primary)]" /> 1. PO &amp; <TermHint term={TERMS.planned} /> versions
            </div>
            {ol.planVersions.map((pv: OrderDetail) => (
              <div key={pv.id} className="text-xs bg-[var(--df-surface-subtle)] rounded px-2.5 py-1.5 border border-[var(--df-border)]">
                v{pv.versionNumber}: <strong>{pv.intendedQtyPacks} packs</strong>
                {pv.reason && <span className="ml-2 font-mono text-[var(--df-warning-ink)]">({pv.reason === "post_cutoff_change" ? "Late change" : pv.reason})</span>}
                <span className="ml-2 text-[var(--df-muted)]">by {pv.approvedBy}</span>
              </div>
            ))}
          </div>

          <div className="border-l-2 border-[var(--df-accent)] pl-3 space-y-1.5">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[var(--df-accent)]" /> 2. Movements (Sent / Return)
            </div>
            {ol.movements.length === 0 ? (
              <div className="text-xs text-[var(--df-muted)]">Waiting for data.</div>
            ) : (
              ol.movements.map((m: OrderDetail) => (
                <div key={m.id} className="text-xs bg-[var(--df-surface-subtle)] rounded px-2.5 py-1.5 border border-[var(--df-border)] flex justify-between gap-2">
                  <span>
                    <span className="font-mono font-semibold">{m.externalRef}</span> · {m.fromLocation.code} → {m.toLocation.code}
                  </span>
                  <span className="font-bold whitespace-nowrap">{m.dispatchedQtyPacks} packs ({m.sourceSystem})</span>
                </div>
              ))
            )}
          </div>

          <div className="border-l-2 border-[var(--df-success)] pl-3 space-y-1.5">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-[var(--df-success)]" /> 3. Sales confirmations
            </div>
            {ol.sales.length === 0 ? (
              <div className="text-xs text-[var(--df-muted)]">Waiting for data.</div>
            ) : (
              ol.sales.map((s: OrderDetail) => (
                <div key={s.id} className="text-xs bg-[var(--df-surface-subtle)] rounded px-2.5 py-1.5 border border-[var(--df-border)] flex justify-between">
                  <span className="font-mono font-semibold">{s.externalRef}</span>
                  <span className="font-bold">{s.soldQtyPacks} packs</span>
                </div>
              ))
            )}
          </div>

          <div className="border-l-2 border-[var(--df-warning)] pl-3 space-y-1.5">
            <div className="text-xs font-bold flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-[var(--df-warning)]" /> 4. Invoices &amp; payments
            </div>
            {ol.invoices.length === 0 ? (
              <div className="text-xs text-[var(--df-muted)]">No invoice linked.</div>
            ) : (
              ol.invoices.map((inv: OrderDetail) => (
                <div key={inv.id} className="text-xs bg-[var(--df-surface-subtle)] rounded p-2.5 border border-[var(--df-border)] space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="font-mono">{inv.invoiceNumber}</span>
                    <span>{formatPaiseToINR(inv.totalPaise)}</span>
                  </div>
                  {inv.adjustments.map((adj: OrderDetail) => (
                    <div key={adj.id} className="text-[11px] text-[var(--df-accent)] flex justify-between pl-2">
                      <span>Short-supply credit ({adj.reasonCode})</span>
                      <span>−{formatPaiseToINR(adj.adjustmentPaise)}</span>
                    </div>
                  ))}
                  {inv.allocations.map((alloc: OrderDetail) => (
                    <div key={alloc.id} className="text-[11px] text-[var(--df-success)] flex justify-between pl-2">
                      <span className="flex items-center gap-1">
                        <CreditCard className="w-3 h-3" /> {alloc.payment.paymentRef} ({alloc.payment.mode})
                      </span>
                      <span>{formatPaiseToINR(alloc.allocatedPaise)}</span>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-5">
          <div className="df-card p-5">
            <h3 className="text-sm font-bold text-[var(--df-ink)] mb-3 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[var(--df-success)]" /> Attached evidence ({ol.evidence.length})
            </h3>
            <div className="space-y-2">
              {ol.evidence.map((ev: OrderDetail) => (
                <div key={ev.id} className="text-xs rounded-lg border border-[var(--df-border)] p-2.5 bg-[var(--df-surface-subtle)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold">{ev.sourceRef}</span>
                    {ev.reasonCode && (
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--df-accent-soft)] text-[var(--df-accent)]">
                        {ev.reasonCode}
                      </span>
                    )}
                  </div>
                  <div className="text-[var(--df-muted)] mt-1">{ev.summary}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="df-card p-5">
            <h3 className="text-sm font-bold text-[var(--df-ink)] mb-3 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[var(--df-error)]" /> Linked <TermHint term={TERMS.issue} /> ({ol.exceptions.length})
            </h3>
            {ol.exceptions.length === 0 ? (
              <p className="text-xs text-[var(--df-muted)]">No issues raised for this order line.</p>
            ) : (
              <div className="space-y-2">
                {ol.exceptions.map((ex: OrderDetail) => (
                  <Link
                    key={ex.id}
                    href="/exceptions"
                    className="block text-xs rounded-lg border border-[var(--df-error)]/30 bg-[var(--df-error-soft)]/50 p-3 hover:bg-[var(--df-error-soft)] transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--df-ink)]">{ex.title}</span>
                      <StatusBadge status={ex.status} />
                    </div>
                    <p className="text-[var(--df-muted)] mt-1">{ex.summary}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Receiver Confirmation & Customer Complaints */}
          <div className="df-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-[var(--df-ink)]">
              Receiver Confirmations ({ol.confirmations?.length || 0})
            </h3>
            {ol.confirmations?.length > 0 && (
              <div className="space-y-2">
                {ol.confirmations.map((rc: OrderDetail) => (
                  <div key={rc.id} className="text-xs rounded-lg border border-[var(--df-border)] p-2.5 bg-[var(--df-surface-subtle)] flex justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{rc.externalRef}</span> · {rc.confirmedDate} ({rc.sourceChannel})
                      {rc.notes && <div className="text-[var(--df-muted)] mt-0.5">{rc.notes}</div>}
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{rc.receivedQtyPacks} packs</div>
                      <div className="text-[10px] font-semibold text-[var(--df-muted)]">{rc.acknowledgementStatus}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleRecordConfirmation} className="pt-3 border-t border-[var(--df-border)] space-y-2">
              <div className="text-xs font-bold text-[var(--df-ink)]">Record customer-received quantity</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Received packs"
                  value={rcQty}
                  onChange={(e) => setRcQty(e.target.value)}
                  className="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={rcDate}
                  onChange={(e) => setRcDate(e.target.value)}
                  className="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
                />
                <select
                  value={rcChannel}
                  onChange={(e) => setRcChannel(e.target.value as "MANUAL" | "EMAIL_LOG" | "CSV" | "API_SIMULATED")}
                  className="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
                >
                  <option value="MANUAL">Manual entry</option>
                  <option value="EMAIL_LOG">Email acknowledgement</option>
                </select>
                <input
                  type="text"
                  placeholder="External ref"
                  value={rcRef}
                  onChange={(e) => setRcRef(e.target.value)}
                  className="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <input
                type="text"
                placeholder="Notes (optional)"
                value={rcNotes}
                onChange={(e) => setRcNotes(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white text-xs font-semibold cursor-pointer"
              >
                Save confirmation
              </button>
              {rcMsg && <div className="text-[11px] text-[var(--df-primary)] font-medium">{rcMsg}</div>}
            </form>
          </div>

          <div className="df-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-[var(--df-ink)]">
              Customer Complaints / Emails ({ol.complaints?.length || 0})
            </h3>
            {ol.complaints?.length > 0 && (
              <div className="space-y-2">
                {ol.complaints.map((cp: OrderDetail) => (
                  <div key={cp.id} className="text-xs rounded-lg border border-[var(--df-warning)]/40 bg-[var(--df-warning-soft)]/50 p-2.5 space-y-0.5">
                    <div className="flex justify-between font-semibold">
                      <span>{cp.subject}</span>
                      <span>{cp.reportedShortagePacks} packs short</span>
                    </div>
                    <div className="text-[11px] text-[var(--df-muted)]">
                      {cp.channel}{cp.senderEmail ? ` · ${cp.senderEmail}` : ""}
                    </div>
                    <div className="text-[var(--df-ink)]">{cp.description}</div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleLogComplaint} className="pt-3 border-t border-[var(--df-border)] space-y-2">
              <div className="text-xs font-bold text-[var(--df-ink)]">Log customer complaint (manual email/evidence)</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Subject (e.g. Short delivery)"
                  value={compSubject}
                  onChange={(e) => setCompSubject(e.target.value)}
                  className="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="email"
                  placeholder="Sender email (optional)"
                  value={compEmail}
                  onChange={(e) => setCompEmail(e.target.value)}
                  className="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder="Shortage packs"
                  value={compShortage}
                  onChange={(e) => setCompShortage(e.target.value)}
                  className="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Complaint details..."
                  value={compDesc}
                  onChange={(e) => setCompDesc(e.target.value)}
                  className="col-span-2 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[var(--df-ink)] text-white text-xs font-semibold cursor-pointer"
              >
                Log complaint
              </button>
              {compMsg && <div className="text-[11px] text-[var(--df-primary)] font-medium">{compMsg}</div>}
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
