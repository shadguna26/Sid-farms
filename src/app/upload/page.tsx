"use client";

import React, { useEffect, useState } from "react";
import { Upload, Download, FileSpreadsheet } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ExportCsvButton } from "@/components/ExportCsvButton";
import { TermHint } from "@/components/TermHint";
import { TERMS } from "@/lib/labels";

interface ImportRow {
  rowNumber: number;
  status: string;
  externalRef?: string | null;
  errorMessage?: string | null;
}

interface ImportBatch {
  id: string;
  sourceChannel: string;
  docType: string;
  fileName: string | null;
  totalRows: number;
  acceptedRows: number;
  duplicateRows: number;
  errorRows: number;
  reviewRows: number;
  status: string;
  uploadedBy: string;
}

export default function UploadPage() {
  const [docType, setDocType] = useState<"DISPATCH" | "SALE" | "PAYMENT">("DISPATCH");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [lastResult, setLastResult] = useState<{
    status: string;
    totalRows: number;
    acceptedRows: number;
    duplicateRows: number;
    errorRows: number;
    reviewRows: number;
    rows: ImportRow[];
  } | null>(null);
  const [error, setError] = useState("");
  const [batches, setBatches] = useState<ImportBatch[]>([]);

  const loadBatches = () => {
    fetch("/api/imports/batches")
      .then((r) => (r.ok ? r.json() : { batches: [] }))
      .then((d) => setBatches(d.batches || []));
  };

  useEffect(() => {
    loadBatches();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError("Please select a .csv or .xlsx file.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("docType", docType);
      const res = await fetch("/api/imports/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Upload failed.");
      else {
        setLastResult(data);
        loadBatches();
      }
    } catch {
      setError("Network error during upload.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppShell
      title={TERMS.upload.label}
      subtitle="Upload Excel or CSV sheets. Automatic duplicate protection, name matching, and row-level error report."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleUpload} className="lg:col-span-8 df-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--df-ink)]">
            <FileSpreadsheet className="w-4 h-4 text-[var(--df-primary)]" />
            Upload sheet (.csv / .xlsx, max 5 MB)
          </div>
          <p className="text-xs text-[var(--df-muted)]">
            Uses <TermHint term={TERMS.matchColumns} /> and <TermHint term={TERMS.matchNames} /> automatically.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">Sheet type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as "DISPATCH" | "SALE" | "PAYMENT")}
                className="w-full rounded-lg border border-[var(--df-border)] px-3 py-2 text-sm bg-[var(--df-surface)]"
              >
                <option value="DISPATCH">Deliveries / sent sheet</option>
                <option value="SALE">Sales confirmation sheet</option>
                <option value="PAYMENT">Payments sheet</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--df-ink)] mb-1">File (.csv or .xlsx)</label>
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full rounded-lg border border-[var(--df-border)] px-3 py-1.5 text-xs bg-[var(--df-surface)] file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-[var(--df-primary-soft)] file:text-[var(--df-primary)] file:font-semibold"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-lg bg-[var(--df-error-soft)] border border-[var(--df-error)]/30 px-3 py-2 text-xs text-[var(--df-error)] font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? "Uploading..." : "Check & upload"}
          </button>
        </form>

        <div className="lg:col-span-4 df-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--df-ink)]">Download templates</h3>
          <p className="text-xs text-[var(--df-muted)]">Sample CSV headers with alias examples.</p>
          <div className="space-y-2">
            {[
              { id: "dispatch", label: "Deliveries template (.csv)" },
              { id: "sale", label: "Sales template (.csv)" },
              { id: "payment", label: "Payments template (.csv)" },
            ].map((t) => (
              <a
                key={t.id}
                href={`/api/imports/templates/${t.id}`}
                className="flex items-center justify-between px-3 py-2 rounded-lg border border-[var(--df-border)] hover:border-[var(--df-primary)] hover:bg-[var(--df-primary-soft)]/40 text-xs font-medium text-[var(--df-ink)] transition"
              >
                <span>{t.label}</span>
                <Download className="w-3.5 h-3.5 text-[var(--df-primary)]" />
              </a>
            ))}
          </div>
        </div>
      </div>

      {lastResult && (
        <div className="df-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[var(--df-ink)]">Latest upload result</h3>
              <StatusBadge status={lastResult.status} />
            </div>
            <ExportCsvButton
              filename="dairyflow_upload_report.csv"
              headers={["rowNumber", "status", "externalRef", "errorMessage"]}
              rows={lastResult.rows.filter((r) => r.status !== "ACCEPTED").map((r) => ({ ...r }))}
              label="Download error report CSV"
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-[var(--df-muted)]">
            <span>Total: <strong className="text-[var(--df-ink)]">{lastResult.totalRows}</strong></span>
            <span className="text-[var(--df-success)]">Accepted: <strong>{lastResult.acceptedRows}</strong></span>
            <span className="text-[var(--df-warning-ink)]">Duplicate: <strong>{lastResult.duplicateRows}</strong></span>
            <span className="text-[var(--df-warning-ink)]">Needs review: <strong>{lastResult.reviewRows}</strong></span>
            <span className="text-[var(--df-error)]">Error: <strong>{lastResult.errorRows}</strong></span>
          </div>
        </div>
      )}

      <div className="df-card overflow-x-auto">
        <div className="px-5 py-3 border-b border-[var(--df-border)] text-sm font-bold text-[var(--df-ink)]">
          Upload <TermHint term={TERMS.history} />
        </div>
        <table className="w-full text-xs">
          <thead className="bg-[var(--df-surface-subtle)] border-b border-[var(--df-border)] text-[10px] uppercase text-[var(--df-muted)]">
            <tr>
              <th className="px-4 py-2.5 text-left">Source</th>
              <th className="px-3 py-2.5 text-left">Type</th>
              <th className="px-3 py-2.5 text-left">File / Ref</th>
              <th className="px-3 py-2.5 text-right">Total</th>
              <th className="px-3 py-2.5 text-right">Accepted</th>
              <th className="px-3 py-2.5 text-right">Dup</th>
              <th className="px-3 py-2.5 text-right">Review</th>
              <th className="px-3 py-2.5 text-right">Error</th>
              <th className="px-3 py-2.5 text-center">Status</th>
              <th className="px-3 py-2.5 text-left">By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--df-border)]">
            {batches.map((b) => (
              <tr key={b.id} className="hover:bg-[var(--df-primary-soft)]/25 transition-colors">
                <td className="px-4 py-2.5 font-semibold">{b.sourceChannel}</td>
                <td className="px-3 py-2.5">{b.docType}</td>
                <td className="px-3 py-2.5 font-mono text-[11px]">{b.fileName || "—"}</td>
                <td className="px-3 py-2.5 text-right">{b.totalRows}</td>
                <td className="px-3 py-2.5 text-right text-[var(--df-success)] font-semibold">{b.acceptedRows}</td>
                <td className="px-3 py-2.5 text-right text-[var(--df-warning-ink)]">{b.duplicateRows}</td>
                <td className="px-3 py-2.5 text-right text-[var(--df-warning-ink)]">{b.reviewRows}</td>
                <td className="px-3 py-2.5 text-right text-[var(--df-error)]">{b.errorRows}</td>
                <td className="px-3 py-2.5 text-center"><StatusBadge status={b.status} /></td>
                <td className="px-3 py-2.5 text-[var(--df-muted)]">{b.uploadedBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
