// Makes the login tables and the count of AI feedback in the database of DATABASE_URL; adds only what is missing.
// Run: npm run db:migrate
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";
import { COUNT_TABLE } from "../src/lib/feedbackCount.ts";

if (!process.env.DATABASE_URL) throw new Error(".env.local의 DATABASE_URL이 비어 있어요.");
const database = new Pool({ connectionString: process.env.DATABASE_URL });
const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ database });
await runMigrations();
await database.query(COUNT_TABLE);
console.log("만든 표:", [...toBeCreated, ...toBeAdded].map((t) => t.table).join(", ") || "없음(이미 있어요)");
await database.end();
