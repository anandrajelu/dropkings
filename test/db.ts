import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

/** Wipe all league data between integration tests. */
export async function resetDb(): Promise<void> {
  await db.execute(
    sql`TRUNCATE TABLE games, matches, teams, leagues RESTART IDENTITY CASCADE`,
  );
}
