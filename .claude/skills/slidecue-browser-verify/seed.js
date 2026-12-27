// Paste into the browser's JavaScript runner on http://localhost:3000 (any /app page).
// Creates a small test presentation (ids start with "t-") in this browser's IndexedDB,
// then opens it. Change PAGES / SLIDES / RUNS as needed.

const PID = "t-proj";
const VID = "t-sv";
const SLIDES = ["안녕하세요. 첫 장 대본입니다.", "두 번째 장 대본입니다.", "세 번째 장 대본입니다."];
const RUNS = [
  // newest last is fine; startedAt decides the order
  // { id: "t-run1", slideMs: [20000, 15000, 10000], transcripts: [{ slide: 0, text: "안녕하세요 첫 장 대본입니다" }] },
];

// A tiny valid PDF with one "Title n" per page.
const n = SLIDES.length;
const kids = Array.from({ length: n }, (_, i) => `${3 + i} 0 R`).join(" ");
const pages = Array.from({ length: n }, (_, i) =>
  `${3 + i} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 225]/Contents ${3 + n + i} 0 R/Resources<</Font<</F1 99 0 R>>>>>>endobj\n`,
).join("");
const contents = Array.from({ length: n }, (_, i) => {
  const s = `BT /F1 32 Tf 60 110 Td (Title ${i + 1}) Tj ET`;
  return `${3 + n + i} 0 obj<</Length ${s.length}>>stream\n${s}\nendstream endobj\n`;
}).join("");
const pdf = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[${kids}]/Count ${n}>>endobj\n${pages}${contents}99 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`;

const now = Date.now();
await new Promise((resolve, reject) => {
  const open = indexedDB.open("slidecue");
  open.onsuccess = () => {
    const db = open.result;
    const tx = db.transaction(["projects", "pdfs", "scriptVersions", "runs"], "readwrite");
    tx.objectStore("projects").put({
      id: PID, name: "시험 발표", createdAt: now, updatedAt: now, pageCount: n,
      currentScriptVersionId: VID, thumbnail: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
    });
    tx.objectStore("pdfs").put({ projectId: PID, blob: new Blob([pdf], { type: "application/pdf" }) });
    tx.objectStore("scriptVersions").put({ id: VID, projectId: PID, createdAt: now, locked: RUNS.length > 0, slides: SLIDES });
    RUNS.forEach((r, i) => {
      const total = r.slideMs.reduce((a, b) => a + b, 0);
      tx.objectStore("runs").put({
        id: r.id, projectId: PID, mode: "rehearsal", scriptVersionId: VID,
        startedAt: now - (RUNS.length - i) * 3600000, endedAt: now - (RUNS.length - i) * 3600000 + total,
        totalMs: total, slideMs: r.slideMs, visits: [], transcripts: r.transcripts,
      });
    });
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = reject;
  };
});
location.href = `/app?project=${PID}`;

/* ---------- cleanup: run this when done (removes every record whose id starts with "t-") ----------
await new Promise((resolve) => {
  const open = indexedDB.open("slidecue");
  open.onsuccess = () => {
    const db = open.result;
    const tx = db.transaction(["projects", "pdfs", "scriptVersions", "runs"], "readwrite");
    const sweep = (store, key) => {
      const s = tx.objectStore(store);
      s.getAll().onsuccess = (e) => e.target.result
        .filter((x) => String(x[key]).startsWith("t-") || String(x.projectId ?? "").startsWith("t-"))
        .forEach((x) => s.delete(x[key]));
    };
    sweep("projects", "id"); sweep("pdfs", "projectId"); sweep("scriptVersions", "id"); sweep("runs", "id");
    tx.oncomplete = () => { db.close(); resolve(); };
  };
});
location.href = "/app";
------------------------------------------------------------------------------------------------- */
