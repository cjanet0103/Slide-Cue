import { getCriteriaFiles, type Project } from "./db";
import { FEEDBACK_PROBLEMS, MAX_FILE_BYTES, type Feedback, type FeedbackProblem, type FeedbackTalk } from "./feedback";

export class FeedbackError extends Error {
  constructor(readonly problem: FeedbackProblem) {
    super(problem);
  }
}

/** Longest side of a screenshot that is sent; its letters are still easy to read. */
const MAX_SIDE = 2000;

/** Screenshots of large screens would not fit into one request. */
export async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size < 300_000) return file;
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff"; // see-through pictures would turn black
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  return small && small.size < file.size ? small : file;
}

/** Sends the script and what the presenter told about the talk; never its PDF, its title or file names. */
export async function requestFeedback(project: Project, slides: string[]): Promise<Feedback> {
  const talk: FeedbackTalk = {
    slides,
    kind: project.context?.kind,
    other: (project.context?.kind === "other" && project.context.name) || undefined,
    audience: project.audience ?? [],
    targetSec: project.targetSec,
    criteriaText: project.criteriaText ?? "",
  };
  const files = await Promise.all((await getCriteriaFiles(project.id)).map(shrink));
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_FILE_BYTES) throw new FeedbackError("files");
  const body = new FormData();
  body.set("talk", JSON.stringify(talk));
  files.forEach((f) => body.append("criteria", f, "criteria"));
  const answer = await fetch("/api/feedback", { method: "POST", body });
  const said = await answer.json().catch(() => null);
  if (!answer.ok || !said) throw new FeedbackError(FEEDBACK_PROBLEMS.find((p) => p === said?.problem) ?? "failed");
  return { ...said, kind: talk.kind, audience: talk.audience };
}
