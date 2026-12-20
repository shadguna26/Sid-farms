"use client";

import React, { useEffect, useState } from "react";
import { PlugZap, Send, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";

interface ConnectorStatus {
  endpoint: string;
  authHeader: string;
  recentBatches: Array<{
    id: string;
    docType: string;
    totalRows: number;
    acceptedRows: number;
    duplicateRows: number;
    errorRows: number;
    status: string;
  }>;
}

export default function SettingsPage() {
  const [info, setInfo] = useState<ConnectorStatus | null>(null);
  const [apiKey, setApiKey] = useState("dairyflow-sim-key-2026");
  const [testRef, setTestRef] = useState("DISP-K-001");
  const [responseText, setResponseText] = useState("");
  const [sending, setSending] = useState(false);

  const load = () => {
    fetch("/api/connector/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setInfo(d));
  };

  useEffect(() => {
    load();
  }, []);

  const sendSimulatedPayload = async () => {
    setSending(true);
    setResponseText("");
    try {
      const res = await fetch("/api/connector/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          docType: "DISPATCH",
          rows: [
            {
              externalRef: testRef,
              poNumber: "PO-K-IDEMP",
              date: "2026-12-19",
              fromLocationCode: "DC-HYD-W",
              toLocationCode: "DEST-ZPT-02",
              skuCodeOrAlias: "SF-CM-1000",
              qtyPacks: 200,
              notes: "Sent from Settings (Simulated connector)",
            },
          ],
        }),
      });
      setResponseText(JSON.stringify(await res.json(), null, 2));
      load();
    } catch {
      setResponseText("Network error calling /api/connector/ingest");
    } finally {
      setSending(false);
    }
  };

  return (
    <AppShell
      title="Settings"
      subtitle="Simulated connector status and local test tool. Not a live ERPNext or OMS connection."
    >
      <div className="rounded-xl bg-[var(--df-warning-soft)] border border-[var(--df-warning)]/40 p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[var(--df-warning-ink)] shrink-0 mt-0.5" />
        <div className="text-xs text-[var(--df-warning-ink)]">
          <strong>SIMULATED CONNECTOR:</strong> <code className="font-mono">POST /api/connector/ingest</code> is a local prototype endpoint. It does <strong>not</strong> connect to live ERPNext, OMS, or bank APIs.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 df-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--df-ink)] flex items-center gap-2">
              <PlugZap className="w-4 h-4 text-[var(--df-primary)]" /> Simulated API connector
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[var(--df-warning-soft)] text-[var(--df-warning-ink)] border border-[var(--df-warning)]/40 text-[10px] font-bold">
              SIMULATED
            </span>
          </div>
          <div className="text-xs space-y-1.5 text-[var(--df-muted)]">
            <div>Endpoint: <code className="bg-[var(--df-surface-subtle)] px-1.5 py-0.5 rounded font-mono text-[var(--df-ink)]">POST {info?.endpoint || "/api/connector/ingest"}</code></div>
            <div>Header: <code className="bg-[var(--df-surface-subtle)] px-1.5 py-0.5 rounded font-mono text-[var(--df-ink)]">{info?.authHeader || "x-api-key"}</code></div>
          </div>

          <div className="pt-3 border-t border-[var(--df-border)] space-y-3">
            <div className="text-xs font-bold text-[var(--df-ink)]">Test duplicate protection</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">x-api-key</label>
                <input
                  type="text"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--df-muted)] mb-1">externalRef</label>
                <input
                  type="text"
                  value={testRef}
                  onChange={(e) => setTestRef(e.target.value)}
                  className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={sending}
              onClick={sendSimulatedPayload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? "Sending..." : "Send simulated POST"}
            </button>

            {responseText && (
              <pre className="bg-slate-900 text-sky-200 rounded-lg p-3 text-[11px] overflow-x-auto max-h-56">
                {responseText}
              </pre>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 df-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--df-ink)]">Recent simulated pushes</h3>
          <div className="space-y-2">
            {info?.recentBatches.length ? (
              info.recentBatches.map((b) => (
                <div key={b.id} className="rounded-lg border border-[var(--df-border)] p-3 text-xs flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[var(--df-ink)]">{b.docType} · {b.totalRows} row(s)</div>
                    <div className="text-[11px] text-[var(--df-muted)]">
                      Accepted: {b.acceptedRows} · Dup: {b.duplicateRows} · Error: {b.errorRows}
                    </div>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              ))
            ) : (
              <p className="text-xs text-[var(--df-muted)]">No simulated API uploads yet.</p>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
