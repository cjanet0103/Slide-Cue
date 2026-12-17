/**
 * Public site settings (PRD §4.5). One canonical domain for search; set
 * NEXT_PUBLIC_SITE_URL when a custom domain is chosen.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://slidecue-tau.vercel.app").replace(/\/$/, "");

/** Vercel preview deployments must not be indexed. */
export const IS_PREVIEW = process.env.VERCEL_ENV === "preview";

export const SITE_NAME = "SlideCue";

/** Public, indexable pages (for the sitemap). */
export const PUBLIC_PATHS = ["/", "/guides/presentation-rehearsal"] as const;
