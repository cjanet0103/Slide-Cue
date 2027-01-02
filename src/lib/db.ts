import Dexie, { type EntityTable } from "dexie";
import { replaceInMarks, sliceMarks, type Mark } from "./marks";
import type { Month } from "./library";
import { cutSentence, placeOfCut, replaceSentence, type CutSentence } from "./refine";
import type { Feedback } from "./feedback";
import type { Sticker } from "./stickers";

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
  /** Where the talk is given, e.g. { kind: "contest", name: "캡스톤 디자인 공모전" }. */
  context?: PresentationContext;
  /** Month the talk is given, or its day ("2027-01-12"), if chosen. Not indexed. */
  when?: Month;
  /** Time of day it starts, "15:00", set in the calendar. Not indexed. */
  time?: string;
  /** Who listens (PRD 6단계). Not indexed. */
  audience?: string[];
  /** Judging criteria written by hand; pictures and PDFs of them are in `criteria`. Not indexed. */
  criteriaText?: string;
  /** Folder it is kept in; missing = not in a folder. Not indexed. */
  folderId?: string;
  /** Last time it was opened (최근). Missing in decks not opened since this existed. Not indexed. */
  openedAt?: number;
  /** When it was made a favourite (즐겨찾기); missing = it is not one. Not indexed. */
  starredAt?: number;
  /** Pasted script divided over the slides, not confirmed yet (PRD 6단계). Not indexed. */
  scriptDraft?: ScriptDraft;
  /** The whole script as pasted, until it is confirmed. Not indexed. */
  pastedScript?: string;
  /** AI feedback on the draft, less what was closed (PRD 6단계); dropped on confirming. Not indexed. */
  feedback?: Feedback;
}

export interface ScriptDraft {
  slides: string[];
  marks?: Mark[][];
  /** The PDF has no text to go by: divided evenly, in order. */
  byOrder?: boolean;
  /** Written slide by slide from blank, not divided from a pasted script. */
  byHand?: boolean;
  /** AI notes already applied to it, by id. */
  applied?: string[];
  /** Moved or edited since it was divided. */
  touched?: boolean;
}

/** A folder in 내 발표; folders never hold folders. */
export interface Folder {
  id: string;
  name: string;
  createdAt: number;
  /** As in Project. */
  starredAt?: number;
  /** Stuck on its front, the top one last (not indexed). */
  stickers?: Sticker[];
}

/** Written into the calendar by hand, e.g. 리허설. Talks are not kept here: a deck's own `when` puts it there. */
export interface CalendarEvent {
  id: string;
  name: string;
  day: string;
  time?: string;
  createdAt: number;
}

/** Split by who listens and what they decide (PRD 3단계). The first four names are stored in older decks: keep them. */
export type ContextKind = "class" | "contest" | "pitch" | "other" | "work" | "interview" | "event" | "activity" | "research";

export interface PresentationContext {
  kind: ContextKind;
  /** Typed in older decks (과목 이름…); no longer asked, kept as it was. */
  name: string;
}

export const CONTEXT_KINDS: { kind: ContextKind; label: string }[] = [
  { kind: "class", label: "수업" },
  { kind: "contest", label: "공모전·대회" },
  { kind: "research", label: "연구·학회" },
  { kind: "activity", label: "동아리·대외활동" },
  { kind: "pitch", label: "투자" },
  { kind: "work", label: "업무" },
  { kind: "interview", label: "면접" },
  { kind: "event", label: "강연·행사" },
  { kind: "other", label: "기타" },
];

/** Who usually listens, per kind (PRD 3단계). */
export const AUDIENCES: Record<ContextKind, string[]> = {
  class: ["교수", "학생"],
  contest: ["심사위원"],
  research: ["지도교수", "연구자", "논문 심사위원"],
  activity: ["부원", "운영진"],
  pitch: ["투자자", "평가위원"],
  work: ["상사", "고객"],
  interview: ["면접관"],
  event: ["일반 청중"],
  other: [],
};

export const contextLabel = (kind: ContextKind) => CONTEXT_KINDS.find((k) => k.kind === kind)?.label ?? "";

