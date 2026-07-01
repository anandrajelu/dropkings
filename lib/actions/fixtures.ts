"use server";

import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { leagues, matches } from "@/lib/db/schema";
import { requireOrganizer } from "@/lib/auth/session";
import { ActionResult, fail, ok, revalidateLeague } from "./_shared";

/**
 * FR-FIX-003: reorder the group fixture display order. Allowed only during the
 * group stage before fixtures are locked. Matchups are immutable — this rewrites
 * `order_index` only. `orderedMatchIds` must be exactly the league's group
 * matches in their new order.
 */
export async function reorderFixtures(
  leagueId: string,
  orderedMatchIds: string[],
): Promise<ActionResult> {
  await requireOrganizer();

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (league.state !== "group") {
    return fail("Fixtures can only be reordered during the group stage.");
  }
  if (league.fixturesLocked) {
    return fail("Fixtures are locked and can no longer be reordered.");
  }

  const groupMatches = await db
    .select({ id: matches.id })
    .from(matches)
    .where(eq(matches.leagueId, leagueId))
    .orderBy(asc(matches.orderIndex));
  const groupIds = groupMatches
    .map((m) => m.id)
    .filter(Boolean) as string[];

  const sameSet =
    orderedMatchIds.length === groupIds.length &&
    new Set(orderedMatchIds).size === groupIds.length &&
    orderedMatchIds.every((id) => groupIds.includes(id));
  if (!sameSet) {
    return fail("The reorder list must contain exactly the group fixtures.");
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedMatchIds.length; i++) {
      await tx
        .update(matches)
        .set({ orderIndex: i })
        .where(eq(matches.id, orderedMatchIds[i]));
    }
  });

  revalidateLeague(leagueId);
  return ok();
}

/**
 * FR-FIX-005: lock fixtures. Irreversible; ends reordering and enables result
 * entry. Allowed only during the group stage and only once.
 */
export async function lockFixtures(leagueId: string): Promise<ActionResult> {
  await requireOrganizer();

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (league.state !== "group") {
    return fail("Fixtures can only be locked during the group stage.");
  }
  if (league.fixturesLocked) {
    return fail("Fixtures are already locked.");
  }

  await db
    .update(leagues)
    .set({ fixturesLocked: true })
    .where(eq(leagues.id, leagueId));

  revalidateLeague(leagueId);
  return ok();
}
