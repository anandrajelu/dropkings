import { beforeEach, describe, expect, it } from "vitest";
import { getLeagueDetail, type MatchWithGames } from "@/lib/db/queries";
import { resetDb } from "@/test/db";
import {
  createLeague,
  discardLeague,
  markComplete,
  startLeague,
} from "./league";
import { addTeam } from "./teams";
import { lockFixtures } from "./fixtures";
import { clearResult, editResult, recordResult } from "./results";
import { setSeedOrder, startPlayoff } from "./playoff";

async function makeLeague(n: number, structure: "single" | "double" = "single") {
  const c = await createLeague({ name: "L", structure });
  if (!c.ok) throw new Error(c.error);
  const id = c.data.leagueId;
  for (let i = 1; i <= n; i++) {
    const r = await addTeam(id, `P${i}a`, `P${i}b`);
    if (!r.ok) throw new Error(r.error);
  }
  return id;
}

/** Record every group match so that the lower roster index always wins → a
 * strict P1 > P2 > … standings order. */
async function recordStrictGroup(id: string) {
  const lock = await lockFixtures(id);
  if (!lock.ok) throw new Error(lock.error);
  const detail = await getLeagueDetail(id);
  const rankOf = new Map(detail!.teams.map((t, i) => [t.id, i]));
  for (const m of detail!.groupMatches) {
    const aStronger = rankOf.get(m.teamAId!)! < rankOf.get(m.teamBId!)!;
    const scores = aStronger
      ? [
          { a: 21, b: 10 },
          { a: 21, b: 10 },
        ]
      : [
          { a: 10, b: 21 },
          { a: 10, b: 21 },
        ];
    const r = await recordResult(m.id, scores);
    if (!r.ok) throw new Error(r.error);
  }
  return detail!.teams.map((t) => t.id); // strength order
}

const slot = (ms: MatchWithGames[], s: string) =>
  ms.find((m) => m.bracketSlot === s)!;

beforeEach(async () => {
  await resetDb();
});

describe("startPlayoff guards", () => {
  it("won't start with an unrecorded group match", async () => {
    const id = await makeLeague(4);
    await startLeague(id);
    await lockFixtures(id);
    const r = await startPlayoff(id, true);
    expect(r.ok).toBe(false);
  });

  it("requires a confirmation flag", async () => {
    const id = await makeLeague(4);
    await startLeague(id);
    await recordStrictGroup(id);
    const r = await startPlayoff(id, false);
    expect(r.ok).toBe(false);
  });
});

describe("seeding tie", () => {
  it("blocks on an unresolved tie and proceeds after setSeedOrder", async () => {
    // 3-team cycle (P1>P2>P3>P1) with identical 2-0 scores → 3-way tie.
    const id = await makeLeague(3);
    await startLeague(id);
    await lockFixtures(id);
    const detail = await getLeagueDetail(id);
    const [P1, P2, P3] = detail!.teams.map((t) => t.id);
    const beats = new Map([
      [P1, P2],
      [P2, P3],
      [P3, P1],
    ]);
    for (const m of detail!.groupMatches) {
      const aWins = beats.get(m.teamAId!) === m.teamBId;
      const scores = aWins
        ? [
            { a: 21, b: 10 },
            { a: 21, b: 10 },
          ]
        : [
            { a: 10, b: 21 },
            { a: 10, b: 21 },
          ];
      await recordResult(m.id, scores);
    }

    const blocked = await startPlayoff(id, true);
    expect(blocked.ok).toBe(false);

    const seeded = await setSeedOrder(id, [P1, P2, P3]);
    expect(seeded.ok).toBe(true);

    const started = await startPlayoff(id, true);
    expect(started.ok).toBe(true);

    const after = await getLeagueDetail(id);
    expect(after!.league.state).toBe("knockout");
    // 3 teams → a single Final of seeds 1 v 2.
    expect(after!.knockoutMatches).toHaveLength(1);
    const final = after!.knockoutMatches[0];
    expect(final.bracketSlot).toBe("F");
    expect([final.teamAId, final.teamBId].sort()).toEqual([P1, P2].sort());
  });
});

