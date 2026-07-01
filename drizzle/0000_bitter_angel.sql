CREATE TYPE "public"."ko_round" AS ENUM('semifinal', 'final');--> statement-breakpoint
CREATE TYPE "public"."league_state" AS ENUM('setup', 'group', 'knockout', 'complete', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."league_structure" AS ENUM('single', 'double');--> statement-breakpoint
CREATE TYPE "public"."match_phase" AS ENUM('group', 'knockout');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('not_played', 'recorded');--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"game_number" smallint NOT NULL,
	"team_a_points" smallint NOT NULL,
	"team_b_points" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leagues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"structure" "league_structure" NOT NULL,
	"state" "league_state" DEFAULT 'setup' NOT NULL,
	"fixtures_locked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"playoff_started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"abandoned_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"league_id" uuid NOT NULL,
	"phase" "match_phase" DEFAULT 'group' NOT NULL,
	"team_a_id" uuid,
	"team_b_id" uuid,
	"meeting_number" smallint,
	"order_index" integer,
	"status" "match_status" DEFAULT 'not_played' NOT NULL,
	"winner_team_id" uuid,
	"ko_round" "ko_round",
	"bracket_slot" text,
	"feeds_slot" text,
	"feeds_position" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"league_id" uuid NOT NULL,
	"player1_name" text NOT NULL,
	"player2_name" text NOT NULL,
	"display_name" text NOT NULL,
	"manual_rank" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_team_a_id_teams_id_fk" FOREIGN KEY ("team_a_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_team_b_id_teams_id_fk" FOREIGN KEY ("team_b_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_winner_team_id_teams_id_fk" FOREIGN KEY ("winner_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_game_match_number" ON "games" USING btree ("match_id","game_number");--> statement-breakpoint
CREATE UNIQUE INDEX "one_active_league" ON "leagues" USING btree ((true)) WHERE state in ('setup', 'group', 'knockout');--> statement-breakpoint
CREATE INDEX "idx_matches_league_phase_order" ON "matches" USING btree ("league_id","phase","order_index");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_knockout_bracket_slot" ON "matches" USING btree ("league_id","bracket_slot") WHERE phase = 'knockout';