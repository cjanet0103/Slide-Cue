/** Where inquiries are kept (server only). Read them with npm run inquiries. */
import type { Pool, PoolClient } from "pg";
import type { Inquiry } from "./inquiry";

/** One person can't fill the database. */
export const PER_DAY = 10;

/** Also run by npm run db:migrate. All of it goes when the person leaves. */
export const INQUIRY_TABLES = `create table if not exists inquiry (
  id bigint generated always as identity primary key,
  user_id text not null references "user"(id) on delete cascade,
  message text not null,
  kind text,
  created_at timestamptz not null default now()
);
alter table inquiry add column if not exists kind text;
create table if not exists inquiry_file (
  inquiry_id bigint not null references inquiry(id) on delete cascade,
  place int not null,
  type text not null,
  data bytea not null,
  primary key (inquiry_id, place)
)`;

export interface InquiryFile {
  type: string;
  data: Buffer;
}

async function insert(db: PoolClient, userId: string, { message, kind }: Inquiry, files: InquiryFile[]): Promise<"ok" | "many"> {
  await db.query("begin");
  try {
    // One at a time per person, so many at once can't slip past the count.
    await db.query(`select 1 from "user" where id = $1 for update`, [userId]);
    const { rows } = await db.query(
      `insert into inquiry (user_id, message, kind)
       select $1, $2, $3
       where (select count(*) from inquiry where user_id = $1 and created_at > now() - interval '1 day') < ${PER_DAY}
       returning id`,
      [userId, message, kind],
    );
    for (const [place, f] of rows.length ? files.entries() : [])
      await db.query("insert into inquiry_file (inquiry_id, place, type, data) values ($1, $2, $3, $4)", [
        rows[0].id,
        place,
        f.type,
        f.data,
      ]);
    await db.query("commit");
    return rows.length ? "ok" : "many";
  } catch (e) {
    await db.query("rollback").catch(() => {});
    throw e;
  }
}

/** The message and all its files, or nothing. */
export async function keepInquiry(pool: Pool, userId: string, inquiry: Inquiry, files: InquiryFile[]): Promise<"ok" | "many"> {
  const db = await pool.connect();
  try {
    return await insert(db, userId, inquiry, files).catch(async (e) => {
      // The first one on a database made before this existed (42P01: no such table), or before the kinds (42703: no such column).
      if (!["42P01", "42703"].includes((e as { code?: string }).code ?? "")) throw e;
      await db.query(INQUIRY_TABLES);
      return insert(db, userId, inquiry, files);
    });
  } finally {
    db.release();
  }
}
