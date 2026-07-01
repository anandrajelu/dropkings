/**
 * Qualifier selection, seeding & knockout bracket build + winner propagation
 * (FR-KO-002/003/004/006, FR-STAND-007, TDD §5.2–5.4).
 *
 * Never generates quarterfinals or a third-place match.
 *
 * Pure: no DB / IO.
 */

import type { StandingRow } from "./standings";

export type BracketSlot = "SF1" | "SF2" | "F";
export type KoRound = "semifinal" | "final";

export type BracketMatch = {
  bracketSlot: BracketSlot;
  koRound: KoRound;
  teamAId: string | null;
  teamBId: string | null;
  /** Slot this match's winner advances into (null for the Final itself). */
  feedsSlot: BracketSlot | null;
  /** 1 → target team_a, 2 → target team_b. */
  feedsPosition: 1 | 2 | null;
};

export type Seed = { seed: number; teamId: string; displayName: string };

export type SeedingResult =
  | { ok: true; seeds: Seed[] }
  | { ok: false; needsManualRank: true; tiedTeamIds: string[]; reason: string };

/** FR-KO-002: 3 teams qualify the top 2; 4–6 teams qualify the top 4. */
export function qualifierCount(teamCount: number): number {
  return teamCount === 3 ? 2 : 4;
}

/**
 * Select the strictly-ordered seed list from final group standings.
 *
 * Blocks (signals "needs manual_rank") when a tie sits INSIDE the seeding zone
 * (positions 1..qc) or straddles the cut line (position qc vs qc+1). Ties that
 * sit entirely BELOW the zone may stay shared (A-11) and do not block.
 *
 * `rows` must be the sorted standings (as returned by computeStandings); shared
 * ranks indicate unresolved ties. Setting manual_rank on the tied teams and
 * recomputing standings resolves the block.
 */
export function selectSeeds(
  rows: StandingRow[],
  teamCount: number,
): SeedingResult {
  const qc = qualifierCount(teamCount);
  if (rows.length < qc) {
    return {
      ok: false,
      needsManualRank: true,
      tiedTeamIds: [],
      reason: `Need at least ${qc} ranked teams to seed the bracket.`,
    };
  }

  const tied = new Set<string>();

  // Tie inside the zone: any two of the first qc rows share a rank.
  for (let i = 1; i < qc; i++) {
    if (rows[i].rank === rows[i - 1].rank) {
      tied.add(rows[i - 1].teamId);
      tied.add(rows[i].teamId);
    }
  }

  // Cut-line tie: position qc and position qc+1 share a rank.
  if (rows.length > qc && rows[qc - 1].rank === rows[qc].rank) {
    // Collect everyone sharing that boundary rank.
    const boundaryRank = rows[qc - 1].rank;
    for (const r of rows) {
      if (r.rank === boundaryRank) tied.add(r.teamId);
    }
  }

  if (tied.size > 0) {
    return {
      ok: false,
      needsManualRank: true,
      tiedTeamIds: [...tied],
      reason:
        "A tie affects the qualification/seeding zone. Set a manual order before building the bracket.",
    };
  }

  const seeds: Seed[] = rows.slice(0, qc).map((r, i) => ({
    seed: i + 1,
    teamId: r.teamId,
    displayName: r.displayName,
  }));
  return { ok: true, seeds };
}

/**
 * Build the bracket rows from an ordered seed list.
 *  - 2 seeds → a single Final (seed1 vs seed2).
 *  - 4 seeds → SF1 (seed1 v seed4) and SF2 (seed2 v seed3), both feeding the
 *    Final; Final starts with empty slots.
 */
export function buildBracket(seeds: Seed[]): BracketMatch[] {
  const bySeed = [...seeds].sort((a, b) => a.seed - b.seed);

  if (bySeed.length === 2) {
    return [
      {
        bracketSlot: "F",
        koRound: "final",
        teamAId: bySeed[0].teamId,
        teamBId: bySeed[1].teamId,
        feedsSlot: null,
        feedsPosition: null,
      },
    ];
  }

  if (bySeed.length === 4) {
    return [
      {
        bracketSlot: "SF1",
        koRound: "semifinal",
        teamAId: bySeed[0].teamId, // seed 1
        teamBId: bySeed[3].teamId, // seed 4
        feedsSlot: "F",
        feedsPosition: 1,
      },
      {
        bracketSlot: "SF2",
        koRound: "semifinal",
        teamAId: bySeed[1].teamId, // seed 2
        teamBId: bySeed[2].teamId, // seed 3
        feedsSlot: "F",
        feedsPosition: 2,
      },
      {
        bracketSlot: "F",
        koRound: "final",
        teamAId: null,
        teamBId: null,
        feedsSlot: null,
        feedsPosition: null,
      },
    ];
  }

  throw new Error(
    `buildBracket expects 2 or 4 seeds, received ${bySeed.length}.`,
  );
}

/**
 * Propagate a semifinal winner into the slot it feeds. Returns a new bracket
 * array (immutable). No-op if the source slot does not feed anywhere.
 */
export function propagateWinner(
  bracket: BracketMatch[],
  sourceSlot: BracketSlot,
  winnerTeamId: string,
): BracketMatch[] {
  const source = bracket.find((m) => m.bracketSlot === sourceSlot);
  if (!source || !source.feedsSlot || !source.feedsPosition) return bracket;

  return bracket.map((m) => {
    if (m.bracketSlot !== source.feedsSlot) return m;
    return source.feedsPosition === 1
      ? { ...m, teamAId: winnerTeamId }
      : { ...m, teamBId: winnerTeamId };
  });
}

/**
 * Vacate the slot a semifinal had filled (used when an SF result is cleared).
 * Returns a new bracket array (immutable).
 */
export function vacateFeed(
  bracket: BracketMatch[],
  sourceSlot: BracketSlot,
): BracketMatch[] {
  const source = bracket.find((m) => m.bracketSlot === sourceSlot);
  if (!source || !source.feedsSlot || !source.feedsPosition) return bracket;

  return bracket.map((m) => {
    if (m.bracketSlot !== source.feedsSlot) return m;
    return source.feedsPosition === 1
      ? { ...m, teamAId: null }
      : { ...m, teamBId: null };
  });
}
