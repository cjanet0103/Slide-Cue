"use client";

import { useEffect, useRef, useState } from "react";
import { createFollower, follow, moveTo, resumeIn, type Follower } from "@/lib/follow";
import { indexAfterEdit, spokenSoFar, splitVisits, type Lang } from "@/lib/matching";
import { startRecognition, usesLocal, type RecognitionHandle, type StopReason } from "@/lib/speech";
import { startExact, type ExactHandle } from "@/lib/exactSpeech";
import { cosine, embed, embedOnce, semanticState } from "@/lib/semantic";
import { hear, NO_PACE, type LivePace, type PaceWord } from "@/lib/livePace";
import { spokenSize } from "@/lib/pace";
import { splitScript } from "@/lib/scriptSegments";

export type TrackingStatus = "off" | "listening" | "manual";

export interface SlideTranscript {
  slide: number;
  text: string;
}

/** Recent speech used for meaning comparison (longer than the lexical window). */
const SEM_WINDOW_KO = 22;
const SEM_WINDOW_EN_WORDS = 8;
const SEM_INTERVAL_MS = 250;

/** Wall clock for throttling (only ever called from event handlers). */
const clock = () => Date.now();

function semanticWindow(text: string, lang: Lang): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (lang === "ko") return t.slice(-SEM_WINDOW_KO);
  return t.split(" ").slice(-SEM_WINDOW_EN_WORDS).join(" ");
}

/** Meaning scores, valid only for the slide and listening point they were computed for. */
interface SemanticScores {
  slide: number;
  offset: number;
  /** Cosines for this slide's phrases, then the next slide's opening ones. */
  scores: number[];
}

/** Phrases of the next slide that can bring it up. */
const OPENING_PHRASES = 3;
/** Words still being recognized when a slide changes were said on the old one: they arrive within this time. */
const LATE_WORDS_MS = 600;

/** The star first runs to the end of the slide's phrase, then the slide turns (TrackedScript: about 0.4 s at most). */
const SWEEP_MS = 400;

/** Longest wait for the second microphone stream (opening it the first time took 1.5 s). */
const MIC_WAIT_MS = 2000;

export interface TrackingOptions {
  lang: Lang;
  /** Move to the next slide when its opening is said (PRD 자동 넘김). */
  autoAdvance: boolean;
  /** Also write down exactly what is said, for the results (Korean, once its model is installed). */
  exact: boolean;
  /** Called once: the microphone question is answered (allowed or not) and the rehearsal can begin. */
  onSettled: (slide: number) => void;
}

/**
 * Live script tracking: speech recognition (src/lib/speech.ts) → place in the script (src/lib/follow.ts),
 * plus on-device meaning comparison (src/lib/semantic.ts) once its model is ready.
 * Driven from event handlers (start / slide change / stop), not effects.
 * Also collects what was said on each slide visit, saved with the run.
 */
