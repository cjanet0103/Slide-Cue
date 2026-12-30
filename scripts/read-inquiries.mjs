// 피드백 남기기로 받은 글을 새것부터 보여 주고, 첨부 파일은 out/inquiries 폴더에 저장한다.
// Run: npm run inquiries
import { mkdir, writeFile } from "node:fs/promises";
import { Pool } from "pg";

if (!process.env.DATABASE_URL) throw new Error(".env.local의 DATABASE_URL이 비어 있어요.");
const database = new Pool({ connectionString: process.env.DATABASE_URL });
const { rows } = await database.query(
  `select i.*, u.name, u.email from inquiry i join "user" u on u.id = i.user_id order by i.id desc limit 50`,
);
if (!rows.length) console.log("아직 받은 피드백이 없어요.");
for (const r of rows) {
  console.log(`\n#${r.id}  ${r.created_at.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}  ${r.name} <${r.email}>`);
  if (r.kind) console.log(`문의 유형: ${r.kind}`);
  if (r.talk) console.log(`관련 발표: ${r.talk}`);
  console.log(r.message);
  const files = await database.query("select place, type, data from inquiry_file where inquiry_id = $1 order by place", [r.id]);
  if (files.rows.length) await mkdir("out/inquiries", { recursive: true });
  for (const f of files.rows) {
    const path = `out/inquiries/${r.id}-${f.place + 1}.${f.type.split("/")[1]}`;
    await writeFile(path, f.data);
    console.log(`첨부: ${path}`);
  }
}
await database.end();
