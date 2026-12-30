import { shrink } from "./feedbackClient";
import { INQUIRY_PROBLEMS, MAX_INQUIRY_BYTES, type InquiryProblem } from "./inquiry";

/** Sends what the presenter wrote; of a talk only its name, never its PDF or script. Undefined = it arrived. */
export async function sendInquiry(message: string, talk: string, files: File[]): Promise<InquiryProblem | undefined> {
  try {
    const small = await Promise.all(files.map(shrink));
    if (small.reduce((sum, f) => sum + f.size, 0) > MAX_INQUIRY_BYTES) return "files";
    const body = new FormData();
    body.set("message", message);
    body.set("talk", talk);
    small.forEach((f) => body.append("file", f, "file")); // without the file's name
    const answer = await fetch("/api/inquiry", { method: "POST", body });
    if (answer.ok) return undefined;
    const said = await answer.json().catch(() => null);
    return INQUIRY_PROBLEMS.find((p) => p === said?.problem) ?? "failed";
  } catch {
    return "failed";
  }
}
