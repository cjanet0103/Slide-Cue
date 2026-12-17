import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Everything may be crawled; /app is kept out of search by its own noindex, not here (PRD §4.5).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