/** Fields the presenter enters when registering a presentation (and can edit later). */
export interface ProjectInfo {
  name: string;
  context?: PresentationContext;
  when?: Month;
  targetSec?: number;
  audience?: string[];
  criteriaText?: string;
  /** Missing = leave the stored ones as they are. */
  criteriaFiles?: File[];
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
  /** What was said on each slide visit (on-device recognition), when tracking was on. */
  transcripts?: { slide: number; text: string }[];
  /** The same in exact words (exactSpeech.ts), which leave out 어 and words said twice: those are in `transcripts`. Not indexed. */
  exact?: { slide: number; text: string }[];
  /** The presenter's own review note for this run (PRD 개인 회고 메모). Not indexed. */
  memo?: string;
}

export interface PdfFile {
  projectId: string;
  blob: Blob;
}

/** Pictures and PDFs of the judging criteria. They stay on this device until the presenter agrees to AI feedback. */
export interface CriteriaFiles {
  projectId: string;
  files: File[];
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
  folders!: EntityTable<Folder, "id">;
  criteria!: EntityTable<CriteriaFiles, "projectId">;
  events!: EntityTable<CalendarEvent, "id">;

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
    // v3 (first release, step 3): folders in 내 발표.
    this.version(3).stores({
      folders: "id, createdAt",
    });
    // v4 (first release, step 6): judging criteria.
    this.version(4).stores({
      criteria: "projectId",
    });
    // v5: events of the calendar.
    this.version(5).stores({
      events: "id, day",
    });
  }
}

