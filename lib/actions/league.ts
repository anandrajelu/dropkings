"use server";

import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { leagues, matches, teams } from "@/lib/db/schema";
import { getCurrentLeague } from "@/lib/db/queries";
import { requireOrganizer } from "@/lib/auth/session";
import { generatePairings } from "@/lib/domain/fixtures";
import {
  ActionResult,
  fail,
  isUniqueViolation,
  ok,
  revalidateIndex,
  revalidateLeague,
  TEAM_MAX,
  TEAM_MIN,
} from "./_shared";

const nameSchema = z
  .string()
  .trim()
  .min(1, "League name is required.")
  .max(120, "League name is too long.");

const structureSchema = z.enum(["single", "double"]);

/**
 * FR-LEAGUE-001/003: create a league. Blocked if a non-terminal league exists;
 * the DB partial unique index is the backstop.
 */
export async function createLeague(input: {
  name: string;
  structure: "single" | "double";
}): Promise<ActionResult<{ leagueId: string }>> {
  await requireOrganizer();

  const name = nameSchema.safeParse(input.name);
  if (!name.success) return fail(name.error.issues[0].message);
  const structure = structureSchema.safeParse(input.structure);
  if (!structure.success) return fail("Choose single or double round-robin.");

  const existing = await getCurrentLeague();
  if (existing) {
    return fail(
      "A league is already in progress. Complete or discard it before creating a new one.",
    );
  }

  try {
    const [created] = await db
      .insert(leagues)
      .values({ name: name.data, structure: structure.data, state: "setup" })
      .returning({ id: leagues.id });

    revalidateIndex();
    revalidateLeague(created.id);
    return ok({ leagueId: created.id });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return fail("A league is already in progress.");
    }
    throw err;
  }
}

/** FR-LEAGUE-002: set round-robin structure (editable until Start). */
export async function setStructure(
  leagueId: string,
  structure: "single" | "double",
): Promise<ActionResult> {
  await requireOrganizer();
  const parsed = structureSchema.safeParse(structure);
  if (!parsed.success) return fail("Choose single or double round-robin.");

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (league.state !== "setup") {
    return fail("Structure can only be changed during Setup.");
  }

  await db
    .update(leagues)
    .set({ structure: parsed.data })
    .where(eq(leagues.id, leagueId));

  revalidateLeague(leagueId);
  revalidateIndex();
  return ok();
}

/**
 * FR-LEAGUE-005 / FR-FIX-001: start the league. Requires Setup and 3–6 teams.
 * Locks the roster, generates the group round-robin, flips state to 'group'.
 */
export async function startLeague(
  leagueId: string,
): Promise<ActionResult> {
  await requireOrganizer();

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (league.state !== "setup") {
    return fail("Only a league in Setup can be started.");
  }

  const roster = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.leagueId, leagueId))
    .orderBy(asc(teams.createdAt), asc(teams.id));

  if (roster.length < TEAM_MIN || roster.length > TEAM_MAX) {
    return fail(
      `A league needs between ${TEAM_MIN} and ${TEAM_MAX} teams to start (currently ${roster.length}).`,
    );
  }

  const teamIds = roster.map((t) => t.id);
  const pairings = generatePairings(teamIds);

  // Single = one set; double = the set duplicated with meeting_number = 2.
  const rows: {
    leagueId: string;
    phase: "group";
    teamAId: string;
    teamBId: string;
    meetingNumber: number;
    orderIndex: number;
    status: "not_played";
  }[] = [];

  let order = 0;
  for (const [a, b] of pairings) {
    rows.push({
      leagueId,
      phase: "group",
      teamAId: a,
      teamBId: b,
      meetingNumber: 1,
      orderIndex: order++,
      status: "not_played",
    });
  }
  if (league.structure === "double") {
    for (const [a, b] of pairings) {
      rows.push({
        leagueId,
        phase: "group",
        teamAId: a,
        teamBId: b,
        meetingNumber: 2,
        orderIndex: order++,
        status: "not_played",
      });
    }
  }

  await db.transaction(async (tx) => {
    await tx.insert(matches).values(rows);
    await tx
      .update(leagues)
      .set({ state: "group", startedAt: new Date() })
      .where(eq(leagues.id, leagueId));
  });

  revalidateLeague(leagueId);
  revalidateIndex();
  return ok();
}

/**
 * FR-LEAGUE-006/007: mark the league Complete. Requires the knockout stage with
 * the Final recorded. Irreversible; requires explicit confirmation.
 */
export async function markComplete(
  leagueId: string,
  confirm: boolean,
): Promise<ActionResult> {
  await requireOrganizer();
  if (!confirm) return fail("Confirmation is required to complete the league.");

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (league.state !== "knockout") {
    return fail("Only a league in the knockout stage can be completed.");
  }

  const final = await db.query.matches.findFirst({
    where: and(eq(matches.leagueId, leagueId), eq(matches.bracketSlot, "F")),
  });
  if (!final || final.status !== "recorded") {
    return fail("Record the Final before completing the league.");
  }

  await db
    .update(leagues)
    .set({ state: "complete", completedAt: new Date() })
    .where(eq(leagues.id, leagueId));

  revalidateLeague(leagueId);
  revalidateIndex();
  return ok();
}

/**
 * FR-LEAGUE-008: discard the league from any non-terminal state → Abandoned.
 * Requires explicit confirmation.
 */
export async function discardLeague(
  leagueId: string,
  confirm: boolean,
): Promise<ActionResult> {
  await requireOrganizer();
  if (!confirm) return fail("Confirmation is required to discard the league.");

  const league = await db.query.leagues.findFirst({
    where: eq(leagues.id, leagueId),
  });
  if (!league) return fail("League not found.");
  if (!["setup", "group", "knockout"].includes(league.state)) {
    return fail("Only a non-terminal league can be discarded.");
  }

  await db
    .update(leagues)
    .set({ state: "abandoned", abandonedAt: new Date() })
    .where(eq(leagues.id, leagueId));

  revalidateLeague(leagueId);
  revalidateIndex();
  return ok();
}
