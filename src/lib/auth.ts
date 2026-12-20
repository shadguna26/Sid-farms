import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

export type UserRole = "ADMIN" | "ANALYST" | "VIEWER";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export const SESSION_COOKIE_NAME = "dairyflow_session";

// Sliding-window in-memory rate limiter for login attempts
const loginAttempts = new Map<string, number[]>();

export function checkLoginRateLimit(key: string, maxAttempts = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const timestamps = (loginAttempts.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxAttempts) {
    loginAttempts.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  loginAttempts.set(key, timestamps);
  return true;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
  await prisma.session.create({
    data: { token, userId, expiresAt },
  });
  return token;
}

export async function destroySession(token: string): Promise<void> {
  await prisma.session.deleteMany({ where: { token } });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    // Allow frontend-only demo authentication to read/use demo data when DEMO_MODE is enabled.
    if (process.env.DEMO_MODE === "true") {
      return {
        id: "demo-admin",
        email: "admin@dairyflow.demo",
        name: "Ananya Rao",
        role: "ADMIN",
      };
    }
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role as UserRole,
  };
}

export function canPerformAction(role: UserRole, action: "WRITE" | "ADMIN" | "READ"): boolean {
  if (action === "READ") return true;
  if (action === "WRITE") return role === "ADMIN" || role === "ANALYST";
  return role === "ADMIN";
}

/**
 * Basic CSRF origin check for browser-cookie-authenticated state-changing requests.
 */
export function verifyCsrfOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients or same-origin without Origin header
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

export function checkConnectorApiKey(request: Request): boolean {
  const provided = request.headers.get("x-api-key") || "";
  const expected = process.env.CONNECTOR_API_KEY || "dairyflow-sim-key-2026";
  if (!provided || provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

export async function verifyConnectorApiKeyInDb(request: Request): Promise<{ ok: boolean; keyHash: string }> {
  const provided = request.headers.get("x-api-key") || "";
  if (!provided) return { ok: false, keyHash: "" };
  const keyHash = hashApiKey(provided);
  const dbKey = await prisma.apiKey.findFirst({ where: { keyHash, active: true } });
  if (dbKey) return { ok: true, keyHash };
  // Fallback to env comparison if DB table not seeded yet
  return { ok: checkConnectorApiKey(request), keyHash };
}
