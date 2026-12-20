import Link from "next/link";
import { Home, AlertCircle } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="df-card p-8 max-w-md w-full text-center space-y-4">
        <div className="w-10 h-10 rounded-xl bg-[var(--df-primary-soft)] text-[var(--df-primary)] flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <h1 className="text-lg font-bold text-[var(--df-ink)]">Page not found (404)</h1>
        <p className="text-xs text-[var(--df-muted)]">
          That route does not exist in DairyFlow. Use the sidebar or return to Home.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--df-primary)] hover:bg-[var(--df-primary-hover)] text-white text-xs font-semibold transition"
        >
          <Home className="w-3.5 h-3.5" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}
