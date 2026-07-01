import { beforeEach, describe, expect, it } from "vitest";
import { getLeagueDetail, standingsFor } from "@/lib/db/queries";
import { resetDb } from "@/test/db";
import { createLeague, startLeague } from "./league";
import { addTeam } from "./teams";
import { lockFixtures, reorderFixtures } from "./fixtures";
import { clearResult, editResult, recordResult } from "./results";

async function startedLeague(structure: "single" | "double" = "single") {
  const c = await createLeague({ name: "L", structure });
  if (!c.ok) throw new Error(c.error);
  const id = c.data.leagueId;
  for (let i = 1; i <= 4; i++) {
    const r = await addTeam(id, `P${i}a`, `P${i}b`);
    if (!r.ok) throw new Error(r.error);
  }
  const s = await startLeague(id);
  if (!s.ok) throw new Error(s.error);
  return id;
}

beforeEach(async () => {
  await resetDb();
});

describe("reorderFixtures", () => {
  it("reorders before lock and rejects after lock", async () => {
    const id = await startedLeague();
    let detail = await getLeagueDetail(id);
    const ids = detail!.groupMatches.map((m) => m.id);
    const reversed = [...ids].reverse();

    const r = await reorderFixtures(id, reversed);
    expect(r.ok).toBe(true);

    detail = await getLeagueDetail(id);
    expect(detail!.groupMatches.map((m) => m.id)).toEqual(reversed);

    const lock = await lockFixtures(id);
    expect(lock.ok).toBe(true);

    const r2 = await reorderFixtures(id, ids);
    expect(r2.ok).toBe(false);
  });

  it("rejects a reorder list that isn't the exact fixture set", async () => {
    const id = await startedLeague();
    const detail = await getLeagueDetail(id);
    const ids = detail!.groupMatches.map((m) => m.id);
    const r = await reorderFixtures(id, ids.slice(1));
    expect(r.ok).toBe(false);
  });
});

describe("result entry gating", () => {
  it("rejects result entry before fixtures are locked (FR-FIX-004)", async () => {
    const id = await startedLeague();
    const detail = await getLeagueDetail(id);
    const matchId = detail!.groupMatches[0].id;
    const r = await recordResult(matchId, [
      { a: 21, b: 10 },
      { a: 21, b: 12 },
    ]);
    expect(r.ok).toBe(false);
  });
});

describe("recordResult / editResult / clearResult (group)", () => {
  async function lockedLeague() {
    const id = await startedLeague();
    const lock = await lockFixtures(id);
    if (!lock.ok) throw new Error(lock.error);
    return id;
  }

  it("rejects an illegal score and persists nothing (FR-RESULT-002)", async () => {
    const id = await lockedLeague();
    const detail = await getLeagueDetail(id);
    const matchId = detail!.groupMatches[0].id;

    const r = await recordResult(matchId, [
      { a: 21, b: 20 }, // illegal
      { a: 21, b: 10 },
    ]);
    expect(r.ok).toBe(false);

    const after = await getLeagueDetail(id);
    const m = after!.groupMatches.find((x) => x.id === matchId)!;
    expect(m.status).toBe("not_played");
    expect(m.games.length).toBe(0);
  });

  it("records a valid result, derives winner, and updates standings", async () => {
    const id = await lockedLeague();
    const detail = await getLeagueDetail(id);
    const m = detail!.groupMatches[0];

    const r = await recordResult(m.id, [
      { a: 21, b: 15 },
      { a: 21, b: 18 },
    ]);
    expect(r.ok).toBe(true);

    const after = await getLeagueDetail(id);
    const rec = after!.groupMatches.find((x) => x.id === m.id)!;
    expect(rec.status).toBe("recorded");
    expect(rec.winnerTeamId).toBe(m.teamAId);
    expect(rec.games.length).toBe(2);

    const table = standingsFor(after!);
    const winnerRow = table.find((t) => t.teamId === m.teamAId)!;
    expect(winnerRow.won).toBe(1);
    expect(winnerRow.points).toBe(2);
  });

  it("edits a recorded result (winner can flip)", async () => {
    const id = await lockedLeague();
    const detail = await getLeagueDetail(id);
    const m = detail!.groupMatches[0];

    await recordResult(m.id, [
      { a: 21, b: 15 },
      { a: 21, b: 18 },
    ]);
    const e = await editResult(m.id, [
      { a: 15, b: 21 },
      { a: 18, b: 21 },
    ]);
    expect(e.ok).toBe(true);

    const after = await getLeagueDetail(id);
    const rec = after!.groupMatches.find((x) => x.id === m.id)!;
    expect(rec.winnerTeamId).toBe(m.teamBId);
    expect(rec.games.length).toBe(2);
  });

  it("clears a result back to not_played", async () => {
    const id = await lockedLeague();
    const detail = await getLeagueDetail(id);
    const m = detail!.groupMatches[0];

    await recordResult(m.id, [
      { a: 21, b: 15 },
      { a: 21, b: 18 },
    ]);
    const c = await clearResult(m.id);
    expect(c.ok).toBe(true);

    const after = await getLeagueDetail(id);
    const rec = after!.groupMatches.find((x) => x.id === m.id)!;
    expect(rec.status).toBe("not_played");
    expect(rec.winnerTeamId).toBeNull();
    expect(rec.games.length).toBe(0);
  });
});
