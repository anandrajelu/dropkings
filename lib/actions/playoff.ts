"use server";

import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { leagues, matches, teams } from "@/lib/db/schema";
import { getLeagueDetail, standingsFor } from "@/lib/db/queries";
import { requireOrganizer } from "@/lib/auth/session";
import { buildBracket, selectSeeds } from "@/lib/domain/bracket";
import {
  ActionResult,
  fail,
  ok,
  revalidateIndex,
  revalidateLeague,
} from "./_shared";

/**
 * Resolve a qualification/seeding-zone tie by writing manual_rank in the chosen
 * order. `orderedTeamIds` lists the tied teams in the organizer's preferred
 * order. Allowed during the group stage (before the playoff is built).
 */
export async function setSeedOrder(
  leagueId: string,
  orderedTeamIds: string[],
): Promise<ActionResult> {
  await requireOrganizer();

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (league.state !== "group") {
    return fail("Seeding can only be set while the group stage is active.");
  }

  const roster = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.leagueId, leagueId));
  const valid = new Set(roster.map((t) => t.id));
  if (!orderedTeamIds.every((id) => valid.has(id))) {
    return fail("Unknown team in the seeding order.");
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < orderedTeamIds.length; i++) {
      await tx
        .update(teams)
        .set({ manualRank: i + 1 })
        .where(eq(teams.id, orderedTeamIds[i]));
    }
  });

  revalidateLeague(leagueId);
  return ok();
}

/**
 * Start the playoff (FR-KO-001..004). Requires: group stage, every group match
 * recorded, and a strict qualification/seeding order (unresolved zone ties block
 * — resolve via setSeedOrder). Builds the bracket and flips state to knockout.
 */
export async function startPlayoff(
  leagueId: string,
  confirm: boolean,
): Promise<ActionResult> {
  await requireOrganizer();
  if (!confirm) return fail("Confirmation is required to start the playoff.");

  const detail = await getLeagueDetail(leagueId);
  if (!detail) return fail("League not found.");
  if (detail.league.state !== "group") {
    return fail("The playoff can only be started from the group stage.");
  }

  if (detail.groupMatches.length === 0) {
    return fail("No group fixtures exist.");
  }
  if (!detail.groupMatches.every((m) => m.status === "recorded")) {
    return fail("Every group match must be recorded before the playoff.");
  }

  const standings = standingsFor(detail);
  const seeding = selectSeeds(standings, detail.teams.length);
  if (!seeding.ok) {
    return fail(seeding.reason);
  }

  const bracket = buildBracket(seeding.seeds);

  await db.transaction(async (tx) => {
    await tx.insert(matches).values(
      bracket.map((b) => ({
        leagueId,
        phase: "knockout" as const,
        teamAId: b.teamAId,
        teamBId: b.teamBId,
        koRound: b.koRound,
        bracketSlot: b.bracketSlot,
        feedsSlot: b.feedsSlot,
        feedsPosition: b.feedsPosition,
        status: "not_played" as const,
      })),
    );
    await tx
      .update(leagues)
      .set({ state: "knockout", playoffStartedAt: new Date() })
      .where(eq(leagues.id, leagueId));
  });

  revalidateLeague(leagueId);
  revalidateIndex();
  return ok();
}
