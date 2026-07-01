import "server-only";
import { revalidatePath } from "next/cache";

/** Discriminated result returned by every Server Action. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function ok<T>(data: T): ActionResult<T>;
export function ok(): ActionResult<undefined>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

export function fail(error: string): ActionResult<never> {
  return { ok: false, error };
}

/**
 * On-demand cache invalidation. Next 16 deprecated single-arg `revalidateTag`
 * (tag-based caching now requires Cache Components + `"use cache"`); we use the
 * stable `revalidatePath` to purge the public ISR pages precisely after a write.
 */

/** Invalidate a single league's public detail page. */
export function revalidateLeague(id: string): void {
  revalidatePath(`/leagues/${id}`);
}

/** Invalidate the public index (call on create / state change). */
export function revalidateIndex(): void {
  revalidatePath("/");
}

/** Postgres unique-violation SQLSTATE. */
export const PG_UNIQUE_VIOLATION = "23505";

export function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === PG_UNIQUE_VIOLATION
  );
}

export const TEAM_MIN = 3;
export const TEAM_MAX = 6;
