/**
 * Drizzle client (TDD §1).
 *
 * Production runs on Neon's serverless driver over the POOLED connection string
 * (PgBouncer), which supports transactions used by the Server Actions. For local
 * development / tests against a plain Postgres, we transparently fall back to
 * node-postgres. Selection is by connection-string host.
 */

import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { Pool as PgPool } from "pg";
import ws from "ws";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}

const useNeon =
  process.env.DB_DRIVER === "neon" ||
  /neon\.tech|vercel-storage\.com|neon\.build/.test(connectionString);

function createDb() {
  if (useNeon) {
    // Node runtime needs a WebSocket implementation for the pooled driver.
    neonConfig.webSocketConstructor = ws;
    const pool = new NeonPool({ connectionString });
    return drizzleNeon(pool, { schema });
  }
  const pool = new PgPool({ connectionString });
  return drizzlePg(pool, { schema });
}

type DbClient = ReturnType<typeof createDb>;

// Reuse a single client across hot-reloads / serverless invocations.
const globalForDb = globalThis as unknown as { __dropkingsDb?: DbClient };

export const db: DbClient = globalForDb.__dropkingsDb ?? createDb();

if (process.env.NODE_ENV !== "production") {
  globalForDb.__dropkingsDb = db;
}

export { schema };
