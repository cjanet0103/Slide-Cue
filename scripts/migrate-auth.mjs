// Makes the login tables in the database of DATABASE_URL; adds only what is missing.
// Run: npm run db:migrate
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";

if (!process.env.DATABASE_URL) throw new Error(".env.local의 DATABASE_URL이 비어 있어요.");
const database = new Pool({ connectionString: process.env.DATABASE_URL });
const { toBeCreated, toBeAdded, runMigrations } = await getMigrations({ database });
await runMigrations();
console.log("만든 표:", [...toBeCreated, ...toBeAdded].map((t) => t.table).join(", ") || "없음(이미 있어요)");
await database.end();
