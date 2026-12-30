/**
 * One free AI feedback per person (PRD 30일 이용권). The row is there from the start of a
 * request, so two at once can't both be the free one; only a complete answer keeps it.
 */
import type { Pool, PoolClient } from "pg";

/** Left behind by a server that stopped midway: may be taken again after this. */
const STUCK = "5 minutes";

/** Also run by npm run db:migrate. Goes when the person leaves. */
export const COUNT_TABLE = `create table if not exists ai_feedback (
  user_id text primary key references "user"(id) on delete cascade,
  started_at timestamptz not null default now(),
  done_at timestamptz
)`;

type Db = Pool | PoolClient;

export async function takeFree(db: Db, userId: string): Promise<"ok" | "used" | "busy"> {
  const taken = await db.query(
    `insert into ai_feedback (user_id) values ($1)
     on conflict (user_id) do update set started_at = now()
       where ai_feedback.done_at is null and ai_feedback.started_at < now() - interval '${STUCK}'
     returning user_id`,
    [userId],
  );
  if (taken.rowCount) return "ok";
  const { rows } = await db.query("select done_at from ai_feedback where user_id = $1", [userId]);
  return rows[0]?.done_at ? "used" : "busy";
}

export const keepFree = (db: Db, userId: string) => db.query("update ai_feedback set done_at = now() where user_id = $1", [userId]);
export const giveBack = (db: Db, userId: string) => db.query("delete from ai_feedback where user_id = $1 and done_at is null", [userId]);
