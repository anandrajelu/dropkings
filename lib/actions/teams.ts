"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { leagues, teams } from "@/lib/db/schema";
import { requireOrganizer } from "@/lib/auth/session";
import {
  ActionResult,
  fail,
  ok,
  revalidateIndex,
  revalidateLeague,
  TEAM_MAX,
} from "./_shared";

const playerSchema = z
  .string()
  .trim()
  .min(1, "Both player names are required.")
  .max(60, "Player name is too long.");

function displayName(p1: string, p2: string): string {
  return `${p1} & ${p2}`;
}

/**
 * FR-TEAM-001/002/005: add a team (two free-text player names, auto display
 * name). Setup only; capped at the app-layer team max. No de-duplication.
 */
export async function addTeam(
  leagueId: string,
  player1: string,
  player2: string,
): Promise<ActionResult<{ teamId: string }>> {
  await requireOrganizer();

  const p1 = playerSchema.safeParse(player1);
  const p2 = playerSchema.safeParse(player2);
  if (!p1.success) return fail(p1.error.issues[0].message);
  if (!p2.success) return fail(p2.error.issues[0].message);

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (league.state !== "setup") {
    return fail("Teams can only be changed during Setup.");
  }

  const current = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.leagueId, leagueId));
  if (current.length >= TEAM_MAX) {
    return fail(`A league can have at most ${TEAM_MAX} teams.`);
  }

  const [created] = await db
    .insert(teams)
    .values({
      leagueId,
      player1Name: p1.data,
      player2Name: p2.data,
      displayName: displayName(p1.data, p2.data),
    })
    .returning({ id: teams.id });

  revalidateLeague(leagueId);
  revalidateIndex();
  return ok({ teamId: created.id });
}

/** FR-TEAM-005: edit a team's player names (Setup only). */
export async function editTeam(
  teamId: string,
  player1: string,
  player2: string,
): Promise<ActionResult> {
  await requireOrganizer();

  const p1 = playerSchema.safeParse(player1);
  const p2 = playerSchema.safeParse(player2);
  if (!p1.success) return fail(p1.error.issues[0].message);
  if (!p2.success) return fail(p2.error.issues[0].message);

  const team = await db.query.teams.findFirst({ where: eq(teams.id, teamId) });
  if (!team) return fail("Team not found.");

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, team.leagueId),
  });
  if (!league || league.state !== "setup") {
    return fail("Teams can only be changed during Setup.");
  }

  await db
    .update(teams)
    .set({
      player1Name: p1.data,
      player2Name: p2.data,
      displayName: displayName(p1.data, p2.data),
    })
    .where(eq(teams.id, teamId));

  revalidateLeague(team.leagueId);
  revalidateIndex();
  return ok();
}

/** FR-TEAM-005: remove a team (Setup only). */
export async function removeTeam(teamId: string): Promise<ActionResult> {
  await requireOrganizer();

  const team = await db.query.teams.findFirst({ where: eq(teams.id, teamId) });
  if (!team) return fail("Team not found.");

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, team.leagueId),
  });
  if (!league || league.state !== "setup") {
    return fail("Teams can only be changed during Setup.");
  }

  await db.delete(teams).where(eq(teams.id, teamId));

  revalidateLeague(team.leagueId);
  revalidateIndex();
  return ok();
}
