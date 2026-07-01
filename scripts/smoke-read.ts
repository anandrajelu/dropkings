/**
 * T06 smoke test: seed a small league directly, then exercise the read helpers
 * (getLeagueDetail + standingsFor) and print the computed standings table.
 *
 *   DATABASE_URL=postgres://... npx tsx scripts/smoke-read.ts
 *
 * Seeding here is throwaway fixture setup for the smoke check — the app's read
 * helpers themselves stay read-only.
 */
import "./load-env";
import { db } from "@/lib/db/client";
import { games, leagues, matches, teams } from "@/lib/db/schema";
import { getLeagueDetail, standingsFor } from "@/lib/db/queries";

async function main() {
  const [league] = await db
    .insert(leagues)
    .values({ name: "Smoke Test League", structure: "single", state: "group" })
    .returning();

  const teamRows = await db
    .insert(teams)
    .values([
      { leagueId: league.id, player1Name: "Asha", player2Name: "Ravi", displayName: "Asha & Ravi" },
      { leagueId: league.id, player1Name: "Karthik", player2Name: "Meena", displayName: "Karthik & Meena" },
      { leagueId: league.id, player1Name: "Vikram", player2Name: "Nila", displayName: "Vikram & Nila" },
    ])
    .returning();

  const [A, B, C] = teamRows;

  // A beats B 2-0, A beats C 2-0, B beats C 2-1.
  const [m1] = await db
    .insert(matches)
    .values({ leagueId: league.id, phase: "group", teamAId: A.id, teamBId: B.id, meetingNumber: 1, orderIndex: 0, status: "recorded", winnerTeamId: A.id })
    .returning();
  const [m2] = await db
    .insert(matches)
    .values({ leagueId: league.id, phase: "group", teamAId: A.id, teamBId: C.id, meetingNumber: 1, orderIndex: 1, status: "recorded", winnerTeamId: A.id })
    .returning();
  const [m3] = await db
    .insert(matches)
    .values({ leagueId: league.id, phase: "group", teamAId: B.id, teamBId: C.id, meetingNumber: 1, orderIndex: 2, status: "recorded", winnerTeamId: B.id })
    .returning();

  await db.insert(games).values([
    { matchId: m1.id, gameNumber: 1, teamAPoints: 21, teamBPoints: 15 },
    { matchId: m1.id, gameNumber: 2, teamAPoints: 21, teamBPoints: 18 },
    { matchId: m2.id, gameNumber: 1, teamAPoints: 21, teamBPoints: 10 },
    { matchId: m2.id, gameNumber: 2, teamAPoints: 21, teamBPoints: 12 },
    { matchId: m3.id, gameNumber: 1, teamAPoints: 21, teamBPoints: 19 },
    { matchId: m3.id, gameNumber: 2, teamAPoints: 17, teamBPoints: 21 },
    { matchId: m3.id, gameNumber: 3, teamAPoints: 21, teamBPoints: 16 },
  ]);

  const detail = await getLeagueDetail(league.id);
  if (!detail) throw new Error("getLeagueDetail returned null");

  console.log(`\nLeague: ${detail.league.name} [${detail.league.state}]`);
  console.log(`Teams: ${detail.teams.length}, group matches: ${detail.groupMatches.length}`);

  const table = standingsFor(detail);
  console.log("\nRank  Team               P  W  L  GD  PD  Pts");
  for (const r of table) {
    console.log(
      `${String(r.rank).padEnd(4)}  ${r.displayName.padEnd(17)}  ${r.played}  ${r.won}  ${r.lost}  ${String(r.gameDiff).padStart(2)}  ${String(r.pointDiff).padStart(3)}  ${r.points}`,
    );
  }

  const ok =
    table[0].teamId === A.id &&
    table[1].teamId === B.id &&
    table[2].teamId === C.id;
  console.log(`\nStandings order correct (A > B > C): ${ok ? "PASS" : "FAIL"}`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
