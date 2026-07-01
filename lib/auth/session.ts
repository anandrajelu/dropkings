/**
 * Organizer session & guard (FR-AUTH-001..004, NFR-008, TDD §8).
 *
 * No database identity — the sole account lives in environment variables. A
 * sealed, HTTP-only, Secure, SameSite=Lax cookie carries the session claim.
 * There is no signup, reset, or recovery; rotation = redeploy with a new hash.
 */
import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getIronSession, type IronSession } from "iron-session";
import { verify } from "@node-rs/argon2";

export interface SessionData {
  isOrganizer: boolean;
  email?: string;
}

const COOKIE_NAME = "dropkings_session";

function sessionPassword(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set and at least 32 characters.");
  }
  return secret;
}

function sessionOptions() {
  return {
    password: sessionPassword(),
    cookieName: COOKIE_NAME,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
    },
  };
}

export async function getSession(): Promise<IronSession<SessionData>> {
  const store = await cookies();
  return getIronSession<SessionData>(store, sessionOptions());
}

/** Constant-time string comparison that doesn't leak length. */
function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Verify a login attempt against the env-var credentials. Always runs the argon2
 * verification (even on email mismatch) to avoid account-enumeration timing.
 */
export async function verifyCredentials(
  email: string,
  password: string,
): Promise<boolean> {
  const expectedEmail = process.env.ORGANIZER_EMAIL;
  const passwordHash = process.env.ORGANIZER_PASSWORD_HASH;
  if (!expectedEmail || !passwordHash) {
    throw new Error("ORGANIZER_EMAIL / ORGANIZER_PASSWORD_HASH are not set.");
  }

  const emailOk = safeEqual(
    email.trim().toLowerCase(),
    expectedEmail.trim().toLowerCase(),
  );

  let passwordOk = false;
  try {
    passwordOk = await verify(passwordHash, password);
  } catch {
    passwordOk = false;
  }

  return emailOk && passwordOk;
}

export async function createSession(email: string): Promise<void> {
  const session = await getSession();
  session.isOrganizer = true;
  session.email = email;
  await session.save();
}

export async function destroySession(): Promise<void> {
  const session = await getSession();
  session.destroy();
}

export async function isAuthenticated(): Promise<boolean> {
  const session = await getSession();
  return session.isOrganizer === true;
}

/**
 * Guard used at the top of the admin console layout and every admin action.
 * Redirects unauthenticated requests to the login page.
 */
export async function requireOrganizer(): Promise<IronSession<SessionData>> {
  const session = await getSession();
  if (!session.isOrganizer) {
    redirect("/admin/login");
  }
  return session;
}
