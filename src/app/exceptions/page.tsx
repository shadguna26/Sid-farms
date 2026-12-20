"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquare, UserCheck, ClipboardCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ExportCsvButton } from "@/components/ExportCsvButton";
import { TermHint } from "@/components/TermHint";
import { FloatingIcons } from "@/components/FloatingIcons";
import { DonutChartCard } from "@/components/DonutChartCard";
import type { DonutSeries } from "@/lib/donut";
import { getFallbackExceptions } from "@/lib/demo-fallback";
import { TERMS } from "@/lib/labels";
import { formatPaiseToINR } from "@/lib/format";

interface ExcItem {
  id: string;
  orderLineId: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  assignedTo: string | null;
  unexplainedQtyPacks: number;
  unexplainedPaise: number;
  summary: string;
  orderLine: { poNumber: string; party: { name: string }; sku: { code: string } };
  comments: Array<{ id: string; authorName: string; authorRole: string; body: string }>;
}

export default function IssuesPage() {
  const [items, setItems] = useState<ExcItem[]>([]);
  const [progressDonut, setProgressDonut] = useState<DonutSeries | null>(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  const load = () => {
    const qs = filterStatus ? `?status=${filterStatus}` : "";
    fetch(`/api/exceptions${qs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.exceptions)) {
          setItems(d.exceptions);
          if (d.issuesByProgressDonut) setProgressDonut(d.issuesByProgressDonut);
        } else {
          const fb = getFallbackExceptions();
          setItems(filterStatus ? fb.exceptions.filter((x) => x.status === filterStatus) : fb.exceptions);
          setProgressDonut(fb.issuesByProgressDonut);
        }
      })
      .catch(() => {
        const fb = getFallbackExceptions();
        setItems(filterStatus ? fb.exceptions.filter((x) => x.status === filterStatus) : fb.exceptions);
        setProgressDonut(fb.issuesByProgressDonut);
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStatus]);

  const updateExc = async (id: string, patch: Record<string, string>) => {
    setMsg("");
    const res = await fetch(`/api/exceptions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) setMsg(data.error || "Update failed.");
    else load();
  };

  const addComment = async (id: string) => {
    const text = (commentText[id] || "").trim();
    if (!text) return;
    setMsg("");
    const res = await fetch(`/api/exceptions/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text }),
    });
    const data = await res.json();
    if (!res.ok) setMsg(data.error || "Comment failed.");
    else {
      setCommentText((prev) => ({ ...prev, [id]: "" }));
      load();
    }
  };

  return (
    <AppShell
      title="Issues"
      subtitle="Gaps that need a reason appear here automatically. Assign, comment, resolve, or reopen with full history."
    >
      {progressDonut && (
        <div className="max-w-xl">
          <DonutChartCard
            title="Issues by progress"
            caption="Click a slice to filter the issues list below."
            total={progressDonut.total}
            unit="issues"
            slices={progressDonut.slices}
            size={140}
            activeKey={filterStatus || null}
            onSelectSlice={(s) =>
              setFilterStatus((cur) => (cur === s.key ? "" : s.key))
            }
          />
        </div>
      )}

      <div className="df-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[var(--df-muted)]">Status:</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-lg border border-[var(--df-border)] px-3 py-1.5 text-xs bg-[var(--df-surface)]"
          >
            <option value="">All</option>
            <option value="OPEN">Open</option>
            <option value="IN_REVIEW">In review</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REOPENED">Reopened</option>
          </select>
        </div>
        <ExportCsvButton
          filename="dairyflow_issues.csv"
          headers={["id", "poNumber", "title", "category", "severity", "status", "assignedTo", "unexplainedQtyPacks"]}
          rows={items.map((x) => ({
            id: x.id,
            poNumber: x.orderLine.poNumber,
            title: x.title,
            category: x.category,
            severity: x.severity,
            status: x.status,
            assignedTo: x.assignedTo || "",
            unexplainedQtyPacks: x.unexplainedQtyPacks,
          }))}
        />
      </div>

      {msg && (
        <div role="alert" className="rounded-lg bg-[var(--df-error-soft)] border border-[var(--df-error)]/30 px-4 py-2 text-xs text-[var(--df-error)] font-medium">
          {msg}
        </div>
      )}

      {items.length === 0 ? (
        <div className="df-card relative overflow-hidden p-12 text-center">
          <FloatingIcons />
          <div className="relative z-10 space-y-3">
            <h2 className="text-base font-bold text-[var(--df-ink)]">No open issues here</h2>
            <p className="text-xs text-[var(--df-muted)]">All checked deliveries either match or have a reason attached.</p>
            <Link
              href="/reconciliation"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--df-primary)] text-white text-xs font-semibold"
            >
              <ClipboardCheck className="w-3.5 h-3.5" /> Review Checks
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((ex) => (
            <div key={ex.id} className="df-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-[var(--df-ink)]">{ex.title}</h3>
                    <StatusBadge status={ex.severity} />
                    <StatusBadge status={ex.status} />
                  </div>
                  <p className="text-xs text-[var(--df-muted)] mt-1">{ex.summary}</p>
                  <div className="text-[11px] text-[var(--df-muted)] mt-1">
                    PO:{" "}
                    <Link href={`/reconciliation/${ex.orderLineId}`} className="text-[var(--df-primary)] font-semibold hover:underline">
                      {ex.orderLine.poNumber}
                    </Link>{" "}
                    · {ex.orderLine.party.name} · {ex.orderLine.sku.code} · Est. value:{" "}
                    <strong className="text-[var(--df-ink)]">{formatPaiseToINR(ex.unexplainedPaise)}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateExc(ex.id, { assignedTo: "Karthik Nair", status: "IN_REVIEW" })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--df-border)] text-xs font-medium hover:bg-[var(--df-surface-subtle)] cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Assign Analyst
                  </button>
                  {ex.status !== "RESOLVED" ? (
                    <button
                      type="button"
                      onClick={() => updateExc(ex.id, { status: "RESOLVED", resolution: "Reviewed and resolved." })}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--df-success)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Resolve
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateExc(ex.id, { status: "REOPENED" })}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--df-warning)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--df-border)] space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--df-muted)] flex items-center gap-1">
                  <MessageSquare className="w-3 h-3" /> <TermHint term={TERMS.history} /> ({ex.comments.length})
                  {ex.assignedTo && <span className="ml-2 text-[var(--df-ink)]">· Assigned: {ex.assignedTo}</span>}
                </div>
                {ex.comments.map((c) => (
                  <div key={c.id} className="text-xs bg-[var(--df-surface-subtle)] rounded-lg px-3 py-2 border border-[var(--df-border)]">
                    <span className="font-semibold text-[var(--df-ink)]">{c.authorName}</span>{" "}
                    <span className="text-[10px] text-[var(--df-muted)] uppercase">({c.authorRole})</span>: {c.body}
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add a note..."
                    value={commentText[ex.id] || ""}
                    onChange={(e) => setCommentText((p) => ({ ...p, [ex.id]: e.target.value }))}
                    className="flex-1 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addComment(ex.id)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Post
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
