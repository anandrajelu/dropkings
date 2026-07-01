import { describe, expect, it } from "vitest";
import {
  buildBracket,
  propagateWinner,
  qualifierCount,
  selectSeeds,
  vacateFeed,
  type Seed,
} from "./bracket";
import type { StandingRow } from "./standings";

/** Build a minimal StandingRow with an explicit rank for seeding tests. */
function row(teamId: string, rank: number): StandingRow {
  return {
    rank,
    teamId,
    displayName: teamId,
    played: 0,
    won: 0,
    lost: 0,
    gamesWon: 0,
    gamesLost: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    gameDiff: 0,
    pointDiff: 0,
    points: 0,
    manualRank: null,
  };
}

describe("qualifierCount", () => {
  it("is 2 for 3 teams and 4 for 4-6 teams", () => {
    expect(qualifierCount(3)).toBe(2);
    expect(qualifierCount(4)).toBe(4);
    expect(qualifierCount(5)).toBe(4);
    expect(qualifierCount(6)).toBe(4);
  });
});

describe("selectSeeds", () => {
  it("selects top 2 for a 3-team league", () => {
    const rows = [row("A", 1), row("B", 2), row("C", 3)];
    const res = selectSeeds(rows, 3);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.seeds.map((s) => s.teamId)).toEqual(["A", "B"]);
  });

  it("selects top 4 for 4/5/6-team leagues", () => {
    const rows6 = [
      row("A", 1),
      row("B", 2),
      row("C", 3),
      row("D", 4),
      row("E", 5),
      row("F", 6),
    ];
    const res = selectSeeds(rows6, 6);
    expect(res.ok).toBe(true);
    if (res.ok)
      expect(res.seeds.map((s) => s.teamId)).toEqual(["A", "B", "C", "D"]);
  });

  it("blocks on a cut-line tie (positions 4 and 5 share a rank)", () => {
    const rows = [
      row("A", 1),
      row("B", 2),
      row("C", 3),
      row("D", 4),
      row("E", 4), // tied with D across the cut line
      row("F", 6),
    ];
    const res = selectSeeds(rows, 6);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.needsManualRank).toBe(true);
      expect(res.tiedTeamIds.sort()).toEqual(["D", "E"]);
    }
  });

  it("blocks on a tie inside the seeding zone", () => {
    const rows = [
      row("A", 1),
      row("B", 2),
      row("C", 2), // tie within the top 4 (affects who plays whom)
      row("D", 4),
      row("E", 5),
      row("F", 6),
    ];
    const res = selectSeeds(rows, 6);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.tiedTeamIds.sort()).toEqual(["B", "C"]);
  });

  it("does NOT block on a tie entirely below the zone", () => {
    const rows = [
      row("A", 1),
      row("B", 2),
      row("C", 3),
      row("D", 4),
      row("E", 5),
      row("F", 5), // tie below the cut line — allowed to stay shared
    ];
    const res = selectSeeds(rows, 6);
    expect(res.ok).toBe(true);
    if (res.ok)
      expect(res.seeds.map((s) => s.teamId)).toEqual(["A", "B", "C", "D"]);
  });
});

describe("buildBracket", () => {
  it("3-team: a single Final of seed 1 vs seed 2", () => {
    const seeds: Seed[] = [
      { seed: 1, teamId: "A", displayName: "A" },
      { seed: 2, teamId: "B", displayName: "B" },
    ];
    const bracket = buildBracket(seeds);
    expect(bracket).toHaveLength(1);
    expect(bracket[0]).toMatchObject({
      bracketSlot: "F",
      koRound: "final",
      teamAId: "A",
      teamBId: "B",
      feedsSlot: null,
    });
  });

  it("4-team: SF1=1v4, SF2=2v3, both feeding an empty Final", () => {
    const seeds: Seed[] = [
      { seed: 1, teamId: "A", displayName: "A" },
      { seed: 2, teamId: "B", displayName: "B" },
      { seed: 3, teamId: "C", displayName: "C" },
      { seed: 4, teamId: "D", displayName: "D" },
    ];
    const bracket = buildBracket(seeds);
    expect(bracket).toHaveLength(3);

    const sf1 = bracket.find((m) => m.bracketSlot === "SF1")!;
    const sf2 = bracket.find((m) => m.bracketSlot === "SF2")!;
    const f = bracket.find((m) => m.bracketSlot === "F")!;

    expect(sf1).toMatchObject({ teamAId: "A", teamBId: "D", feedsSlot: "F", feedsPosition: 1 });
    expect(sf2).toMatchObject({ teamAId: "B", teamBId: "C", feedsSlot: "F", feedsPosition: 2 });
    expect(f).toMatchObject({ teamAId: null, teamBId: null, koRound: "final" });
  });

  it("never produces a quarterfinal or third-place match", () => {
    const seeds: Seed[] = [
      { seed: 1, teamId: "A", displayName: "A" },
      { seed: 2, teamId: "B", displayName: "B" },
      { seed: 3, teamId: "C", displayName: "C" },
      { seed: 4, teamId: "D", displayName: "D" },
    ];
    const slots = buildBracket(seeds).map((m) => m.bracketSlot);
    expect(slots.sort()).toEqual(["F", "SF1", "SF2"]);
  });
});

describe("propagation & vacate", () => {
  const seeds: Seed[] = [
    { seed: 1, teamId: "A", displayName: "A" },
    { seed: 2, teamId: "B", displayName: "B" },
    { seed: 3, teamId: "C", displayName: "C" },
    { seed: 4, teamId: "D", displayName: "D" },
  ];

  it("SF1 winner fills Final team_a; SF2 winner fills Final team_b", () => {
    let bracket = buildBracket(seeds);
    bracket = propagateWinner(bracket, "SF1", "A");
    bracket = propagateWinner(bracket, "SF2", "B");
    const f = bracket.find((m) => m.bracketSlot === "F")!;
    expect(f.teamAId).toBe("A");
    expect(f.teamBId).toBe("B");
  });

  it("clearing an SF vacates the Final slot it filled", () => {
    let bracket = buildBracket(seeds);
    bracket = propagateWinner(bracket, "SF1", "A");
    bracket = propagateWinner(bracket, "SF2", "B");
    bracket = vacateFeed(bracket, "SF1");
    const f = bracket.find((m) => m.bracketSlot === "F")!;
    expect(f.teamAId).toBeNull();
    expect(f.teamBId).toBe("B"); // SF2's contribution untouched
  });

  it("propagation is immutable (returns a new array)", () => {
    const bracket = buildBracket(seeds);
    const next = propagateWinner(bracket, "SF1", "A");
    expect(next).not.toBe(bracket);
    expect(bracket.find((m) => m.bracketSlot === "F")!.teamAId).toBeNull();
  });
});
