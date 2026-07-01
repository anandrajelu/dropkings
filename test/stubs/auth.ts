// Stub for `@/lib/auth/session` under the integration test runner: the
// organizer is always authenticated so action logic/guards can be exercised.
export async function requireOrganizer() {
  return { isOrganizer: true, email: "organizer@test" };
}
export async function getSession() {
  return { isOrganizer: true, email: "organizer@test" };
}
export async function isAuthenticated() {
  return true;
}
export async function createSession() {}
export async function destroySession() {}
export async function verifyCredentials() {
  return true;
}
