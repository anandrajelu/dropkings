import { beforeEach, describe, expect, it, vi } from "vitest";

// session.ts is server-only and imports Next request primitives. Stub them so
// the module can be exercised under Vitest (node env).
vi.mock("server-only", () => ({}));

// A persistent fake cookie jar shared across getSession() calls.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name)! } : undefined,
    set: (name: string, value: string) => {
      jar.set(name, value);
    },
  }),
}));

class RedirectError extends Error {}
const redirectMock = vi.fn((url: string) => {
  throw new RedirectError(url);
});
vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
}));

// argon2id hash of "test-password-123" (generated via scripts/hash-password.ts).
const HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$pzdlOgXQXl0QqPA4V5GaJQ$6OpWh+RTsAKZqSJA5XEFoKXVX9ifF5p4wRvfl3E7gYc";

beforeEach(() => {
  jar.clear();
  redirectMock.mockClear();
  process.env.ORGANIZER_EMAIL = "organizer@dropkings.test";
  process.env.ORGANIZER_PASSWORD_HASH = HASH;
  process.env.SESSION_SECRET = "test-session-secret-at-least-32-bytes-long";
});

describe("verifyCredentials", () => {
  it("accepts the correct email + password", async () => {
    const { verifyCredentials } = await import("./session");
    expect(
      await verifyCredentials("organizer@dropkings.test", "test-password-123"),
    ).toBe(true);
  });

  it("is case-insensitive on email", async () => {
    const { verifyCredentials } = await import("./session");
    expect(
      await verifyCredentials("Organizer@DropKings.test", "test-password-123"),
    ).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const { verifyCredentials } = await import("./session");
    expect(
      await verifyCredentials("organizer@dropkings.test", "wrong"),
    ).toBe(false);
  });

  it("rejects a wrong email", async () => {
    const { verifyCredentials } = await import("./session");
    expect(
      await verifyCredentials("intruder@dropkings.test", "test-password-123"),
    ).toBe(false);
  });
});

describe("session lifecycle", () => {
  it("createSession seals a cookie that getSession can read back", async () => {
    const { createSession, getSession, isAuthenticated } = await import(
      "./session"
    );

    expect(await isAuthenticated()).toBe(false);

    await createSession("organizer@dropkings.test");
    expect(jar.size).toBeGreaterThan(0); // a sealed cookie was written

    const session = await getSession();
    expect(session.isOrganizer).toBe(true);
    expect(session.email).toBe("organizer@dropkings.test");
    expect(await isAuthenticated()).toBe(true);
  });

  it("destroySession clears the session", async () => {
    const { createSession, destroySession, isAuthenticated } = await import(
      "./session"
    );
    await createSession("organizer@dropkings.test");
    expect(await isAuthenticated()).toBe(true);

    await destroySession();
    expect(await isAuthenticated()).toBe(false);
  });
});

describe("requireOrganizer guard", () => {
  it("redirects to login when unauthenticated", async () => {
    const { requireOrganizer } = await import("./session");
    await expect(requireOrganizer()).rejects.toBeInstanceOf(RedirectError);
    expect(redirectMock).toHaveBeenCalledWith("/admin/login");
  });

  it("passes through when authenticated", async () => {
    const { createSession, requireOrganizer } = await import("./session");
    await createSession("organizer@dropkings.test");
    const session = await requireOrganizer();
    expect(session.isOrganizer).toBe(true);
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
