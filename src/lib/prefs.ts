import { useLayoutEffect, useSyncExternalStore } from "react";
import type { Lang } from "./matching";
import { DARK_QUERY, isDark, THEME_KEY, themePref, type ThemePref } from "./theme";

/** Choices remembered in this browser. 설정 changes the same values as the 연습 시작 menu and 내 발표. */
const KEYS = {
  tracking: "slidecue.tracking",
  autoAdvance: "slidecue.autoAdvance",
  audience: "slidecue.audienceScreen",
  fullscreen: "slidecue.startFullscreen", // not the older "slidecue.fullscreen", which the menu wrote when off was usual
} as const;
const LANG_KEY = "slidecue.lang";
const VIEW_KEY = "slidecue.libraryView";
const AI_KEY = "slidecue.aiAgreed";
const HOWTO_KEY = "slidecue.howToSeen";
const HOWTO_DRAFT_KEY = "slidecue.howToDraftSeen";
const FIRST_TALK_KEY = "slidecue.firstTalkSeen";
const SHEET_KEY = "slidecue.scriptSheet";

export type SwitchPref = keyof typeof KEYS;
/** "auto" = the language the script is written in. */
export type LangPref = "auto" | Lang;
/** How 내 발표 lays out its cards. */
export type LibraryView = "normal" | "large" | "list";

const listeners = new Set<() => void>();
/** Storage blocked: choices last until reload. */
const unsaved = new Map<string, string>();

function read(key: string): string | null {
  if (unsaved.has(key)) return unsaved.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
  listeners.forEach((cb) => cb());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** On until turned off (PRD). */
export const readSwitch = (pref: SwitchPref) => read(KEYS[pref]) !== "0";
export const writeSwitch = (pref: SwitchPref, on: boolean) => write(KEYS[pref], on ? "1" : "0");

export function readLang(): LangPref {
  const stored = read(LANG_KEY);
  return stored === "ko" || stored === "en" ? stored : "auto";
}
export const writeLang = (lang: LangPref) => write(LANG_KEY, lang);

/** Agreed once, in this browser, that the script goes to the AI (PRD 4.6). */
export const readAiAgreed = () => read(AI_KEY) === "1";
export const writeAiAgreed = () => write(AI_KEY, "1");

/** How far the script was pulled up in full screen, in % of the window's height. */
export const readSheet = () => Math.min(100, Math.max(0, Number(read(SHEET_KEY)) || 0));
export const writeSheet = (raise: number) => write(SHEET_KEY, raise.toFixed(1));
export const useSheet = () => useSyncExternalStore(subscribe, readSheet, () => 0);

/** 사용 방법 comes up by itself once in this browser. */
export const writeHowToSeen = () => write(HOWTO_KEY, "1");
export const useHowToSeen = () => useSyncExternalStore(subscribe, () => read(HOWTO_KEY) === "1", () => true);
/** The same on the divided draft, which has steps of its own. */
export const writeHowToDraftSeen = () => write(HOWTO_DRAFT_KEY, "1");
export const useHowToDraftSeen = () => useSyncExternalStore(subscribe, () => read(HOWTO_DRAFT_KEY) === "1", () => true);

/** The questions about the very first talk: once in this browser, never again after a talk or 나중에 할게요. */
export const writeFirstTalkSeen = () => write(FIRST_TALK_KEY, "1");
export const useFirstTalkSeen = () => useSyncExternalStore(subscribe, () => read(FIRST_TALK_KEY) === "1", () => true);

export function readView(): LibraryView {
  const stored = read(VIEW_KEY);
  return stored === "large" || stored === "list" ? stored : "normal";
}
export const writeView = (view: LibraryView) => write(VIEW_KEY, view);

export const readTheme = () => themePref(read(THEME_KEY));
export const writeTheme = (theme: ThemePref) => write(THEME_KEY, theme);
export const useThemePref = () => useSyncExternalStore(subscribe, readTheme, () => "light" as const);

/** Full screen has its own light or dark, over the chosen theme; null = not in full screen. */
let fullDark: boolean | null = null;

function applyTheme() {
  const root = document.documentElement;
  if (fullDark ?? isDark(readTheme(), matchMedia(DARK_QUERY).matches)) root.dataset.theme = "dark";
  else delete root.dataset.theme;
}

/** Puts the chosen theme on the page while an app screen is open; the public pages stay light. */
export function useTheme() {
  const pref = useThemePref();
  useLayoutEffect(() => {
    const device = matchMedia(DARK_QUERY);
    applyTheme();
    device.addEventListener("change", applyTheme);
    return () => {
      device.removeEventListener("change", applyTheme);
      delete document.documentElement.dataset.theme;
    };
  }, [pref]);
}

/** Light or dark for as long as full screen is open; the chosen theme (설정) stays as it is and comes back after. */
export function useFullTheme(open: boolean, dark: boolean) {
  useLayoutEffect(() => {
    if (!open) return;
    fullDark = dark;
    applyTheme();
    return () => {
      fullDark = null;
      applyTheme();
    };
  }, [open, dark]);
}

export const useViewPref = () => useSyncExternalStore(subscribe, readView, () => "normal" as const);
export const useSwitchPref = (pref: SwitchPref) => useSyncExternalStore(subscribe, () => readSwitch(pref), () => true);
export const useLangPref = () => useSyncExternalStore(subscribe, readLang, () => "auto" as const);
