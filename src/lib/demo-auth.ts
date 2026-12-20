/**
 * Frontend-only DEMO authentication module.
 *
 * IMPORTANT: This is for demonstration purposes ONLY using hardcoded credentials.
 * It is NOT production security and has no backend session dependency.
 * Keep this interface modular so real backend authentication can replace it later.
 */

export type DemoRole = "ADMIN" | "ANALYST" | "VIEWER";

export interface DemoUser {
  id: string;
  email: string;
  name: string;
  role: DemoRole;
  description: string;
}

export interface DemoAccount extends DemoUser {
  password: string;
  roleLabel: string;
}

const SESSION_KEY = "dairyflow_demo_session";

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: "demo-admin",
    roleLabel: "Admin",
    email: "admin@dairyflow.demo",
    password: "Admin@123",
    name: "Ananya Rao",
    role: "ADMIN",
    description: "Full access",
  },
  {
    id: "demo-analyst",
    roleLabel: "Analyst",
    email: "analyst@dairyflow.demo",
    password: "Analyst@123",
    name: "Karthik Nair",
    role: "ANALYST",
    description: "Upload, add entry, fix issues",
  },
  {
    id: "demo-viewer",
    roleLabel: "Viewer",
    email: "viewer@dairyflow.demo",
    password: "Viewer@123",
    name: "Meera Reddy",
    role: "VIEWER",
    description: "Read-only checks & map",
  },
];

export type DemoPermission =
  | "view_dashboard"
  | "view_checks"
  | "view_map"
  | "upload"
  | "add_entry"
  | "manage_issues"
  | "view_data"
  | "manage_settings";

const ROLE_PERMISSIONS: Record<DemoRole, DemoPermission[]> = {
  ADMIN: [
    "view_dashboard",
    "view_checks",
    "view_map",
    "upload",
    "add_entry",
    "manage_issues",
    "view_data",
    "manage_settings",
  ],
  ANALYST: [
    "view_dashboard",
    "view_checks",
    "view_map",
    "upload",
    "add_entry",
    "manage_issues",
    "view_data",
  ],
  VIEWER: ["view_dashboard", "view_checks", "view_map"],
};

export function hasDemoPermission(role: DemoRole, permission: DemoPermission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function loginDemo(
  email: string,
  password: string
): { user: DemoUser } | { error: string } {
  const normalizedEmail = email.trim().toLowerCase();
  const match = DEMO_ACCOUNTS.find(
    (acc) => acc.email.toLowerCase() === normalizedEmail && acc.password === password
  );

  if (!match) {
    return {
      error:
        "Invalid email or password. Please use one of the demo accounts below.",
    };
  }

  const user: DemoUser = {
    id: match.id,
    email: match.email,
    name: match.name,
    role: match.role,
    description: match.description,
  };

  if (typeof window !== "undefined") {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }

  return { user };
}

export function getDemoSession(): DemoUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DemoUser>;
    if (
      parsed &&
      typeof parsed.email === "string" &&
      typeof parsed.name === "string" &&
      (parsed.role === "ADMIN" || parsed.role === "ANALYST" || parsed.role === "VIEWER")
    ) {
      return parsed as DemoUser;
    }
    return null;
  } catch {
    return null;
  }
}

export function logoutDemo(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(SESSION_KEY);
  }
}
