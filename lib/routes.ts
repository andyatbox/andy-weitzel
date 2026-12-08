import { PORTFOLIO_LABEL } from "./portfolioMeta";

/**
 * Every URL on the site, in one place:
 *
 *   /                            the page — the landing and the work alike
 *   /<slug>                      one project
 *   /?panel=resume               an overlay, over the page it was opened from
 *
 * **The work has no address of its own.** It used to be `/work`, and that was
 * a page-level URL for something that is not a page: the landing and the
 * gallery are two layers of one screen, a viewport apart, and travelling
 * between them loads nothing. So `/` is the site, and the only thing the
 * address still carries is *which project is open*, which is the one thing
 * anybody links to. `Route` has no `portfolio` flag any more for the same
 * reason — there was nothing left for it to mean.
 *
 * The cost, accepted on purpose: a single unknown segment can no longer be
 * told from a project slug without the dataset, so `/nonsense` opens the
 * gallery rather than 404ing (`/nonsense/more` still 404s). And since the
 * landing and the work share an entry, Back from the work leaves the site
 * rather than returning to the landing — the navbar's logo is the way up,
 * as it is for every other way of being at the work.
 *
 * Plain data and plain functions, deliberately with no "use client": the
 * route segment reads this on the server to tell a real URL from a 404 and to
 * title the page, and the app reads the same thing in the browser to keep the
 * address bar in step with what is on screen.
 *
 * The overlays (resumé, contact) are a query rather than a path
 * because they cover something: a visitor who opens one and presses back
 * should be returned to the page underneath, not sent off it, and a link to
 * one should carry where it was opened from.
 */

/**
 * Every segment the work has ever lived under: the two old portfolios, the
 * `/portfolio` the merge first put them at, and the `/work` that replaced it.
 * Kept because links to them were sent out — a project's address is the thing
 * anyone actually shares — and a 404 is a poor answer to a link that was
 * right when it was given. The route segment redirects these; nothing in the
 * app ever produces one. Add to this list rather than replacing it.
 *
 * It is also what reserves those four words: a project whose slug were one of
 * them would be shadowed by its own history. None is.
 */
export const LEGACY_PATHS: readonly string[] = [
  "experiential",
  "branding",
  "portfolio",
  "work",
];

/**
 * The two overlays that can sit over any page. There was a third, `reel`
 * (the full Work Reel, flat and full-screen); it was removed on 2026-12-07,
 * and an old `?panel=reel` link now simply opens the page under it.
 */
export type Panel = "resume" | "contact";
const PANELS: Panel[] = ["resume", "contact"];

export function asPanel(value: string | null | undefined): Panel | null {
  return PANELS.includes(value as Panel) ? (value as Panel) : null;
}

export interface Route {
  /** The open project, or null for the page itself. */
  slug: string | null;
  panel: Panel | null;
}

export const LANDING: Route = { slug: null, panel: null };

/** The path and query a route lives at. */
export function routeHref(route: Route): string {
  const path = route.slug ? `/${route.slug}` : "/";
  return route.panel ? `${path}?panel=${route.panel}` : path;
}

/**
 * Path segments to a route, or null if they name nothing here — which is what
 * the route segment turns into a 404. A project slug can't be checked without
 * the dataset, so any single segment parses here as one and the app falls
 * back to the gallery if nothing carries it. Two or more segments name
 * nothing: projects sit at the root now.
 *
 * Call `legacyRedirect` first. An old address is one segment too, and would
 * otherwise be read as a slug nothing carries.
 */
export function routeFromSegments(segments: string[]): Route | null {
  if (segments.length === 0) return LANDING;
  if (segments.length > 1) return null;
  return { slug: segments[0] || null, panel: null };
}

/**
 * Where an old two-portfolio address should go instead, or null if it isn't
 * one. The project slug carries over untouched: the projects did not move,
 * only the shelf they were on.
 */
export function legacyRedirect(segments: string[]): string | null {
  if (segments.length === 0 || segments.length > 2) return null;
  if (!LEGACY_PATHS.includes(segments[0])) return null;
  return routeHref({ slug: segments[1] || null, panel: null });
}

/** The route the browser is at, read off the address bar. */
export function currentRoute(): Route {
  const segments = window.location.pathname
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent);
  const route = routeFromSegments(segments) ?? LANDING;
  const panel = asPanel(new URLSearchParams(window.location.search).get("panel"));
  return { ...route, panel };
}

const SITE = "Andy Weitzel";
const HOME_TITLE = "Andy Weitzel — Creative Director";

/**
 * A slug as a title. Only ever a stand-in: it titles the first paint of a
 * directly linked project, and the real title from the dataset replaces it as
 * soon as that arrives.
 */
export function prettySlug(slug: string): string {
  return slug.replace(/-/g, " ").replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());
}

/**
 * The document title for a route. `projectTitle` is the real one once the
 * dataset has answered; without it the slug stands in.
 *
 * One page, one title: `/` is the site's own title whether the visitor is on
 * the landing or down at the work, because there is no longer an address that
 * tells those apart. Only a project titles itself.
 */
export function routeTitle(route: Route, projectTitle?: string | null): string {
  if (!route.slug) return HOME_TITLE;
  return [projectTitle || prettySlug(route.slug), PORTFOLIO_LABEL, SITE].join(
    " — ",
  );
}
