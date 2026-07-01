/**
 * Pure adapter: compute the group standings table from a fetched LeagueDetail.
 *
 * Lives outside `lib/db/queries.ts` so it can be imported by client components
 * without pulling the server-only DB client into the browser bundle. The
 * `LeagueDetail` import below is type-only (erased at build time).
 */

import { computeStandings, type StandingRow } from "@/lib/domain/standings";
import type { LeagueDetail } from "@/lib/db/queries";

export function standingsFromDetail(detail: LeagueDetail): StandingRow[] {
  return computeStandings(
    detail.teams.map((t) => ({
      id: t.id,
      displayName: t.displayName,
      manualRank: t.manualRank,
    })),
    detail.groupMatches.map((m) => ({
      id: m.id,
      teamAId: m.teamAId ?? "",
      teamBId: m.teamBId ?? "",
      games: m.games.map((g) => ({
        teamAPoints: g.teamAPoints,
        teamBPoints: g.teamBPoints,
      })),
    })),
  );
}
