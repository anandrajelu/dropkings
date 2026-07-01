import { describe, expect, it } from "vitest";
import {
  computeStandings,
  type StandingMatch,
  type StandingTeam,
} from "./standings";

const teams: StandingTeam[] = [
  { id: "A", displayName: "Team A" },
  { id: "B", displayName: "Team B" },
  { id: "C", displayName: "Team C" },
  { id: "D", displayName: "Team D" },
];

function match(
  id: string,
  a: string,
  b: string,
  games: [number, number][],
): StandingMatch {
  return {
    id,
    teamAId: a,
    teamBId: b,
    games: games.map(([teamAPoints, teamBPoints]) => ({
      teamAPoints,
      teamBPoints,
    })),
  };
}

describe("computeStandings", () => {
  it("produces a clean order by points", () => {
    // A beats B, A beats C, B beats C -> A 2w, B 1w, C 0w
    const matches = [
      match("m1", "A", "B", [
        [21, 10],
        [21, 12],
      ]),
      match("m2", "A", "C", [
        [21, 10],
        [21, 12],
      ]),
      match("m3", "B", "C", [
        [21, 10],
        [21, 12],
      ]),
    ];
    const rows = computeStandings([teams[0], teams[1], teams[2]], matches);
    expect(rows.map((r) => r.teamId)).toEqual(["A", "B", "C"]);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3]);
    expect(rows[0].points).toBe(4);
    expect(rows[1].points).toBe(2);
    expect(rows[2].points).toBe(0);
  });

  it("breaks a points tie by game difference", () => {
    // A and B both win one match; A wins 2-0, B wins 2-1 -> A better game diff
    const matches = [
      match("m1", "A", "C", [
        [21, 10],
        [21, 12],
      ]), // A 2-0
      match("m2", "B", "C", [
        [21, 10],
        [10, 21],
        [21, 15],
      ]), // B 2-1
    ];
    const rows = computeStandings([teams[0], teams[1], teams[2]], matches);
    const a = rows.find((r) => r.teamId === "A")!;
    const b = rows.find((r) => r.teamId === "B")!;
    expect(a.points).toBe(b.points); // both 2
    expect(a.gameDiff).toBeGreaterThan(b.gameDiff);
    expect(a.rank).toBe(1);
    expect(b.rank).toBe(2);
  });

  it("breaks a points+game tie by point difference", () => {
    // A and B each win 2-0 vs C, but A wins by more points
    const matches = [
      match("m1", "A", "C", [
        [21, 5],
        [21, 5],
      ]), // pointDiff +32
      match("m2", "B", "C", [
        [21, 18],
        [21, 18],
      ]), // pointDiff +6
    ];
    const rows = computeStandings([teams[0], teams[1], teams[2]], matches);
    const a = rows.find((r) => r.teamId === "A")!;
    const b = rows.find((r) => r.teamId === "B")!;
    expect(a.points).toBe(b.points);
    expect(a.gameDiff).toBe(b.gameDiff);
    expect(a.pointDiff).toBeGreaterThan(b.pointDiff);
    expect(a.rank).toBe(1);
    expect(b.rank).toBe(2);
  });

  it("surfaces a full tie as a shared rank", () => {
    // A and B produce identical lines vs C
    const matches = [
      match("m1", "A", "C", [
        [21, 10],
        [21, 10],
      ]),
      match("m2", "B", "C", [
        [21, 10],
        [21, 10],
      ]),
    ];
    const rows = computeStandings([teams[0], teams[1], teams[2]], matches);
    const a = rows.find((r) => r.teamId === "A")!;
    const b = rows.find((r) => r.teamId === "B")!;
    expect(a.rank).toBe(b.rank); // shared rank
    expect(a.rank).toBe(1);
    // C is last; competition ranking leaves a gap (1,1,3)
    expect(rows.find((r) => r.teamId === "C")!.rank).toBe(3);
  });

  it("honors manual_rank to break an otherwise-unbreakable tie", () => {
    const matches = [
      match("m1", "A", "C", [
        [21, 10],
        [21, 10],
      ]),
      match("m2", "B", "C", [
        [21, 10],
        [21, 10],
      ]),
    ];
    const withManual: StandingTeam[] = [
      { id: "A", displayName: "Team A", manualRank: 2 },
      { id: "B", displayName: "Team B", manualRank: 1 },
      { id: "C", displayName: "Team C" },
    ];
    const rows = computeStandings(withManual, matches);
    // B was manually ranked above A despite identical stats
    expect(rows[0].teamId).toBe("B");
    expect(rows[1].teamId).toBe("A");
    expect(rows[0].rank).toBe(1);
    expect(rows[1].rank).toBe(2);
  });

  it("excludes knockout games (caller passes group matches only)", () => {
    // Only one group match passed; a hypothetical knockout result is simply not here
    const matches = [
      match("m1", "A", "B", [
        [21, 10],
        [21, 10],
      ]),
    ];
    const rows = computeStandings([teams[0], teams[1]], matches);
    expect(rows.find((r) => r.teamId === "A")!.played).toBe(1);
    expect(rows.find((r) => r.teamId === "B")!.played).toBe(1);
    // total played across table == 2 (one match), nothing leaked in
    expect(rows.reduce((s, r) => s + r.played, 0)).toBe(2);
  });

  it("ignores matches with fewer than 2 games (not recorded)", () => {
    const matches = [match("m1", "A", "B", [[21, 10]])];
    const rows = computeStandings([teams[0], teams[1]], matches);
    expect(rows.every((r) => r.played === 0)).toBe(true);
  });
});
