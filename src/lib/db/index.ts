import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

// Reuse the pool across hot-reloads in dev to avoid exhausting connections.
const globalForDb = globalThis as unknown as { __kanbanPool?: Pool };

export const pool =
  globalForDb.__kanbanPool ?? new Pool({ connectionString });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__kanbanPool = pool;
}

export const db = drizzle(pool, { schema });
export { schema };
