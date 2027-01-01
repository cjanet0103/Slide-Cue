import Anthropic from "@anthropic-ai/sdk";
import { auth, database } from "@/lib/auth";
import { CONTEXT_KINDS } from "@/lib/db";
import { FEEDBACK_READY, FILE_TYPES, MAX_FILE_BYTES, MAX_LETTERS, type FeedbackProblem, type FeedbackTalk } from "@/lib/feedback";
import { giveBack, keepFree, takeFree } from "@/lib/feedbackCount";
import { analyse } from "@/lib/feedbackServer";

/** Two tries of up to 80 s each. */
export const maxDuration = 180;

/** One free feedback per person. Off while only the team uses it (the user, 2026-12-31); must be on again before the launch. */
const ONE_FREE: boolean = false;

const STATUS: Record<FeedbackProblem, number> = { login: 401, used: 402, busy: 409, files: 413, long: 413, failed: 502 };
const refuse = (problem: FeedbackProblem) => Response.json({ problem }, { status: STATUS[problem] });

const words = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");

/** Anyone can send anything here: take only what we know. */
function readTalk(raw: unknown): FeedbackTalk | null {
  if (typeof raw !== "string") return null;
  let t;
  try {
    t = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!words(t?.slides) || !words(t.audience) || typeof t.criteriaText !== "string") return null;
  if (!t.slides.some((s: string) => s.trim())) return null;
  return {
    slides: t.slides,
    audience: t.audience,
    criteriaText: t.criteriaText,
    kind: CONTEXT_KINDS.find((k) => k.kind === t.kind)?.kind,
    other: typeof t.other === "string" ? t.other.slice(0, 40) : undefined,
    targetSec: Number.isFinite(t.targetSec) && t.targetSec > 0 ? t.targetSec : undefined,
  };
}

export async function POST(request: Request) {
  if (!FEEDBACK_READY) return new Response(null, { status: 404 });
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
  if (!session) return refuse("login");

  const form = await request.formData().catch(() => null);
  const talk = readTalk(form?.get("talk"));
  if (!form || !talk) return refuse("failed");
  if ([...talk.slides, ...talk.audience, talk.criteriaText].join("").length > MAX_LETTERS) return refuse("long");
  const files = form.getAll("criteria").filter((f) => f instanceof File);
  if (files.some((f) => !FILE_TYPES.includes(f.type)) || files.reduce((sum, f) => sum + f.size, 0) > MAX_FILE_BYTES) return refuse("files");

  // On the developer's own computer it can be tried again and again.
  const counted = ONE_FREE && process.env.NODE_ENV === "production";
  const { id } = session.user;
  try {
    if (counted) {
      const free = await takeFree(database, id);
      if (free !== "ok") return refuse(free);
    }
    const feedback = await analyse(new Anthropic({ timeout: 80_000, maxRetries: 1 }), talk, files, request.signal);
    if (counted) await keepFree(database, id);
    return Response.json(feedback);
  } catch (e) {
    if (counted) await giveBack(database, id).catch(() => {});
    // Only the kind of error: its text could carry some of the script.
    console.error("feedback failed:", e instanceof Anthropic.APIError ? `${e.name} ${e.status}` : e instanceof Error ? e.name : "unknown");
    return refuse("failed");
  }
}