export function useScriptTracking(slides: string[], onAdvance: (nextSlide: number) => void) {
  const [status, setStatus] = useState<TrackingStatus>("off");
  const [manualReason, setManualReason] = useState<StopReason | null>(null);
  const [tracker, setTracker] = useState<Follower | null>(null);
  const [leaving, setLeaving] = useState(false);
  // Goes up with everything recognized: shows that the presenter is heard. And how fast they talk.
  const [heard, setHeard] = useState(0);
  const [pace, setPace] = useState<PaceWord | null>(null);
  const livePace = useRef<LivePace>(NO_PACE);

  const finals = useRef("");
  const interim = useRef("");
  const handle = useRef<RecognitionHandle | null>(null);
  const exact = useRef<ExactHandle | null>(null);
  const lang = useRef<Lang>("ko");
  const slideRef = useRef(0);
  // Where each slide visit starts in spokenSoFar, for per-slide transcripts.
  const visits = useRef<{ slide: number; start: number }[]>([]);
  const slidesRef = useRef(slides);
  const trackerRef = useRef<Follower | null>(null);
  const onAdvanceRef = useRef(onAdvance);
  useEffect(() => {
    slidesRef.current = slides;
    onAdvanceRef.current = onAdvance;
  });
  const autoAdvance = useRef(false);

  /** The next slide was heard: where its script goes on once it is up. */
  const carry = useRef<{ slide: number; index: number; offset: number } | null>(null);

  /** Updates the tracker, and turns the slide when it is over or the next one is being said. */
  const commit = (next: Follower | null) => {
    trackerRef.current = next;
    setTracker(next);
    if (!next || !(next.slideDone || next.next)) return;
    const slide = slideRef.current + 1;
    if (!autoAdvance.current || slide >= slidesRef.current.length || advancedFrom.current === slideRef.current) return;
    advancedFrom.current = slideRef.current;
    carry.current = next.next && { slide, ...next.next };
    // What is said during the sweep belongs to the next slide already.
    const from = spokenSoFar(finals.current, interim.current).length;
    setLeaving(true);
    turn.current = { slide, from, timer: setTimeout(() => onAdvanceRef.current(slide), SWEEP_MS) };
  };

  /** The slide about to turn by itself. */
  const turn = useRef<{ slide: number; from: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const endTurn = () => {
    const ended = turn.current;
    if (ended) clearTimeout(ended.timer);
    turn.current = null;
    setLeaving(false);
    return ended;
  };

  /** The slide that was already turned by itself: once per visit. */
  const advancedFrom = useRef<number | null>(null);

  // Meaning comparison state.
  const segVectors = useRef<{ slide: number; vectors: number[][] } | null>(null);
  const semantic = useRef<SemanticScores | null>(null);
  const semBusy = useRef(false);
  const semDirty = useRef(false);
  const semLast = useRef(0);

  const segmentsOf = (s: number) => splitScript(slidesRef.current[s] ?? "");
  /** Listened for as well, so that the slide can turn by itself. */
  const openingAfter = (s: number) => (autoAdvance.current ? segmentsOf(s + 1).slice(0, OPENING_PHRASES) : []);

  /** Meaning scores to pass to the matcher, only if they match the tracker's current state. */
  const currentSemantic = (t: Follower) => {
    const s = semantic.current;
    return s && s.slide === slideRef.current && s.offset === t.offset && s.scores.length === t.script.segments.length ? s.scores : undefined;
  };

  /** Feed the latest speech (and meaning scores) to the tracker. */
  const update = () => {
    const t = trackerRef.current;
    if (t) commit(follow(t, spokenSoFar(finals.current, interim.current), currentSemantic(t)));
  };

  const prepareSlideVectors = (slide: number) => {
    segVectors.current = null;
    semantic.current = null;
    if (semanticState().state !== "ready") return;
    // This slide's phrases plus the next slide's opening (for auto-advance).
    const phrases = [...segmentsOf(slide), ...openingAfter(slide)];
    if (phrases.length === 0) return;
    embed(phrases)
      .then((vectors) => {
        if (slideRef.current === slide) segVectors.current = { slide, vectors };
      })
      .catch(() => {});
  };

  /** Compute meaning scores for the latest speech (throttled; stale results dropped). */
  const runSemantic = () => {
    const t = trackerRef.current;
    if (!t || semanticState().state !== "ready") return;
    if (!segVectors.current || segVectors.current.slide !== slideRef.current) {
      prepareSlideVectors(slideRef.current);
      return;
    }
    if (semBusy.current) {
      semDirty.current = true;
      return;
    }
    const now = clock();
    if (now - semLast.current < SEM_INTERVAL_MS) {
      semDirty.current = true;
      setTimeout(runSemantic, SEM_INTERVAL_MS - (now - semLast.current));
      return;
    }
    const heard = `${finals.current.slice(t.offset)} ${interim.current}`;
    const text = semanticWindow(heard, lang.current);
    if (text.length < 4) return;
    const slide = slideRef.current;
    const offset = t.offset;
    const { vectors } = segVectors.current;
    semBusy.current = true;
    semDirty.current = false;
    semLast.current = now;
    embedOnce(text)
      .then((v) => {
        if (slideRef.current !== slide) return;
        semantic.current = { slide, offset, scores: vectors.map((sv) => cosine(v, sv)) };
        update();
      })
      .catch(() => {})
      .finally(() => {
        semBusy.current = false;
        if (semDirty.current) runSemantic();
      });
  };

  const onSpeech = (allFinals: string, now: string) => {
    finals.current = allFinals;
    interim.current = now;
    setHeard((n) => n + 1);
    livePace.current = hear(livePace.current, clock(), spokenSize(spokenSoFar(allFinals, now), lang.current), lang.current);
    setPace(livePace.current.word);
    update();
    runSemantic();
  };

  /** Begin tracking at `slide`. Call from the 연습 시작 click. */
  const start = (slide: number, { lang: language, autoAdvance: advance, exact: writeExactly, onSettled }: TrackingOptions) => {
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      onSettled(slideRef.current);
    };
    handle.current?.stop();
    exact.current?.cancel();
    exact.current = writeExactly ? startExact(slide, !usesLocal(language)) : null;
    lang.current = language;
    autoAdvance.current = advance;
    endTurn();
    advancedFrom.current = null;
    carry.current = null;
    slideRef.current = slide;
    finals.current = "";
    interim.current = "";
    setHeard(0);
    setPace(null);
    livePace.current = NO_PACE;
    visits.current = [{ slide, start: 0 }];
    setManualReason(null);
    commit(createFollower(segmentsOf(slide), openingAfter(slide), language));
    prepareSlideVectors(slide);
    const h = startRecognition({
      lang: language,
      onResult: onSpeech,
      onSound: (samples, rate) => exact.current?.hear(samples.slice(), rate),
      onReady: () => {
        const writing = exact.current;
        if (settled || !writing) return settle();
        // The clock starts once both hear, or the first words would be missing from the results.
        const enough = new Promise((done) => setTimeout(done, MIC_WAIT_MS));
        void Promise.race([writing.listen(), enough]).then(() => exact.current === writing && settle());
      },
      onStop: (reason) => {
        handle.current = null;
        setManualReason(reason);
        setStatus("manual");
        settle();
      },
    });
    handle.current = h;
    if (h) {
      setStatus("listening");
    } else {
      setStatus("manual");
      setManualReason("error");
      settle();
    }
  };

  /** Slide changed: drop pending recognition for the old slide; start the new one at its top. */
  const changeSlide = (slide: number) => {
    if (status === "off") return;
    const last = visits.current[visits.current.length - 1];
    if (last?.slide === slide) return;
    // The new slide starts from now: words still in progress belong to the old one.
    // (Unless it was those words that brought it up.)
    const spoken = spokenSoFar(finals.current, interim.current);
    const turned = endTurn();
    const byItself = turned?.slide === slide ? turned : null;
    const begun = carry.current?.slide === slide ? carry.current : null;
    carry.current = null;
    const listenFrom = begun?.offset ?? byItself?.from ?? spoken.length;
    slideRef.current = slide;
    const visit = { slide, start: Math.max(last?.start ?? 0, listenFrom) };
    visits.current.push(visit);
    exact.current?.turnTo(slide);
    if (!begun) setTimeout(() => {
      // Still this visit (not moved on, stopped or restarted): give the late words to the old slide.
      if (handle.current && visits.current[visits.current.length - 1] === visit)
        visit.start = Math.max(visit.start, spokenSoFar(finals.current, interim.current).length);
    }, LATE_WORDS_MS - (byItself ? SWEEP_MS : 0));
    advancedFrom.current = null;
    commit(follow(createFollower(segmentsOf(slide), openingAfter(slide), lang.current, listenFrom, begun?.index), spoken));
    prepareSlideVectors(slide);
  };

  /** Manual correction: the presenter clicked a phrase. */
  const selectSegment = (index: number) => {
    semantic.current = null;
    endTurn();
    advancedFrom.current = null;
    const t = trackerRef.current;
    if (t) commit(moveTo(t, index, spokenSoFar(finals.current, interim.current).length));
  };

  /** The script was edited while paused: go on with the new one from the same place. */
  const followEdited = () => {
    const t = trackerRef.current;
    if (!t) return;
    const slide = slideRef.current;
    prepareSlideVectors(slide); // the next slide's opening may have changed too
    const before = t.script.segments;
    const segments = segmentsOf(slide);
    const opening = openingAfter(slide);
    const now = [...segments, ...opening];
    if (segments.length === t.own && now.length === before.length && now.every((s, i) => s === before[i])) return;
    const index = indexAfterEdit(before.slice(0, t.own), segments, t.index);
    commit(resumeIn(t, segments, opening, index, spokenSoFar(finals.current, interim.current).length));
  };
  const followEditedRef = useRef(followEdited);
  useEffect(() => {
    followEditedRef.current = followEdited;
  });
  useEffect(() => followEditedRef.current(), [slides]);

  /** Stop listening; returns what was said on each slide visit (empty visits left out), and the exact text to finish or cancel. */
  const stop = (): { transcripts: SlideTranscript[]; texts: string[]; exact: ExactHandle | null } => {
    handle.current?.stop();
    handle.current = null;
    endTurn();
    const texts = splitVisits(spokenSoFar(finals.current, interim.current), visits.current.map((v) => v.start));
    const transcripts = visits.current.map((v, i) => ({ slide: v.slide, text: texts[i] })).filter((v) => v.text);
    setStatus("off");
    commit(null);
    autoAdvance.current = false;
    segVectors.current = null;
    semantic.current = null;
    const writing = exact.current;
    exact.current = null;
    return { transcripts, texts, exact: writing };
  };

  /** Rehearsal paused: don't listen until it goes on. */
  const setPaused = (paused: boolean) => {
    handle.current?.setPaused?.(paused);
    exact.current?.setPaused(paused);
    livePace.current = NO_PACE;
    setPace(null);
  };

  // Stop the microphone if the editor goes away mid-rehearsal.
  useEffect(
    () => () => {
      handle.current?.stop();
      exact.current?.cancel();
      if (turn.current) clearTimeout(turn.current.timer);
    },
    [],
  );

  // Dev-only: `__slidecueSpeak("...")` in the console simulates speech while tracking.
  const tracking = status !== "off";
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || !tracking) return;
    const w = window as unknown as { __slidecueSpeak?: (text: string, asInterim?: boolean) => void; __slidecueTracking?: () => unknown };
    // `__slidecueSpeak("…", true)` sends it as in-progress (interim) text instead of confirmed.
    w.__slidecueSpeak = (text: string, asInterim?: boolean) =>
      asInterim ? onSpeech(finals.current, text) : onSpeech(`${finals.current} ${text}`, "");
    (w as unknown as { __slidecueProbe?: (t: string) => Promise<number[]> }).__slidecueProbe = async (t: string) => {
      const v = await embedOnce(t);
      return (segVectors.current?.vectors ?? []).map((sv) => +cosine(v, sv).toFixed(3));
    };
    w.__slidecueTracking = () => ({
      tracker: trackerRef.current && { index: trackerRef.current.index, offset: trackerRef.current.offset },
      charIndex: trackerRef.current?.at ?? -1,
      slideVectors: segVectors.current?.vectors.length ?? 0,
      semantic: semantic.current,
      finalsLength: finals.current.length,
    });
    return () => {
      delete w.__slidecueSpeak;
      delete w.__slidecueTracking;
    };
    // onSpeech only reads refs and stable setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking]);

  return {
    status,
    manualReason,
    /** Highlighted phrase on the current slide, or null when not tracking. */
    segmentIndex: tracker ? tracker.index : null,
    /** Last spoken character in the highlighted phrase (-1 = not started); drives the star marker. */
    charIndex: tracker ? (leaving ? Infinity : tracker.at) : -1,
    heard,
    pace,
    start,
    changeSlide,
    selectSegment,
    setPaused,
    stop,
  };
}
