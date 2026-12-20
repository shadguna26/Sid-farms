"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Map as MapIcon,
  ClipboardCheck,
  AlertTriangle,
  Upload,
  PlusSquare,
  Database,
  Settings,
  LogOut,
  Milk,
  ShieldCheck,
  Moon,
  Sun,
} from "lucide-react";
import { GridSpotlight } from "@/components/GridSpotlight";
import { NAV_LABELS } from "@/lib/labels";
import {
  getDemoSession,
  hasDemoPermission,
  logoutDemo,
  type DemoPermission,
  type DemoUser,
} from "@/lib/demo-auth";

const NAV_PERMISSION: Record<string, DemoPermission> = {
  home: "view_dashboard",
  map: "view_map",
  checks: "view_checks",
  issues: "manage_issues",
  upload: "upload",
  manual: "add_entry",
  data: "view_data",
  settings: "manage_settings",
};

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  map: MapIcon,
  checks: ClipboardCheck,
  issues: AlertTriangle,
  upload: Upload,
  manual: PlusSquare,
  data: Database,
  settings: Settings,
};

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<DemoUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setDark(document.documentElement.classList.contains("dark"));
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
  };

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const session = getDemoSession();
      if (!session) {
        router.replace("/login");
      } else {
        setUser(session);
      }
      setLoading(false);
    });
    return () => window.cancelAnimationFrame(id);
  }, [router]);

  const handleLogout = () => {
    logoutDemo();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-2 text-[var(--df-muted)] text-sm">
          <Milk className="w-5 h-5 text-[var(--df-primary)] animate-pulse" />
          Loading DairyFlow...
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen flex flex-col relative z-10">
      <GridSpotlight />

      {/* Persistent DEMO DATA banner */}
      <div className="relative z-20 bg-[var(--df-warning-soft)] border-b border-[var(--df-warning)]/40 text-[var(--df-warning-ink)] text-xs font-semibold px-4 py-1.5 flex items-center justify-center gap-2">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>
          DEMO DATA — Synthetic Sid&apos;s Farm dataset. Simulated connector only. No live ERPNext/OMS or vehicle GPS.
        </span>
      </div>

      <div className="flex flex-1 min-h-0 relative z-10">
        {/* Clean White Sidebar — 8 items */}
        <aside className="w-56 shrink-0 bg-[var(--df-surface)] border-r border-[var(--df-border)] flex flex-col">
          <div className="px-4 py-4 border-b border-[var(--df-border)]">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--df-primary-soft)] text-[var(--df-primary)] flex items-center justify-center">
                <Milk className="w-4.5 h-4.5" />
              </div>
              <div>
                <div className="font-bold text-base leading-tight text-[var(--df-ink)]">
                  DairyFlow
                </div>
                <div className="text-[11px] text-[var(--df-muted)]">Sid&apos;s Farm Demo</div>
              </div>
            </Link>
          </div>

          <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
            {NAV_LABELS.filter(({ key }) => {
              const perm = NAV_PERMISSION[key];
              return !perm || hasDemoPermission(user.role, perm);
            }).map(({ href, label, key }) => {
              const Icon = ICONS[key];
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    active
                      ? "bg-[var(--df-primary-soft)] text-[var(--df-primary)] font-semibold"
                      : "text-[var(--df-muted)] hover:bg-[var(--df-surface-subtle)] hover:text-[var(--df-ink)]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[var(--df-border)] space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--df-ink)] truncate">
                  {user.name}
                </div>
                <div className="text-[11px] text-[var(--df-muted)] truncate">{user.role}</div>
              </div>
              <button
                type="button"
                onClick={toggleDark}
                aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
                className="p-1.5 rounded-lg border border-[var(--df-border)] text-[var(--df-muted)] hover:text-[var(--df-ink)] hover:bg-[var(--df-surface-subtle)] cursor-pointer transition"
              >
                {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--df-border)] hover:bg-[var(--df-surface-subtle)] text-xs font-medium text-[var(--df-ink)] cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 flex flex-col">
          <header className="bg-[var(--df-surface)]/85 backdrop-blur border-b border-[var(--df-border)] px-6 py-4 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-[var(--df-ink)] tracking-tight">{title}</h1>
              {subtitle && (
                <p className="text-xs text-[var(--df-muted)] mt-0.5">{subtitle}</p>
              )}
            </div>
          </header>

          <div className="flex-1 p-6 max-w-[1440px] w-full mx-auto space-y-6 df-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
