/**
 * Side-effect module: load local env files for standalone scripts run via tsx.
 *
 * Unlike `drizzle-kit` (which reads `drizzle.config.ts`), plain `tsx script.ts`
 * does not populate `process.env` from `.env.local`. Import this FIRST — before
 * anything that reads `process.env.DATABASE_URL` (e.g. `@/lib/db/client`) — so
 * the connection string is available at module-eval time.
 */
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });
