import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ── Enums ────────────────────────────────────────────────────────────────
 * v2 lifecycle: Setup → Group → Knockout → Complete (+ Abandoned).
 * A match belongs to either the group round-robin or the knockout bracket.
 */
export const leagueStructure = pgEnum("league_structure", ["single", "double"]);

export const leagueState = pgEnum("league_state", [
  "setup",
  "group",
  "knockout",
  "complete",
  "abandoned",
]);

export const matchPhase = pgEnum("match_phase", ["group", "knockout"]);

export const koRound = pgEnum("ko_round", ["semifinal", "final"]);

export const matchStatus = pgEnum("match_status", ["not_played", "recorded"]);

/* ── leagues ──────────────────────────────────────────────────────────────
 * At most one non-terminal league at a time (FR-LEAGUE-003), enforced by the
 * `one_active_league` partial unique index below.
 */
export const leagues = pgTable(
  "leagues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    structure: leagueStructure("structure").notNull(),
    state: leagueState("state").notNull().default("setup"),
    fixturesLocked: boolean("fixtures_locked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    playoffStartedAt: timestamp("playoff_started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    abandonedAt: timestamp("abandoned_at", { withTimezone: true }),
  },
  () => [
    // FR-LEAGUE-003: only one league may be in a non-terminal state.
    uniqueIndex("one_active_league")
      .on(sql`(true)`)
      .where(sql`state in ('setup', 'group', 'knockout')`),
  ],
);

/* ── teams ────────────────────────────────────────────────────────────────
 * Fixed pair of two players; display name auto-generated "P1 & P2".
 * `manual_rank` resolves unbreakable ties inside the seeding zone at playoff start
 * (and any remaining tie at Complete).
 */
export const teams = pgTable("teams", {
  id: uuid("id").primaryKey().defaultRandom(),
  leagueId: uuid("league_id")
    .notNull()
    .references(() => leagues.id, { onDelete: "cascade" }),
  player1Name: text("player1_name").notNull(),
  player2Name: text("player2_name").notNull(),
  displayName: text("display_name").notNull(),
  manualRank: integer("manual_rank"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/* ── matches (fixtures + bracket rows) ────────────────────────────────────
 * Group rows: team_a/b set, meeting_number + order_index set, phase='group'.
 * Knockout rows: phase='knockout', ko_round + bracket_slot set; team_a/b,
 * meeting_number, order_index are nullable (slots fill via propagation).
 * `feeds_slot` / `feeds_position` describe where this match's winner advances.
 */
export const matches = pgTable(
  "matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leagueId: uuid("league_id")
      .notNull()
      .references(() => leagues.id, { onDelete: "cascade" }),
    phase: matchPhase("phase").notNull().default("group"),
    teamAId: uuid("team_a_id").references(() => teams.id, {
      onDelete: "cascade",
    }),
    teamBId: uuid("team_b_id").references(() => teams.id, {
      onDelete: "cascade",
    }),
    meetingNumber: smallint("meeting_number"),
    orderIndex: integer("order_index"),
    status: matchStatus("status").notNull().default("not_played"),
    winnerTeamId: uuid("winner_team_id").references(() => teams.id, {
      onDelete: "set null",
    }),
    koRound: koRound("ko_round"),
    bracketSlot: text("bracket_slot"),
    feedsSlot: text("feeds_slot"),
    feedsPosition: smallint("feeds_position"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_matches_league_phase_order").on(
      t.leagueId,
      t.phase,
      t.orderIndex,
    ),
    // One row per bracket slot within a league's knockout stage.
    uniqueIndex("uniq_knockout_bracket_slot")
      .on(t.leagueId, t.bracketSlot)
      .where(sql`phase = 'knockout'`),
  ],
);

/* ── games (per-game scores) ──────────────────────────────────────────────
 * A match has 0 games (not_played) or exactly 2–3 valid games (recorded).
 */
export const games = pgTable(
  "games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    gameNumber: smallint("game_number").notNull(),
    teamAPoints: smallint("team_a_points").notNull(),
    teamBPoints: smallint("team_b_points").notNull(),
  },
  (t) => [uniqueIndex("uniq_game_match_number").on(t.matchId, t.gameNumber)],
);

/* ── Inferred types ───────────────────────────────────────────────────────*/
export type League = typeof leagues.$inferSelect;
export type NewLeague = typeof leagues.$inferInsert;
export type Team = typeof teams.$inferSelect;
export type NewTeam = typeof teams.$inferInsert;
export type Match = typeof matches.$inferSelect;
export type NewMatch = typeof matches.$inferInsert;
export type Game = typeof games.$inferSelect;
export type NewGame = typeof games.$inferInsert;
