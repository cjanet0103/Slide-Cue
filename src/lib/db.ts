import Dexie, { type EntityTable } from "dexie";
import { replaceInMarks, type Mark } from "./marks";
import type { Part } from "./parts";
import { replaceSentence, type DismissedWording } from "./refine";

/**
 * All presentation data lives only in this browser (PRD §4.5).
 * Schema changes: add a new db.version(n) block; never edit an existing one.
 */

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  pageCount: number;
  currentScriptVersionId: string;
  /** First-page preview as a JPEG data URL (not indexed). */
  thumbnail?: string;
  /** Slide headings the presenter typed; empty/missing = use the PDF's own text. */
  slideTitles?: string[];
  /** Target presentation length in seconds, if the presenter set one. */
  targetSec?: number;
  /** Optional parts (named slide ranges with their own target). Not indexed. */
  parts?: Part[];
  /** Where the talk is given, e.g. { kind: "contest", name: "캡스톤 디자인 공모전" }. */
  context?: PresentationContext;
  /** Settled-wording suggestions the presenter answered with 그대로 둘게요 (PRD F2). Not indexed. */
  dismissedWordings?: DismissedWording[];
}

export type ContextKind = "contest" | "class" | "pitch" | "other";

export interface PresentationContext {
  kind: ContextKind;
  name: string;
}

export const CONTEXT_KINDS: { kind: ContextKind; label: string; namePlaceholder: string }[] = [
  { kind: "contest", label: "공모전", namePlaceholder: "공모전 이름" },
  { kind: "class", label: "수업 발표", namePlaceholder: "과목 이름" },
  { kind: "pitch", label: "IR·데모데이", namePlaceholder: "행사·투자자 미팅 이름" },
  { kind: "other", label: "기타", namePlaceholder: "발표 상황" },
];

export const contextLabel = (kind: ContextKind) => CONTEXT_KINDS.find((k) => k.kind === kind)?.label ?? "";

/** Fields the presenter enters when registering a presentation (and can edit later). */
export interface ProjectInfo {
  name: string;
  context?: PresentationContext;
  targetSec?: number;
}

export type RunMode = "rehearsal" | "live";

/** One rehearsal (or live talk): its timing and the script version it used. */
export interface Run {
  id: string;
  projectId: string;
  mode: RunMode;
  scriptVersionId: string;
  startedAt: number;
  endedAt: number;
  /** Total time excluding explicit pauses. */
  totalMs: number;
  /** Accumulated time per slide. */
  slideMs: number[];
  /** Each slide visit on the run clock, in order. */
  visits: { slide: number; startMs: number; endMs: number }[];
  /** Target length at the time of the run, if any. */
  targetSec?: number;
  /** Parts as set when the run started (later edits don't change past runs). */
  parts?: Part[];
  /** What was said on each slide visit (on-device recognition), when tracking was on. */
  transcripts?: { slide: number; text: string }[];
  /** The presenter's own review note for this run (PRD 개인 회고 메모). Not indexed. */
  memo?: string;
}

export interface PdfFile {
  projectId: string;
  blob: Blob;
}

export interface ScriptVersion {
  id: string;
  projectId: string;
  createdAt: number;
  /** Set once a run has used this version; later edits create a new version. */
  locked: boolean;
  /** Raw script text per slide, index 0 = page 1. */
  slides: string[];
  /** Bold / italic / underline per slide; missing in scripts saved before this existed. Not indexed. */
  marks?: Mark[][];
}

class SlideCueDB extends Dexie {
  projects!: EntityTable<Project, "id">;
  pdfs!: EntityTable<PdfFile, "projectId">;
  scriptVersions!: EntityTable<ScriptVersion, "id">;
  runs!: EntityTable<Run, "id">;

  constructor() {
    super("slidecue");
    this.version(1).stores({
      projects: "id, updatedAt",
      pdfs: "projectId",
      scriptVersions: "id, projectId",
    });
    // v2 (stage 2): rehearsal runs.
    this.version(2).stores({
      runs: "id, projectId, [projectId+startedAt]",
    });
  }
}

/** Saves a finished run and locks the script version it used (PRD §4.1). */
/** Target time and parts for the next rehearsals (past runs keep their own copy). */
export async function updateProjectTiming(projectId: string, timing: { targetSec?: number; parts: Part[] }): Promise<void> {
  await db.projects.update(projectId, {
    targetSec: timing.targetSec,
    parts: timing.parts.length ? timing.parts : undefined,
    updatedAt: Date.now(),
  });
}

/** Save (or clear, with blank text) the review memo of a run. */
export async function saveRunMemo(runId: string, memo: string): Promise<void> {
  const text = memo.trim();
  await db.runs.update(runId, { memo: text ? text : undefined });
}

/**
 * Delete one run. Its script version stays locked (other runs or the history
 * may still point at it); the script itself is untouched.
 */
export async function deleteRun(runId: string): Promise<void> {
  await db.runs.delete(runId);
}

export async function saveRun(run: Run): Promise<void> {
  await db.transaction("rw", db.runs, db.scriptVersions, async () => {
    await db.runs.add(run);
    await db.scriptVersions.update(run.scriptVersionId, { locked: true });
  });
}

