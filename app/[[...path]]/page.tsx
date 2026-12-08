import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  legacyRedirect,
  routeFromSegments,
  routeHref,
  routeTitle,
} from "@/lib/routes";
import { portfolioSlugs } from "@/lib/projectSlugs";
import AppMount from "./AppMount";

/**
 * Every URL on the site is this one page.
 *
 * Not for want of routes — the portfolio and its projects are real, linkable
 * addresses (see lib/routes) — but because the site is a single WebGL scene
 * that must survive moving between them. A visitor going from the portfolio
 * to a project is watching one continuous animation; a route change that swapped
 * one page component for another would tear down the canvas, the video decode
 * and the scroll position to rebuild them a frame later.
 *
 * So the segments are matched here, server-side, which is what tells a real
 * address from a 404 and what titles the page, and the app itself moves the
 * URL with the History API from then on. Because every address resolves to
 * this same component, nothing Next does on a back or forward can remount it.
 */

interface PageProps {
  params: Promise<{ path?: string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const segments = (await params).path ?? [];
  // An old address has no metadata of its own: it redirects before it renders.
  if (legacyRedirect(segments)) return {};
  const route = routeFromSegments(segments);
  if (!route) return {};
  const url = routeHref(route);
  // A directly linked project is titled from its slug: the real title lives
  // in Sanity, and fetching it here would put the dataset in the path of
  // every request for the sake of a string the app corrects on load anyway.
  const title = routeTitle(route);
  // `robots` is deliberately not set: it comes from the root layout, so every
  // page here says what the layout says without each one having to remember.
  return {
    title,
    alternates: { canonical: url },
    openGraph: { url, title },
    twitter: { title },
  };
}

export default async function Page({ params }: PageProps) {
  const segments = (await params).path ?? [];
  // A link to one of the old two portfolios still works: the projects didn't
  // move, so the slug carries straight over. A real redirect rather than a
  // quiet rewrite, so anyone who kept the address ends up holding the new one.
  const legacy = legacyRedirect(segments);
  if (legacy) redirect(legacy);
  const route = routeFromSegments(segments);
  // Not one of ours: a 404, rather than a quiet redirect home. A mistyped
  // address should say that it is mistyped.
  if (!route) notFound();
  // A single segment is a project only if the portfolio has one by that
  // name. Unknown ones used to open the gallery with a 200, so every probe a
  // scanner makes (/wp-login.php, /.env, /admin) got a page back, which is
  // the kind of thing that makes corporate web filters wary of a site. If
  // the dataset can't be reached, the address is let through.
  if (route.slug) {
    const slugs = await portfolioSlugs();
    if (slugs && !slugs.includes(route.slug)) notFound();
  }
  // A project in the address means the app opens straight into it, one
  // viewport down, with no journey to watch. `/` is the landing.
  return <AppMount inPortfolio={!!route.slug} slug={route.slug} />;
}
