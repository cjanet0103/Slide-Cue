/** 화면 테마 of the app screens; the colours are in tokens.css. No React here: the server layout reads it too. */
export type ThemePref = "light" | "dark" | "system";
export const THEME_KEY = "slidecue.theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

export const themePref = (stored: string | null): ThemePref =>
  stored === "dark" || stored === "system" ? stored : "light";

export const isDark = (pref: ThemePref, deviceDark: boolean) => pref === "dark" || (pref === "system" && deviceDark);

/** Runs before the first paint, so a dark screen never flashes white. Says the same as isDark. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(t==="system"&&matchMedia("${DARK_QUERY}").matches))document.documentElement.dataset.theme="dark"}catch(e){}`;