/** Saves a finished run and locks the script version it used (PRD §4.1). */
/** Target time for the next rehearsals (past runs keep their own copy). */
export async function updateProjectTiming(projectId: string, targetSec: number | undefined): Promise<void> {
  await db.projects.update(projectId, {
    targetSec,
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
  const { criteriaFiles, name, context, when, targetSec, audience, criteriaText } = info;
  await db.transaction("rw", db.projects, db.criteria, async () => {
    await db.projects.update(projectId, { name, context, when, targetSec, audience, criteriaText, updatedAt: Date.now() });
    if (criteriaFiles?.length) await db.criteria.put({ projectId, files: criteriaFiles });
    else if (criteriaFiles) await db.criteria.delete(projectId);
  });
}

export async function getCriteriaFiles(projectId: string): Promise<File[]> {
  return (await db.criteria.get(projectId))?.files ?? [];
}

/** Puts a deck on a day of the calendar; "2027-01" or undefined takes it off its day. */
export async function setTalkDay(projectId: string, when: Month | undefined, time?: string): Promise<void> {
  await db.projects.update(projectId, { when, time });
}

export async function saveEvent(event: Omit<CalendarEvent, "id" | "createdAt"> & { id?: string }): Promise<void> {
  if (event.id) await db.events.update(event.id, { name: event.name, day: event.day, time: event.time });
  else await db.events.add({ ...event, id: newId(), createdAt: Date.now() });
}

export async function deleteEvent(id: string): Promise<void> {
  await db.events.delete(id);
}

/** Opening a deck puts it first in 최근. */
export async function markOpened(projectId: string): Promise<void> {
  await db.projects.update(projectId, { openedAt: Date.now() });
}

/** Deletes a deck with everything that belongs to it. */
export async function deleteProject(projectId: string): Promise<void> {
  await db.transaction("rw", [db.projects, db.pdfs, db.scriptVersions, db.runs, db.criteria], async () => {
    await db.criteria.delete(projectId);
    await db.runs.where("projectId").equals(projectId).delete();
    await db.scriptVersions.where("projectId").equals(projectId).delete();
    await db.pdfs.delete(projectId);
    await db.projects.delete(projectId);
  });
}

/** Several at once from 내 발표: all of it, or nothing if one fails. */
export async function deleteItems(deckIds: string[], folderIds: string[]): Promise<void> {
  await db.transaction("rw", [db.projects, db.pdfs, db.scriptVersions, db.runs, db.folders, db.criteria], async () => {
    for (const id of deckIds) await deleteProject(id);
    for (const id of folderIds) await deleteFolder(id);
  });
}

export async function moveDecks(deckIds: string[], folderId: string | undefined): Promise<void> {
  await db.transaction("rw", db.projects, async () => {
    for (const id of deckIds) await moveToFolder(id, folderId);
  });
}

export async function createFolder(name: string): Promise<Folder> {
  const folder: Folder = { id: newId(), name, createdAt: Date.now() };
  await db.folders.add(folder);
  return folder;
}

export async function renameFolder(folderId: string, name: string): Promise<void> {
  await db.folders.update(folderId, { name });
}

export async function saveStickers(folderId: string, stickers: Sticker[]): Promise<void> {
  await db.folders.update(folderId, { stickers });
}

/** undefined takes the deck out of its folder. */
export async function moveToFolder(projectId: string, folderId: string | undefined): Promise<void> {
  await db.projects.update(projectId, { folderId });
}

/** 즐겨찾기 on or off, for a deck or a folder. */
export async function setStarred(item: Project | Folder, on: boolean): Promise<void> {
  const change = { starredAt: on ? Date.now() : undefined };
  if ("pageCount" in item) await db.projects.update(item.id, change);
  else await db.folders.update(item.id, change);
}

/** Deletes the folder only: the decks in it go back to 내 발표. */
export async function deleteFolder(folderId: string): Promise<void> {
  await db.transaction("rw", db.folders, db.projects, async () => {
    const inside = await db.projects.filter((p) => p.folderId === folderId).primaryKeys();
    for (const id of inside) await db.projects.update(id, { folderId: undefined });
    await db.folders.delete(folderId);
  });
}

export async function createProject(
  info: ProjectInfo,
  pdf: Blob,
  pageCount: number,
  thumbnail?: string,
  folderId?: string,
): Promise<Project> {
  const { name, context, when, targetSec, audience, criteriaText, criteriaFiles } = info;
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
    when,
    targetSec,
    audience,
    criteriaText,
    folderId,
  };
  version.projectId = project.id;
  await db.transaction("rw", db.projects, db.pdfs, db.scriptVersions, db.criteria, async () => {
    if (criteriaFiles?.length) await db.criteria.add({ projectId: project.id, files: criteriaFiles });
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
export function saveAllSlideScripts(projectId: string, texts: string[], allMarks?: Mark[][]): Promise<void> {
  return updateScripts(projectId, (slides, marks) => {
    texts.forEach((t, i) => {
      if (i >= slides.length) return;
      slides[i] = t;
      marks[i] = allMarks?.[i] ?? [];
    });
  });
}

/** undefined: confirmed, or pasted anew. */
export async function saveScriptDraft(projectId: string, scriptDraft: ScriptDraft | undefined): Promise<void> {
  await db.projects.update(projectId, { scriptDraft });
}

export async function saveFeedback(projectId: string, feedback: Feedback | undefined): Promise<void> {
  await db.projects.update(projectId, { feedback });
}

export async function savePastedScript(projectId: string, text: string): Promise<void> {
  await db.projects.update(projectId, { pastedScript: text || undefined });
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

/** What dropSentence took out, for putSentenceBack. */
export interface DroppedSentence extends CutSentence {
  marks: Mark[];
}

/** 대본에서 빼기: takes one sentence out of the CURRENT script; past runs keep theirs. Null (nothing saved) when it is gone. */
export async function dropSentence(projectId: string, slide: number, sentence: string): Promise<DroppedSentence | null> {
  let dropped: DroppedSentence | null = null;
  await updateScripts(projectId, (slides, marks) => {
    const c = cutSentence(slides[slide] ?? "", sentence);
    if (!c) return false;
    const at = c.before.length;
    dropped = { ...c, marks: sliceMarks(marks[slide], at, at + c.cut.length) };
    marks[slide] = replaceInMarks(marks[slide], at, c.cut.length, 0);
    slides[slide] = c.before + c.after;
  });
  return dropped;
}

/** Undoes dropSentence; `order`: the slide's sentences in the script of that run. False (nothing saved) when the script around it has changed. */
export async function putSentenceBack(projectId: string, slide: number, dropped: DroppedSentence, order: string[]): Promise<boolean> {
  let done = false;
  await updateScripts(projectId, (slides, marks) => {
    const text = slides[slide] ?? "";
    const place = placeOfCut(text, dropped, order);
    if (!place) return false;
    const { at, insert } = place;
    const gap = (t: string) => t.length - t.trimStart().length;
    const shift = at + gap(insert) - gap(dropped.cut);
    marks[slide] = [
      ...replaceInMarks(marks[slide], at, 0, insert.length),
      ...dropped.marks.map((m) => ({ ...m, from: m.from + shift, to: m.to + shift })),
    ];
    slides[slide] = text.slice(0, at) + insert + text.slice(at);
    done = true;
  });
  return done;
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
