import { useLayoutEffect, useSyncExternalStore } from "react";
import type { Lang } from "./matching";
import { DARK_QUERY, isDark, THEME_KEY, themePref, type ThemePref } from "./theme";

/** Choices remembered in this browser. 설정 changes the same values as the 연습 시작 menu and 내 발표. */
const KEYS = {
  tracking: "slidecue.tracking",
  autoAdvance: "slidecue.autoAdvance",
  audience: "slidecue.audienceScreen",
  fullscreen: "slidecue.fullscreen",
} as const;
const LANG_KEY = "slidecue.lang";
const VIEW_KEY = "slidecue.libraryView";
const AI_KEY = "slidecue.aiAgreed";
const HOWTO_KEY = "slidecue.howToSeen";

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

/** On until turned off (PRD), but the full-screen view only when asked for. */
const byDefault = (pref: SwitchPref) => pref !== "fullscreen";
export const readSwitch = (pref: SwitchPref) => (read(KEYS[pref]) ?? (byDefault(pref) ? "1" : "0")) !== "0";
export const writeSwitch = (pref: SwitchPref, on: boolean) => write(KEYS[pref], on ? "1" : "0");

export function readLang(): LangPref {
  const stored = read(LANG_KEY);
  return stored === "ko" || stored === "en" ? stored : "auto";
}
export const writeLang = (lang: LangPref) => write(LANG_KEY, lang);

/** Agreed once, in this browser, that the script goes to the AI (PRD 4.6). */
export const readAiAgreed = () => read(AI_KEY) === "1";
export const writeAiAgreed = () => write(AI_KEY, "1");

/** 사용 방법 comes up by itself once in this browser. */
export const writeHowToSeen = () => write(HOWTO_KEY, "1");
export const useHowToSeen = () => useSyncExternalStore(subscribe, () => read(HOWTO_KEY) === "1", () => true);

export function readView(): LibraryView {
  const stored = read(VIEW_KEY);
  return stored === "large" || stored === "list" ? stored : "normal";
}
export const writeView = (view: LibraryView) => write(VIEW_KEY, view);

export const readTheme = () => themePref(read(THEME_KEY));
export const writeTheme = (theme: ThemePref) => write(THEME_KEY, theme);
export const useThemePref = () => useSyncExternalStore(subscribe, readTheme, () => "light" as const);

/** Puts the chosen theme on the page while an app screen is open; the public pages stay light. */
export function useTheme() {
  const pref = useThemePref();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const device = matchMedia(DARK_QUERY);
    const apply = () => {
      if (isDark(readTheme(), device.matches)) root.dataset.theme = "dark";
      else delete root.dataset.theme;
    };
    apply();
    device.addEventListener("change", apply);
    return () => {
      device.removeEventListener("change", apply);
      delete root.dataset.theme;
    };
  }, [pref]);
}

export const useViewPref = () => useSyncExternalStore(subscribe, readView, () => "normal" as const);
export const useSwitchPref = (pref: SwitchPref) => useSyncExternalStore(subscribe, () => readSwitch(pref), () => byDefault(pref));
export const useLangPref = () => useSyncExternalStore(subscribe, readLang, () => "auto" as const);
