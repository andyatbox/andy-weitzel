import type { MetadataRoute } from "next";
import { portfolioSlugs } from "@/lib/projectSlugs";

/**
 * /sitemap.xml: the landing and every project the portfolio lists.
 *
 * It used to answer with the site's own HTML page and a 200, which is the
 * kind of odd answer that makes automated site checks wary. A real one
 * gives search engines, and the crawlers web filters use to categorise a
 * site, a list of what is on it.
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
