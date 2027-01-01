/**
 * Public site settings (PRD §4.5). One canonical domain for search; set
 * NEXT_PUBLIC_SITE_URL when a custom domain is chosen.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://slidecue-tau.vercel.app").replace(/\/$/, "");

/** Vercel preview deployments must not be indexed. */
export const IS_PREVIEW = process.env.VERCEL_ENV === "preview";

export const SITE_NAME = "SlideCue";

/** Who runs the service, named in the terms and the privacy policy. Set in Vercel, so no address sits in the public repository. */
export const OPERATOR = process.env.OPERATOR_NAME ?? "(출시 전에 채워요)";
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL ?? "(출시 전에 채워요)";

/** The buttons that lead into the app. Someone new who opens /app itself sees the landing page first (SEEUN, 2027-01-01). */
export const START_PATH = "/app?start=1";

/** Public, indexable pages (for the sitemap). */
export const PUBLIC_PATHS = ["/", "/guides/presentation-rehearsal"] as const;

/** Where anyone can reach us (SEEUN, 2027-01-01), named at the foot of the public pages. */
export const SERVICE_EMAIL = "slidecue@gmail.com";
export const INSTAGRAM = "slidecue.official";
