/**
 * Group standings computation (FR-STAND-001..007, TDD §7).
 *
 * Computed purely from the GROUP-phase recorded matches/games. Knockout results
 * must never move this table (FR-STAND-001) — the caller passes group matches only.
 *
 * Ranking keys (no head-to-head, FR-STAND-005):
 *   1. points  = won × 2     (desc)
 *   2. gameDiff = gamesWon − gamesLost   (desc)
 *   3. pointDiff = pointsFor − pointsAgainst   (desc)
 * Teams still level receive a SHARED rank during the group stage. When a
 * `manualRank` is set (seeding zone / Complete) it overrides to a strict order.
 *
 * Pure: no DB / IO.
 */

export type StandingGame = { teamAPoints: number; teamBPoints: number };

export type StandingMatch = {
  id: string;
  teamAId: string;
  teamBId: string;
  /** Recorded games for the match; empty/absent means not played. */
  games: StandingGame[];
};

export type StandingTeam = {
  id: string;
  displayName: string;
  manualRank?: number | null;
};

export type StandingRow = {
  rank: number;
  teamId: string;
  displayName: string;
  played: number;
  won: number;
  lost: number;
  gamesWon: number;
  gamesLost: number;
  pointsFor: number;
  pointsAgainst: number;
  gameDiff: number;
  pointDiff: number;
  points: number;
  manualRank: number | null;
};

type Accumulator = Omit<StandingRow, "rank" | "gameDiff" | "pointDiff" | "points">;

export function computeStandings(
  teams: StandingTeam[],
  matches: StandingMatch[],
): StandingRow[] {
  const acc = new Map<string, Accumulator>();
  for (const t of teams) {
    acc.set(t.id, {
      teamId: t.id,
      displayName: t.displayName,
      played: 0,
      won: 0,
      lost: 0,
      gamesWon: 0,
      gamesLost: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      manualRank: t.manualRank ?? null,
    });
  }

  for (const m of matches) {
    if (!m.games || m.games.length < 2) continue; // not recorded
    const a = acc.get(m.teamAId);
    const b = acc.get(m.teamBId);
    if (!a || !b) continue;

    let aGames = 0;
    let bGames = 0;
    let aPoints = 0;
    let bPoints = 0;
    for (const g of m.games) {
      aPoints += g.teamAPoints;
      bPoints += g.teamBPoints;
      if (g.teamAPoints > g.teamBPoints) aGames++;
      else bGames++;
    }

    a.played++;
    b.played++;
    a.gamesWon += aGames;
    a.gamesLost += bGames;
    b.gamesWon += bGames;
    b.gamesLost += aGames;
    a.pointsFor += aPoints;
    a.pointsAgainst += bPoints;
    b.pointsFor += bPoints;
    b.pointsAgainst += aPoints;

    if (aGames > bGames) {
      a.won++;
      b.lost++;
    } else {
      b.won++;
      a.lost++;
    }
  }

  const rows: StandingRow[] = [...acc.values()].map((r) => ({
    ...r,
    points: r.won * 2,
    gameDiff: r.gamesWon - r.gamesLost,
    pointDiff: r.pointsFor - r.pointsAgainst,
    rank: 0,
  }));

  rows.sort(compareRows);
  assignRanks(rows);
  return rows;
}

/** Returns 0 only for a genuine tie (→ shared rank). manualRank breaks ties. */
export function compareRows(x: StandingRow, y: StandingRow): number {
  if (x.points !== y.points) return y.points - x.points;
  if (x.gameDiff !== y.gameDiff) return y.gameDiff - x.gameDiff;
  if (x.pointDiff !== y.pointDiff) return y.pointDiff - x.pointDiff;
  const xm = x.manualRank ?? Infinity;
  const ym = y.manualRank ?? Infinity;
  if (xm !== ym) return xm - ym;
  return 0;
}

/** Competition ranking (1, 2, 2, 4): tied rows share the lower rank number. */
function assignRanks(sorted: StandingRow[]): void {
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && compareRows(sorted[i - 1], sorted[i]) === 0) {
      sorted[i].rank = sorted[i - 1].rank;
    } else {
      sorted[i].rank = i + 1;
    }
  }
}
