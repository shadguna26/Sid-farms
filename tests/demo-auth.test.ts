import { describe, it, expect, beforeEach } from "vitest";
import {
  DEMO_ACCOUNTS,
  getDemoSession,
  hasDemoPermission,
  loginDemo,
  logoutDemo,
} from "@/lib/demo-auth";

describe("Frontend-only demo authentication", () => {
  beforeEach(() => {
    logoutDemo();
  });

  it("contains all three required demo accounts", () => {
    expect(DEMO_ACCOUNTS.map((a) => a.email)).toEqual([
      "admin@dairyflow.demo",
      "analyst@dairyflow.demo",
      "viewer@dairyflow.demo",
    ]);
  });

  it("authenticates Admin, Analyst, and Viewer with exact credentials", () => {
    const admin = loginDemo("admin@dairyflow.demo", "Admin@123");
    expect("user" in admin && admin.user.role).toBe("ADMIN");

    const analyst = loginDemo("analyst@dairyflow.demo", "Analyst@123");
    expect("user" in analyst && analyst.user.role).toBe("ANALYST");

    const viewer = loginDemo("viewer@dairyflow.demo", "Viewer@123");
    expect("user" in viewer && viewer.user.role).toBe("VIEWER");
  });

  it("rejects invalid credentials with a clear error message", () => {
    const res = loginDemo("admin@dairyflow.demo", "wrongpass");
    expect("error" in res).toBe(true);
    if ("error" in res) {
      expect(res.error).toMatch(/invalid email or password/i);
    }
  });

  it("enforces role-based permissions accurately", () => {
    // Admin: full access
    expect(hasDemoPermission("ADMIN", "manage_settings")).toBe(true);
    expect(hasDemoPermission("ADMIN", "upload")).toBe(true);
    expect(hasDemoPermission("ADMIN", "add_entry")).toBe(true);
    expect(hasDemoPermission("ADMIN", "manage_issues")).toBe(true);

    // Analyst: upload, add entries, manage issues (no settings)
    expect(hasDemoPermission("ANALYST", "upload")).toBe(true);
    expect(hasDemoPermission("ANALYST", "add_entry")).toBe(true);
    expect(hasDemoPermission("ANALYST", "manage_issues")).toBe(true);
    expect(hasDemoPermission("ANALYST", "manage_settings")).toBe(false);

    // Viewer: read-only dashboard, checks, map
    expect(hasDemoPermission("VIEWER", "view_dashboard")).toBe(true);
    expect(hasDemoPermission("VIEWER", "view_checks")).toBe(true);
    expect(hasDemoPermission("VIEWER", "view_map")).toBe(true);
    expect(hasDemoPermission("VIEWER", "upload")).toBe(false);
    expect(hasDemoPermission("VIEWER", "add_entry")).toBe(false);
    expect(hasDemoPermission("VIEWER", "manage_issues")).toBe(false);
    expect(hasDemoPermission("VIEWER", "manage_settings")).toBe(false);
  });

  it("returns null session when window is unavailable (SSR safety)", () => {
    expect(getDemoSession()).toBeNull();
  });
});
