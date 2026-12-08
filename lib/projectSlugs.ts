import { CATEGORIES } from "./portfolioMeta";

/**
 * Every project slug the portfolio lists, read on the server. Two callers:
 * the route segment, which uses it to tell a project from a mistyped address
 * and answer the second with a real 404, and the sitemap, which lists them.
 *
 * The filter is the portfolio's own, a thumbnail and a category in
 * `CATEGORIES`, so a slug is real here exactly when the gallery can open it.
 *
 * A plain fetch rather than the Sanity client, so Next caches it: five
 * minutes, short enough that a project published in the studio has an
 * address almost at once, and long enough that the dataset is not in the
 * path of every request. null on any failure, and callers then let the
 * address through. A Sanity outage should show the gallery, not 404 every
 * project.
 */
const QUERY = `*[_type == "project" && defined(thumbnail) && defined(slug.current) && category in $categories] | order(orderRank).slug.current`;

export async function portfolioSlugs(): Promise<string[] | null> {
  const url = new URL("https://qdpuwnm5.apicdn.sanity.io/v2024-01-01/data/query/production");
  url.searchParams.set("query", QUERY);
  url.searchParams.set("$categories", JSON.stringify(CATEGORIES));
  try {
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    const { result } = (await res.json()) as { result?: unknown };
    return Array.isArray(result) ? result.filter((s): s is string => typeof s === "string") : null;
  } catch {
    return null;
  }
}
