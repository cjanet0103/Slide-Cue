import { auth, database } from "@/lib/auth";
import { INQUIRY_TYPES, MAX_INQUIRY_BYTES, MAX_INQUIRY_FILES, readInquiry, type InquiryProblem } from "@/lib/inquiry";
import { keepInquiry } from "@/lib/inquiryStore";

const STATUS: Record<InquiryProblem, number> = { login: 401, many: 429, files: 413, failed: 502 };
const refuse = (problem: InquiryProblem) => Response.json({ problem }, { status: STATUS[problem] });

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
  if (!session) return refuse("login");

  const form = await request.formData().catch(() => null);
  const inquiry = readInquiry(form?.get("message"), form?.get("talk"));
  if (!form || !inquiry) return refuse("failed");
  const files = form.getAll("file").filter((f) => f instanceof File);
  if (
    files.length > MAX_INQUIRY_FILES ||
    files.some((f) => !INQUIRY_TYPES.includes(f.type)) ||
    files.reduce((sum, f) => sum + f.size, 0) > MAX_INQUIRY_BYTES
  )
    return refuse("files");

  try {
    const read = await Promise.all(files.map(async (f) => ({ type: f.type, data: Buffer.from(await f.arrayBuffer()) })));
    const kept = await keepInquiry(database, session.user.id, inquiry, read);
    return kept === "ok" ? Response.json({ ok: true }) : refuse(kept);
  } catch (e) {
    // Only the kind of error: its text could carry some of the message.
    console.error("inquiry failed:", (e as { code?: string }).code ?? (e instanceof Error ? e.name : "unknown"));
    return refuse("failed");
  }
}