/** From now on an edit makes a new version (a rehearsal in progress keeps the script it started with). */
export async function lockScriptVersion(id: string): Promise<void> {
  await db.scriptVersions.update(id, { locked: true });
}

/** Runs of a project, newest first. */
export function listRuns(projectId: string): Promise<Run[]> {
  return db.runs
    .where("[projectId+startedAt]")
    .between([projectId, -Infinity], [projectId, Infinity])
    .reverse()
    .toArray();
}


export const db = new SlideCueDB();

export function newId(): string {
  return crypto.randomUUID();
}

export async function updateProjectInfo(projectId: string, info: ProjectInfo): Promise<void> {
  await db.projects.update(projectId, {
    name: info.name,
    context: info.context,
    targetSec: info.targetSec,
    updatedAt: Date.now(),
  });
}

export async function createProject(
  info: ProjectInfo,
  pdf: Blob,
  pageCount: number,
  thumbnail?: string,
): Promise<Project> {
  const { name, context, targetSec } = info;
  const now = Date.now();
  const version: ScriptVersion = {
    id: newId(),
    projectId: "",
    createdAt: now,
    locked: false,
    slides: Array.from({ length: pageCount }, () => ""),
  };
  const project: Project = {
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    pageCount,
    currentScriptVersionId: version.id,
    thumbnail,
    context,
    targetSec,
  };
  version.projectId = project.id;
  await db.transaction("rw", db.projects, db.pdfs, db.scriptVersions, async () => {
    await db.projects.add(project);
    await db.pdfs.add({ projectId: project.id, blob: pdf });
    await db.scriptVersions.add(version);
  });
  return project;
}

/**
 * Saves one slide's script into the project's current version.
 * If that version is locked (already used by a run), copies it into a new
 * version first so past runs keep the script they used (PRD §4.1).
 */
export function saveSlideScript(projectId: string, slideIndex: number, text: string, marks: Mark[]): Promise<void> {
  return updateScripts(projectId, (slides, allMarks) => {
    slides[slideIndex] = text;
    allMarks[slideIndex] = marks;
  });
}

/** Saves a presenter-chosen heading for one slide; "" goes back to the automatic one. */
export async function saveSlideTitle(projectId: string, slideIndex: number, title: string): Promise<void> {
  await db.transaction("rw", db.projects, async () => {
    const project = await db.projects.get(projectId);
    if (!project) throw new Error("project not found");
    const titles = Array.from({ length: project.pageCount }, (_, i) => project.slideTitles?.[i] ?? "");
    titles[slideIndex] = title.trim();
    await db.projects.update(projectId, { slideTitles: titles });
  });
}

/** Replaces every slide's script at once (used by "paste the whole script"). */
export function saveAllSlideScripts(projectId: string, texts: string[]): Promise<void> {
  return updateScripts(projectId, (slides, marks) => {
    texts.forEach((t, i) => {
      if (i >= slides.length) return;
      slides[i] = t;
      marks[i] = [];
    });
  });
}

/**
 * F2 (PRD §4.4): puts the wording the presenter actually said in place of one
 * sentence of the CURRENT script. Only that sentence changes; a script used by
 * a run becomes a new version, so past runs keep theirs. Returns "changed" (and
 * saves nothing) when that sentence is no longer in the current script.
 */
export async function adoptSpokenSentence(
  projectId: string,
  slideIndex: number,
  sentence: string,
  replacement: string,
): Promise<"applied" | "changed"> {
  let result: "applied" | "changed" = "changed";
  await updateScripts(projectId, (slides, marks) => {
    const before = slides[slideIndex] ?? "";
    const next = replaceSentence(before, sentence, replacement);
    if (next === null) return false;
    const added = next.length - before.length + sentence.length;
    marks[slideIndex] = replaceInMarks(marks[slideIndex] ?? [], before.indexOf(sentence), sentence.length, added);
    slides[slideIndex] = next;
    result = "applied";
  });
  return result;
}

/** 그대로 둘게요: keep the script; this wording is not suggested again. */
export async function dismissWording(projectId: string, d: DismissedWording): Promise<void> {
  await db.transaction("rw", db.projects, async () => {
    const project = await db.projects.get(projectId);
    if (!project) throw new Error("project not found");
    await db.projects.update(projectId, { dismissedWordings: [...(project.dismissedWordings ?? []), d] });
  });
}

/** `edit` returns false to leave the script untouched (no new version). */
async function updateScripts(projectId: string, edit: (slides: string[], marks: Mark[][]) => void | false): Promise<void> {
  await db.transaction("rw", db.projects, db.scriptVersions, async () => {
    const project = await db.projects.get(projectId);
    if (!project) throw new Error("project not found");
    const current = await db.scriptVersions.get(project.currentScriptVersionId);
    if (!current) throw new Error("script version not found");

    const slides = [...current.slides];
    const marks = slides.map((_, i) => current.marks?.[i] ?? []);
    if (edit(slides, marks) === false) return;
    const now = Date.now();

    if (current.locked) {
      const next: ScriptVersion = { id: newId(), projectId, createdAt: now, locked: false, slides, marks };
      await db.scriptVersions.add(next);
      await db.projects.update(projectId, { currentScriptVersionId: next.id, updatedAt: now });
    } else {
      await db.scriptVersions.update(current.id, { slides, marks });
      await db.projects.update(projectId, { updatedAt: now });
    }
  });
}
