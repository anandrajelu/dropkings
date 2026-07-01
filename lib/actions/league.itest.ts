import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { leagues, matches } from "@/lib/db/schema";
import { resetDb } from "@/test/db";
import { createLeague, setStructure, startLeague } from "./league";
import { addTeam } from "./teams";

async function seedTeams(leagueId: string, n: number) {
  for (let i = 1; i <= n; i++) {
    const r = await addTeam(leagueId, `P${i}a`, `P${i}b`);
    if (!r.ok) throw new Error(r.error);
  }
}

beforeEach(async () => {
  await resetDb();
});

describe("createLeague", () => {
  it("creates a setup league", async () => {
    const r = await createLeague({ name: "Summer", structure: "single" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      const row = await db.query.leagues.findFirst({
        where: eq(leagues.id, r.data.leagueId),
      });
      expect(row?.state).toBe("setup");
      expect(row?.name).toBe("Summer");
    }
  });

  it("rejects a blank name", async () => {
    const r = await createLeague({ name: "   ", structure: "single" });
    expect(r.ok).toBe(false);
  });

  it("blocks a second non-terminal league", async () => {
    const a = await createLeague({ name: "A", structure: "single" });
    expect(a.ok).toBe(true);
    const b = await createLeague({ name: "B", structure: "double" });
    expect(b.ok).toBe(false);
  });
});

describe("setStructure", () => {
  it("updates structure during setup", async () => {
    const c = await createLeague({ name: "A", structure: "single" });
    if (!c.ok) throw new Error(c.error);
    const r = await setStructure(c.data.leagueId, "double");
    expect(r.ok).toBe(true);
    const row = await db.query.leagues.findFirst({
      where: eq(leagues.id, c.data.leagueId),
    });
    expect(row?.structure).toBe("double");
  });
});

describe("startLeague", () => {
  it("rejects starting with 2 teams", async () => {
    const c = await createLeague({ name: "A", structure: "single" });
    if (!c.ok) throw new Error(c.error);
    await seedTeams(c.data.leagueId, 2);
    const r = await startLeague(c.data.leagueId);
    expect(r.ok).toBe(false);
  });

  it("rejects adding a 7th team (cap 6)", async () => {
    const c = await createLeague({ name: "A", structure: "single" });
    if (!c.ok) throw new Error(c.error);
    await seedTeams(c.data.leagueId, 6);
    const seventh = await addTeam(c.data.leagueId, "X", "Y");
    expect(seventh.ok).toBe(false);
  });

  it("starts a 4-team single league with 6 group matches and state=group", async () => {
    const c = await createLeague({ name: "A", structure: "single" });
    if (!c.ok) throw new Error(c.error);
    await seedTeams(c.data.leagueId, 4);
    const r = await startLeague(c.data.leagueId);
    expect(r.ok).toBe(true);

    const row = await db.query.leagues.findFirst({
      where: eq(leagues.id, c.data.leagueId),
    });
    expect(row?.state).toBe("group");
    expect(row?.startedAt).not.toBeNull();

    const m = await db
      .select()
      .from(matches)
      .where(eq(matches.leagueId, c.data.leagueId));
    expect(m.length).toBe((4 * 3) / 2); // 6
    expect(m.every((x) => x.phase === "group")).toBe(true);
    // order_index is a contiguous 0..n-1 sequence
    expect(m.map((x) => x.orderIndex).sort((a, b) => a! - b!)).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
  });

  it("starts a 4-team double league with 12 group matches", async () => {
    const c = await createLeague({ name: "A", structure: "double" });
    if (!c.ok) throw new Error(c.error);
    await seedTeams(c.data.leagueId, 4);
    const r = await startLeague(c.data.leagueId);
    expect(r.ok).toBe(true);
    const m = await db
      .select()
      .from(matches)
      .where(eq(matches.leagueId, c.data.leagueId));
    expect(m.length).toBe(4 * 3); // 12
    expect(m.filter((x) => x.meetingNumber === 2).length).toBe(6);
  });

  it("blocks roster edits once started (FR-TEAM-006)", async () => {
    const c = await createLeague({ name: "A", structure: "single" });
    if (!c.ok) throw new Error(c.error);
    await seedTeams(c.data.leagueId, 3);
    await startLeague(c.data.leagueId);
    const r = await addTeam(c.data.leagueId, "Late", "Comer");
    expect(r.ok).toBe(false);
  });
});
