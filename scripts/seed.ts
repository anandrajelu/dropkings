/**
 * Local development seed. Wipes the database and inserts a representative set of
 * leagues so every screen has something to show:
 *
 *   • one LIVE group-stage league (the single non-terminal league)
 *   • one COMPLETE league with a full bracket + champion
 *   • one ABANDONED league
 *
 * Rows are inserted directly (not via Server Actions) so this runs as a plain
 * script. Run with:
 *
 *   npm run db:seed
 *
 * WARNING: this TRUNCATEs games/matches/teams/leagues. Dev only.
 */
import "./load-env";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { games, leagues, matches, teams } from "@/lib/db/schema";

type Score = [number, number];
type TeamRow = { id: string; displayName: string };

/** All unordered index pairs for an n-team single round-robin. */
function pairIndices(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([i, j]);
  return out;
}

function winnerSide(scores: Score[]): "a" | "b" {
  const aWins = scores.filter(([a, b]) => a > b).length;
  return aWins > scores.length / 2 ? "a" : "b";
}

async function insertTeams(
  leagueId: string,
  people: [string, string][],
): Promise<TeamRow[]> {
  return db
    .insert(teams)
    .values(
      people.map(([p1, p2]) => ({
        leagueId,
        player1Name: p1,
        player2Name: p2,
        displayName: `${p1} & ${p2}`,
      })),
    )
    .returning({ id: teams.id, displayName: teams.displayName });
}

async function insertGroupMatch(
  leagueId: string,
  a: TeamRow,
  b: TeamRow,
  orderIndex: number,
  scores: Score[] | null,
) {
  const status = scores ? "recorded" : "not_played";
  const winnerTeamId = scores
    ? winnerSide(scores) === "a"
      ? a.id
      : b.id
    : null;

  const [m] = await db
    .insert(matches)
    .values({
      leagueId,
      phase: "group",
      teamAId: a.id,
      teamBId: b.id,
      meetingNumber: 1,
      orderIndex,
      status,
      winnerTeamId,
    })
    .returning({ id: matches.id });

  if (scores) {
    await db.insert(games).values(
      scores.map(([ta, tb], i) => ({
        matchId: m.id,
        gameNumber: i + 1,
        teamAPoints: ta,
        teamBPoints: tb,
      })),
    );
  }
}

async function insertKoMatch(opts: {
  leagueId: string;
  bracketSlot: "SF1" | "SF2" | "F";
  koRound: "semifinal" | "final";
  a: TeamRow | null;
  b: TeamRow | null;
  feedsSlot: "F" | null;
  feedsPosition: 1 | 2 | null;
  scores: Score[] | null;
}) {
  const { leagueId, bracketSlot, koRound, a, b, feedsSlot, feedsPosition } =
    opts;
  const status = opts.scores ? "recorded" : "not_played";
  const winnerTeamId = opts.scores
    ? winnerSide(opts.scores) === "a"
      ? a?.id ?? null
      : b?.id ?? null
    : null;

  const [m] = await db
    .insert(matches)
    .values({
      leagueId,
      phase: "knockout",
      teamAId: a?.id ?? null,
      teamBId: b?.id ?? null,
      status,
      winnerTeamId,
      koRound,
      bracketSlot,
      feedsSlot,
      feedsPosition,
    })
    .returning({ id: matches.id });

  if (opts.scores) {
    await db.insert(games).values(
      opts.scores.map(([ta, tb], i) => ({
        matchId: m.id,
        gameNumber: i + 1,
        teamAPoints: ta,
        teamBPoints: tb,
      })),
    );
  }
}

/** Deterministic 2-0 win for the lower-seeded (earlier) team. */
const WIN_2_0: Score[] = [
  [21, 15],
  [21, 17],
];

