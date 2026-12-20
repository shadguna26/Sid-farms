"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Milk, ShieldCheck, ArrowRight } from "lucide-react";
import { GridSpotlight } from "@/components/GridSpotlight";
import { FloatingIcons } from "@/components/FloatingIcons";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@dairyflow.demo", pass: "Admin@123", desc: "Full access" },
  { role: "Analyst", email: "analyst@dairyflow.demo", pass: "Analyst@123", desc: "Upload, add entry, fix issues" },
  { role: "Viewer", email: "viewer@dairyflow.demo", pass: "Viewer@123", desc: "Read-only checks & map" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@dairyflow.demo");
  const [password, setPassword] = useState("Admin@123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
      } else {
        router.push("/");
      }
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative z-10">
      <GridSpotlight />
      <FloatingIcons />

      <div className="relative z-20 bg-[var(--df-warning-soft)] border-b border-[var(--df-warning)]/40 text-[var(--df-warning-ink)] text-xs font-semibold px-4 py-1.5 flex items-center justify-center gap-2">
        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
        DEMO DATA — DairyFlow prototype for Sid&apos;s Farm (synthetic data, simulated connector)
      </div>

      <div className="flex-1 flex items-center justify-center p-6 relative z-10">
        <div className="w-full max-w-md df-card df-enter overflow-hidden">
          <div className="px-6 pt-6 pb-4 border-b border-[var(--df-border)] flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--df-primary-soft)] text-[var(--df-primary)] flex items-center justify-center">
              <Milk className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[var(--df-ink)]">DairyFlow</h1>
              <p className="text-xs text-[var(--df-muted)]">
                Clear checks from planned packs to money received
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-[var(--df-ink)] mb-1">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-sm text-[var(--df-ink)]"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-[var(--df-ink)] mb-1">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] px-3 py-2 text-sm text-[var(--df-ink)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg bg-[var(--df-error-soft)] border border-[var(--df-error)]/30 px-3 py-2 text-xs text-[var(--df-error)] font-medium"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white py-2.5 text-sm font-semibold cursor-pointer transition disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign in"}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-4 border-t border-[var(--df-border)]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--df-muted)] mb-2">
                Demo accounts (click to fill)
              </div>
              <div className="space-y-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg border border-[var(--df-border)] hover:border-[var(--df-primary)] hover:bg-[var(--df-primary-soft)]/50 transition cursor-pointer flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--df-ink)]">{acc.role}</div>
                      <div className="text-[11px] text-[var(--df-muted)]">
                        {acc.email} · {acc.desc}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--df-muted)]">{acc.pass}</span>
                  </button>
                ))}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
