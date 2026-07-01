/**
 * Thin, typed read helpers used by RSC and Server Actions (TDD §2).
 * Reads only — mutations live in the action tasks.
 */

import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "./client";
import { games, leagues, matches, teams } from "./schema";
import type { Game, League, Match, Team } from "./schema";
import type { StandingRow } from "@/lib/domain/standings";
import { standingsFromDetail } from "@/lib/standings-view";

const NON_TERMINAL = ["setup", "group", "knockout"] as const;
const TERMINAL = ["complete", "abandoned"] as const;

export type MatchWithGames = Match & { games: Game[] };

export type LeagueDetail = {
  league: League;
  teams: Team[];
  groupMatches: MatchWithGames[];
  knockoutMatches: MatchWithGames[];
};

/** The single current non-terminal league, if one exists. */
export async function getCurrentLeague(): Promise<League | null> {
  const rows = await db
    .select()
    .from(leagues)
    .where(inArray(leagues.state, [...NON_TERMINAL]))
    .limit(1);
  return rows[0] ?? null;
}

/** Index data: the current league plus the terminal archive (newest first). */
export async function listLeaguesForIndex(): Promise<{
  current: League | null;
  archived: League[];
}> {
  const current = await getCurrentLeague();
  const archived = await db
    .select()
    .from(leagues)
    .where(inArray(leagues.state, [...TERMINAL]))
    .orderBy(desc(leagues.completedAt), desc(leagues.abandonedAt), desc(leagues.createdAt));
  return { current, archived };
}

/** Every league (for the sitemap). */
export async function listAllLeagues(): Promise<League[]> {
  return db.select().from(leagues).orderBy(desc(leagues.createdAt));
}

/** Full detail for one league: teams + matches (with games), split by phase. */
export async function getLeagueDetail(
  leagueId: string,
): Promise<LeagueDetail | null> {
  const leagueRows = await db
    .select()
    .from(leagues)
    .where(eq(leagues.id, leagueId))
    .limit(1);
  const league = leagueRows[0];
  if (!league) return null;

  const teamRows = await db
    .select()
    .from(teams)
    .where(eq(teams.leagueId, leagueId))
    .orderBy(asc(teams.createdAt), asc(teams.id));

  const matchRows = await db
    .select()
    .from(matches)
    .where(eq(matches.leagueId, leagueId));

  const matchIds = matchRows.map((m) => m.id);
  const gameRows = matchIds.length
    ? await db
        .select()
        .from(games)
        .where(inArray(games.matchId, matchIds))
        .orderBy(asc(games.gameNumber))
    : [];

  const gamesByMatch = new Map<string, Game[]>();
  for (const g of gameRows) {
    const list = gamesByMatch.get(g.matchId) ?? [];
    list.push(g);
    gamesByMatch.set(g.matchId, list);
  }

  const withGames = (m: Match): MatchWithGames => ({
    ...m,
    games: gamesByMatch.get(m.id) ?? [],
  });

  const groupMatches = matchRows
    .filter((m) => m.phase === "group")
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
    .map(withGames);

  const knockoutMatches = matchRows
    .filter((m) => m.phase === "knockout")
    .map(withGames);

  return { league, teams: teamRows, groupMatches, knockoutMatches };
}

/** Compute the group standings table for a fetched league detail. */
export function standingsFor(detail: LeagueDetail): StandingRow[] {
  return standingsFromDetail(detail);
}

export { NON_TERMINAL, TERMINAL };