async function seedComplete() {
  const [lg] = await db
    .insert(leagues)
    .values({
      name: "Besant Nagar Spring Doubles",
      structure: "single",
      state: "complete",
      fixturesLocked: true,
      startedAt: new Date("2026-04-02T09:00:00Z"),
      playoffStartedAt: new Date("2026-04-20T09:00:00Z"),
      completedAt: new Date("2026-04-27T18:00:00Z"),
    })
    .returning({ id: leagues.id });

  const t = await insertTeams(lg.id, [
    ["Mohan", "Priya"],
    ["Arun", "Kavya"],
    ["Deepak", "Sneha"],
    ["Bala", "Rekha"],
  ]);

  // Group: earlier team always wins → strict standings t0 > t1 > t2 > t3.
  let order = 0;
  for (const [i, j] of pairIndices(t.length)) {
    await insertGroupMatch(lg.id, t[i], t[j], order++, WIN_2_0);
  }

  // Bracket: SF1 = seed1(t0) v seed4(t3), SF2 = seed2(t1) v seed3(t2).
  await insertKoMatch({
    leagueId: lg.id,
    bracketSlot: "SF1",
    koRound: "semifinal",
    a: t[0],
    b: t[3],
    feedsSlot: "F",
    feedsPosition: 1,
    scores: WIN_2_0, // t0 advances
  });
  await insertKoMatch({
    leagueId: lg.id,
    bracketSlot: "SF2",
    koRound: "semifinal",
    a: t[1],
    b: t[2],
    feedsSlot: "F",
    feedsPosition: 2,
    scores: WIN_2_0, // t1 advances
  });
  // Final: t0 (SF1) vs t1 (SF2) → t1 wins in three for an upset champion.
  await insertKoMatch({
    leagueId: lg.id,
    bracketSlot: "F",
    koRound: "final",
    a: t[0],
    b: t[1],
    feedsSlot: null,
    feedsPosition: null,
    scores: [
      [21, 18],
      [19, 21],
      [17, 21],
    ],
  });
}

async function seedAbandoned() {
  const [lg] = await db
    .insert(leagues)
    .values({
      name: "Velachery Doubles Cup",
      structure: "double",
      state: "abandoned",
      startedAt: new Date("2026-02-10T09:00:00Z"),
      abandonedAt: new Date("2026-02-24T12:00:00Z"),
    })
    .returning({ id: leagues.id });

  await insertTeams(lg.id, [
    ["Ganesh", "Latha"],
    ["Ramesh", "Uma"],
    ["Suresh", "Divya"],
    ["Naveen", "Anitha"],
    ["Prakash", "Geetha"],
    ["Manoj", "Shalini"],
  ]);
}

async function seedLive() {
  const [lg] = await db
    .insert(leagues)
    .values({
      name: "T. Nagar Monsoon Doubles",
      structure: "single",
      state: "group",
      fixturesLocked: true,
      startedAt: new Date("2026-06-18T09:00:00Z"),
    })
    .returning({ id: leagues.id });

  const t = await insertTeams(lg.id, [
    ["Karthik", "Meena"],
    ["Asha", "Ravi"],
    ["Vikram", "Nila"],
    ["Suresh", "Divya"],
    ["Praveen", "Latha"],
  ]);

  // 10 group matches; record all but the last two so it reads as "in progress".
  const all = pairIndices(t.length);
  let order = 0;
  for (const [idx, [i, j]] of all.entries()) {
    const scores = idx < all.length - 2 ? WIN_2_0 : null;
    await insertGroupMatch(lg.id, t[i], t[j], order++, scores);
  }
}

async function main() {
  console.log("Truncating existing data…");
  await db.execute(
    sql`TRUNCATE TABLE games, matches, teams, leagues RESTART IDENTITY CASCADE`,
  );

  console.log("Seeding complete league…");
  await seedComplete();
  console.log("Seeding abandoned league…");
  await seedAbandoned();
  console.log("Seeding live league…");
  await seedLive();

  console.log("\nSeed done. Start the app with `npm run dev`.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