describe("4-team bracket + propagation", () => {
  it("builds SF→Final and propagates SF winners into the Final", async () => {
    const id = await makeLeague(4);
    await startLeague(id);
    const order = await recordStrictGroup(id); // P1..P4 strength
    const [P1, P2, P3, P4] = order;

    const started = await startPlayoff(id, true);
    expect(started.ok).toBe(true);

    let ko = (await getLeagueDetail(id))!.knockoutMatches;
    expect(ko.map((m) => m.bracketSlot).sort()).toEqual(["F", "SF1", "SF2"]);

    const sf1 = slot(ko, "SF1");
    const sf2 = slot(ko, "SF2");
    expect([sf1.teamAId, sf1.teamBId]).toEqual([P1, P4]); // 1 v 4
    expect([sf2.teamAId, sf2.teamBId]).toEqual([P2, P3]); // 2 v 3

    // P1 and P2 win their semis.
    await recordResult(sf1.id, [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
    ]);
    await recordResult(sf2.id, [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
    ]);

    ko = (await getLeagueDetail(id))!.knockoutMatches;
    const final = slot(ko, "F");
    expect(final.teamAId).toBe(P1); // SF1 → team_a
    expect(final.teamBId).toBe(P2); // SF2 → team_b
  });

  it("blocks editing a fed semifinal until the Final is cleared (FR-KO-007)", async () => {
    const id = await makeLeague(4);
    await startLeague(id);
    await recordStrictGroup(id);
    await startPlayoff(id, true);

    let ko = (await getLeagueDetail(id))!.knockoutMatches;
    const sf1 = slot(ko, "SF1");
    const sf2 = slot(ko, "SF2");
    await recordResult(sf1.id, [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
    ]);
    await recordResult(sf2.id, [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
    ]);

    ko = (await getLeagueDetail(id))!.knockoutMatches;
    const final = slot(ko, "F");
    await recordResult(final.id, [
      { a: 21, b: 15 },
      { a: 21, b: 17 },
    ]);

    // Editing SF1 now is blocked.
    const blocked = await editResult(sf1.id, [
      { a: 10, b: 21 },
      { a: 10, b: 21 },
    ]);
    expect(blocked.ok).toBe(false);

    // Clear the Final, then editing SF1 is allowed.
    const cleared = await clearResult(final.id);
    expect(cleared.ok).toBe(true);
    const editAllowed = await editResult(sf1.id, [
      { a: 10, b: 21 },
      { a: 10, b: 21 },
    ]);
    expect(editAllowed.ok).toBe(true);
  });
});

describe("markComplete", () => {
  it("only completes after the Final is recorded", async () => {
    const id = await makeLeague(4);
    await startLeague(id);
    await recordStrictGroup(id);
    await startPlayoff(id, true);

    const early = await markComplete(id, true);
    expect(early.ok).toBe(false);

    let ko = (await getLeagueDetail(id))!.knockoutMatches;
    await recordResult(slot(ko, "SF1").id, [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
    ]);
    await recordResult(slot(ko, "SF2").id, [
      { a: 21, b: 10 },
      { a: 21, b: 10 },
    ]);
    ko = (await getLeagueDetail(id))!.knockoutMatches;
    await recordResult(slot(ko, "F").id, [
      { a: 21, b: 15 },
      { a: 21, b: 18 },
    ]);

    const done = await markComplete(id, true);
    expect(done.ok).toBe(true);
    expect((await getLeagueDetail(id))!.league.state).toBe("complete");
  });
});

describe("discardLeague", () => {
  it("discards from setup, group, and knockout", async () => {
    // setup
    const a = await makeLeague(4);
    expect((await discardLeague(a, true)).ok).toBe(true);
    expect((await getLeagueDetail(a))!.league.state).toBe("abandoned");

    // group
    const b = await makeLeague(4);
    await startLeague(b);
    expect((await discardLeague(b, true)).ok).toBe(true);
    expect((await getLeagueDetail(b))!.league.state).toBe("abandoned");

    // knockout
    const c = await makeLeague(4);
    await startLeague(c);
    await recordStrictGroup(c);
    await startPlayoff(c, true);
    expect((await discardLeague(c, true)).ok).toBe(true);
    expect((await getLeagueDetail(c))!.league.state).toBe("abandoned");
  });

  it("requires confirmation", async () => {
    const a = await makeLeague(4);
    expect((await discardLeague(a, false)).ok).toBe(false);
  });
});
