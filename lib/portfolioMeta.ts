/**
 * What the portfolio *is*: what it is called, where it lives, and which
 * Sanity categories count as part of it.
 *
 * Apart from the hooks next door in lib/portfolios, which fetch it, because
 * this has to be readable on the server — the route segment validates an
 * address and titles a page from it — and a module that imports a React hook
 * cannot be. lib/portfolios re-exports all of it, so client code can go on
 * importing from the one place.
 *
 * There used to be two of these, Experiential and Branding, with a switcher
 * between them. They are one list now, because the split asked a visitor to
 * choose a category before seeing any work. The same two categories are back
 * as views *of* the list (VIEWS, below), with all of it shown first. The old
 * shape is at the git tag `pre-single-portfolio`.
 */

export const PORTFOLIO_LABEL = "Portfolio";

/**
 * The Sanity `category` values that belong here, and the order the portfolio
 * is read in when two projects are otherwise equal. The dataset also holds
 * `advertising-rich-media` projects; nothing lists that value, so they are
 * dropped by the fetch in lib/portfolios exactly as they were before.
 *
 * Within the list, order is Sanity's own `orderRank` across *all* of them —
 * the two former portfolios interleave rather than sitting end to end.
 */
export const CATEGORIES: readonly string[] = ["immersive-ux", "branding-print"];

export function inPortfolio(category: string | undefined): boolean {
  return !!category && CATEGORIES.includes(category);
}

/**
 * The navbar's toggle over the work: everything, or one category of it. The
 * labels are the site's own words for what the studio calls Branding & Print
 * and Interactive Experiences.
 *
 * `long` is the fuller name, shown only where the bar has room for it (see
 * `longFits` in SiteNav); `label` is what it falls back to everywhere else.
 * Asked for on 2026-12-28.
 */
export type View = "all" | "branding-print" | "immersive-ux";

export const VIEWS: readonly { value: View; label: string; long?: string }[] = [
  { value: "all", label: "All Work" },
  {
    value: "branding-print",
    label: "Brands",
    long: "Branding & Integrated Marketing",
  },
  {
    value: "immersive-ux",
    label: "Experiential",
    long: "Experiential Marketing & Dev’t",
  },
];

export function inView(item: { category: string }, view: View): boolean {
  return view === "all" || item.category === view;
}
