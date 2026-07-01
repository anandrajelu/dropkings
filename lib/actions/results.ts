"use server";

import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { games, leagues, matches } from "@/lib/db/schema";
import type { Match } from "@/lib/db/schema";
import { requireOrganizer } from "@/lib/auth/session";
import { validateMatch, type GameScore } from "@/lib/domain/validation";
import { ActionResult, fail, ok, revalidateLeague } from "./_shared";

type LeagueRow = typeof leagues.$inferSelect;

/** State guard for entering/clearing a result on a match in either phase. */
function resultStateError(league: LeagueRow, match: Match): string | null {
  if (match.phase === "group") {
    if (league.state !== "group") {
      return "Group results can only be entered during the group stage.";
    }
    if (!league.fixturesLocked) {
      return "Lock the fixtures before entering results.";
    }
    return null;
  }
  // knockout
  if (league.state !== "knockout") {
    return "Knockout results can only be entered during the playoff.";
  }
  return null;
}

/**
 * The knockout dependency rule (FR-KO-007): a fed semifinal cannot be changed
 * while the Final it feeds already has a recorded result — the Final must be
 * cleared first. Returns a precise error naming the blocker, or null.
 */
async function dependencyBlock(match: Match): Promise<string | null> {
  if (match.phase !== "knockout" || !match.feedsSlot) return null;
  const target = await db.query.matches.findFirst({
    where: and(
      eq(matches.leagueId, match.leagueId),
      eq(matches.bracketSlot, match.feedsSlot),
    ),
  });
  if (target && target.status === "recorded") {
    return "Clear the Final result before changing this semifinal.";
  }
  return null;
}

async function loadMatchAndLeague(matchId: string) {
  const match = await db.query.matches.findFirst({
    where: eq(matches.id, matchId),
  });
  if (!match) return null;
  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, match.leagueId),
  });
  if (!league) return null;
  return { match, league };
}

/**
 * Record (or replace) a match result. Validates the score (FR-RESULT-002);
 * invalid input is rejected and nothing is persisted. Derives winner + status.
 * For knockout matches, propagates the winner into the slot it feeds.
 */
export async function recordResult(
  matchId: string,
  scores: GameScore[],
): Promise<ActionResult> {
  await requireOrganizer();

  const loaded = await loadMatchAndLeague(matchId);
  if (!loaded) return fail("Match not found.");
  const { match, league } = loaded;

  const stateErr = resultStateError(league, match);
  if (stateErr) return fail(stateErr);

  if (match.phase === "knockout" && (!match.teamAId || !match.teamBId)) {
    return fail("Both teams must be decided before recording this match.");
  }

  const depErr = await dependencyBlock(match);
  if (depErr) return fail(depErr);

  const validation = validateMatch(scores);
  if (!validation.ok) return fail(validation.reason);

  const winnerTeamId =
    validation.winnerSide === "a" ? match.teamAId : match.teamBId;

  await db.transaction(async (tx) => {
    await tx.delete(games).where(eq(games.matchId, matchId));
    await tx.insert(games).values(
      scores.map((s, i) => ({
        matchId,
        gameNumber: i + 1,
        teamAPoints: s.a,
        teamBPoints: s.b,
      })),
    );
    await tx
      .update(matches)
      .set({ status: "recorded", winnerTeamId })
      .where(eq(matches.id, matchId));

    // Knockout propagation: winner advances into the fed slot.
    if (match.phase === "knockout" && match.feedsSlot && winnerTeamId) {
      const set =
        match.feedsPosition === 1
          ? { teamAId: winnerTeamId }
          : { teamBId: winnerTeamId };
      await tx
        .update(matches)
        .set(set)
        .where(
          and(
            eq(matches.leagueId, match.leagueId),
            eq(matches.bracketSlot, match.feedsSlot),
          ),
        );
    }
  });

  revalidateLeague(match.leagueId);
  return ok();
}

/** FR-RESULT-004: edit a recorded result. Same replace semantics as record. */
export async function editResult(
  matchId: string,
  scores: GameScore[],
): Promise<ActionResult> {
  return recordResult(matchId, scores);
}

/** FR-RESULT-004: clear a result back to "not played". */
export async function clearResult(matchId: string): Promise<ActionResult> {
  await requireOrganizer();

  const loaded = await loadMatchAndLeague(matchId);
  if (!loaded) return fail("Match not found.");
  const { match, league } = loaded;

  const stateErr = resultStateError(league, match);
  if (stateErr) return fail(stateErr);

  const depErr = await dependencyBlock(match);
  if (depErr) return fail(depErr);

  await db.transaction(async (tx) => {
    await tx.delete(games).where(eq(games.matchId, matchId));
    await tx
      .update(matches)
      .set({ status: "not_played", winnerTeamId: null })
      .where(eq(matches.id, matchId));

    // Knockout: vacate the slot this match had filled.
    if (match.phase === "knockout" && match.feedsSlot) {
      const set =
        match.feedsPosition === 1 ? { teamAId: null } : { teamBId: null };
      await tx
        .update(matches)
        .set(set)
        .where(
          and(
            eq(matches.leagueId, match.leagueId),
            eq(matches.bracketSlot, match.feedsSlot),
          ),
        );
    }
  });

  revalidateLeague(match.leagueId);
  return ok();
}
