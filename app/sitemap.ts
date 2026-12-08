import type { MetadataRoute } from "next";
import { portfolioSlugs } from "@/lib/projectSlugs";

/**
 * /sitemap.xml: the landing and every project the portfolio lists.
 *
 * The site is noindex (see `robots` in app/layout.tsx), so this is not here
 * to be ranked. It is here because /sitemap.xml used to answer with the
 * site's own HTML page and a 200, which is the kind of odd answer that makes
 * automated site checks wary. A real one also gives the crawlers that web
 * filters use to categorise a site a list of what is on it.
 *
 * Refreshed with the slug list, every five minutes.
 */
const SITE_URL = "https://www.andyweitzel.com";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const slugs = (await portfolioSlugs()) ?? [];
  return [
    { url: `${SITE_URL}/` },
    ...slugs.map((slug) => ({ url: `${SITE_URL}/${encodeURIComponent(slug)}` })),
  ];
}
