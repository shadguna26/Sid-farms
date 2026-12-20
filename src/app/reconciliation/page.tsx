"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Search, ArrowRight, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ExportCsvButton } from "@/components/ExportCsvButton";
import { TermHint } from "@/components/TermHint";
import { FloatingIcons } from "@/components/FloatingIcons";
import { getFallbackReconciliation } from "@/lib/demo-fallback";
import { TERMS } from "@/lib/labels";
import { formatNumber, formatPaiseToINR } from "@/lib/format";

interface ReconRow {
  id: string;
  poNumber: string;
  deliveryDate: string;
  scenarioTag: string | null;
  party: { name: string; type: string };
  destination: { name: string; code: string };
  sku: { code: string; name: string; packSizeMl: number };
  reconResult: {
    intendedQtyPacks: number;
    invoicedQtyPacks: number;
    dispatchedQtyPacks: number;
    receivedQtyPacks: number;
    soldQtyPacks: number;
    returnedQtyPacks: number;
    dispatchDevPacks: number;
    receiverDevPacks: number;
    salesDevPacks: number;
    paymentGapPaise: number;
    qtyStatus: string;
    salesStatus: string;
    paymentStatus: string;
    dataQualityStatus: string;
  } | null;
}

export default function ChecksPage() {
  const [rows, setRows] = useState<ReconRow[]>([]);
  const [q, setQ] = useState("");
  const [qtyStatus, setQtyStatus] = useState("");
  const [salesStatus, setSalesStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (qtyStatus) params.set("qtyStatus", qtyStatus);
    if (salesStatus) params.set("salesStatus", salesStatus);
    if (paymentStatus) params.set("paymentStatus", paymentStatus);

    let active = true;
    fetch(`/api/reconciliation?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        if (d && Array.isArray(d.rows)) {
          setRows(d.rows);
        } else {
          setRows(getFallbackReconciliation().rows as ReconRow[]);
        }
      })
      .catch(() => {
        if (active) setRows(getFallbackReconciliation().rows as ReconRow[]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, qtyStatus, salesStatus, paymentStatus]);

  const exportRows = rows.map((row) => ({
    poNumber: row.poNumber,
    scenario: row.scenarioTag || "",
    deliveryDate: row.deliveryDate,
    customer: row.party.name,
    customerType: row.party.type,
    destination: row.destination.name,
    product: row.sku.code,
    planned: row.reconResult?.intendedQtyPacks ?? 0,
    sent: row.reconResult?.dispatchedQtyPacks ?? 0,
    sold: row.reconResult?.soldQtyPacks ?? 0,
    returned: row.reconResult?.returnedQtyPacks ?? 0,
    qtyStatus: row.reconResult?.qtyStatus ?? "",
    salesStatus: row.reconResult?.salesStatus ?? "",
    paymentStatus: row.reconResult?.paymentStatus ?? "",
    dataQualityStatus: row.reconResult?.dataQualityStatus ?? "",
  }));

  return (
    <AppShell
      title={TERMS.checks.label}
      subtitle="Order-line checks with four separate statuses. Click any row to see the full proof chain."
    >
      <div className="df-card p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">Search</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--df-muted)] absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="PO, product, customer..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] text-xs w-56"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">Quantity</label>
            <select
              value={qtyStatus}
              onChange={(e) => setQtyStatus(e.target.value)}
              className="rounded-lg border border-[var(--df-border)] px-3 py-1.5 text-xs bg-[var(--df-surface)]"
            >
              <option value="">All</option>
              <option value="MATCHED">Matched</option>
              <option value="EXPLAINED">Reason found</option>
              <option value="UNEXPLAINED">Needs a reason</option>
              <option value="PENDING">Waiting for data</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">Sales</label>
            <select
              value={salesStatus}
              onChange={(e) => setSalesStatus(e.target.value)}
              className="rounded-lg border border-[var(--df-border)] px-3 py-1.5 text-xs bg-[var(--df-surface)]"
            >
              <option value="">All</option>
              <option value="MATCHED">Matched</option>
              <option value="EXPLAINED">Reason found</option>
              <option value="UNEXPLAINED">Needs a reason</option>
              <option value="PENDING">Waiting for data</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">Payment</label>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
              className="rounded-lg border border-[var(--df-border)] px-3 py-1.5 text-xs bg-[var(--df-surface)]"
            >
              <option value="">All</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partly paid</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PENDING">Waiting for data</option>
            </select>
          </div>
        </div>
        <ExportCsvButton
          filename="dairyflow_checks.csv"
          headers={[
            "poNumber",
            "scenario",
            "deliveryDate",
            "customer",
            "customerType",
            "destination",
            "product",
            "planned",
            "sent",
            "sold",
            "returned",
            "qtyStatus",
            "salesStatus",
            "paymentStatus",
            "dataQualityStatus",
          ]}
          rows={exportRows}
        />
      </div>

      {!loading && rows.length === 0 ? (
        <div className="df-card relative overflow-hidden p-12 text-center">
          <FloatingIcons />
          <div className="relative z-10 space-y-3">
            <h2 className="text-base font-bold text-[var(--df-ink)]">No checks found</h2>
            <p className="text-xs text-[var(--df-muted)]">Try clearing filters or upload a new sheet.</p>
            <Link
              href="/upload"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--df-primary)] text-white text-xs font-semibold"
            >
              <Upload className="w-3.5 h-3.5" /> Upload a sheet
            </Link>
          </div>
        </div>
      ) : (
        <div className="df-card overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[var(--df-surface-subtle)] border-b border-[var(--df-border)] text-[var(--df-muted)] uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3 text-left">PO / Scenario</th>
                <th className="px-3 py-3 text-left">Date</th>
                <th className="px-3 py-3 text-left">Customer / Dest</th>
                <th className="px-3 py-3 text-left"><TermHint term={TERMS.product} /></th>
                <th className="px-3 py-3 text-right"><TermHint term={TERMS.planned} /></th>
                <th className="px-3 py-3 text-right">Invoiced</th>
                <th className="px-3 py-3 text-right"><TermHint term={TERMS.sent} /></th>
                <th className="px-3 py-3 text-right">Received</th>
                <th className="px-3 py-3 text-right">Sold</th>
                <th className="px-3 py-3 text-right">Payment gap</th>
                <th className="px-3 py-3 text-center">Qty</th>
                <th className="px-3 py-3 text-center">Sales</th>
                <th className="px-3 py-3 text-center">Payment</th>
                <th className="px-3 py-3 text-center">Quality</th>
                <th className="px-3 py-3 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--df-border)]">
              {loading ? (
                <tr>
                  <td colSpan={13} className="px-4 py-8 text-center text-[var(--df-muted)]">
                    Loading checks...
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const r = row.reconResult;
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[var(--df-primary-soft)]/35 transition-colors"
                    >
                      <td className="px-4 py-3 font-semibold text-[var(--df-ink)]">
                        <Link href={`/reconciliation/${row.id}`} className="hover:text-[var(--df-primary)] hover:underline">
                          {row.poNumber}
                        </Link>
                        {row.scenarioTag && (
                          <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--df-primary-soft)] text-[var(--df-primary)]">
                            {row.scenarioTag}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[var(--df-muted)] whitespace-nowrap">{row.deliveryDate}</td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-[var(--df-ink)]">{row.party.name}</div>
                        <div className="text-[11px] text-[var(--df-muted)]">{row.destination.name}</div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[var(--df-ink)]">{row.sku.code}</td>
                      <td className="px-3 py-3 text-right font-medium">{r ? formatNumber(r.intendedQtyPacks) : "—"}</td>
                      <td className="px-3 py-3 text-right font-medium">{r ? formatNumber(r.invoicedQtyPacks) : "—"}</td>
                      <td className="px-3 py-3 text-right font-medium">{r ? formatNumber(r.dispatchedQtyPacks) : "—"}</td>
                      <td className="px-3 py-3 text-right font-medium">
                        {r ? (
                          <span className={r.receiverDevPacks !== 0 ? "text-[var(--df-error)] font-bold" : ""}>
                            {formatNumber(r.receivedQtyPacks)}
                          </span>
                        ) : "—"}
                      </td>
                      <td className="px-3 py-3 text-right font-medium">{r ? formatNumber(r.soldQtyPacks) : "—"}</td>
                      <td className="px-3 py-3 text-right font-medium text-[var(--df-ink)]">
                        {r ? formatPaiseToINR(r.paymentGapPaise) : "—"}
                      </td>
                      <td className="px-3 py-3 text-center">{r && <StatusBadge status={r.qtyStatus} />}</td>
                      <td className="px-3 py-3 text-center">{r && <StatusBadge status={r.salesStatus} />}</td>
                      <td className="px-3 py-3 text-center">{r && <StatusBadge status={r.paymentStatus} />}</td>
                      <td className="px-3 py-3 text-center">{r && <StatusBadge status={r.dataQualityStatus} />}</td>
                      <td className="px-3 py-3 text-right">
                        <Link
                          href={`/reconciliation/${row.id}`}
                          className="inline-flex items-center gap-1 text-[var(--df-primary)] font-semibold hover:underline"
                        >
                          View <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
