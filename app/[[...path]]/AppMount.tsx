"use client";

import dynamic from "next/dynamic";

/**
 * The app, mounted once for the whole site.
 *
 * It can't be server-rendered: it measures the window before it lays
 * anything out, owns two WebGL contexts and fetches its content from Sanity
 * in the browser. What the server does hand it is the address it was asked
 * for, so a link to the portfolio or to a project arrives already there
 * instead of opening the landing gate and then jumping.
 */
const PortfolioApp = dynamic(() => import("@/components/PortfolioApp"), {
  ssr: false,
});

export default function AppMount({
  inPortfolio,
  slug,
}: {
  /** False is the landing gate. */
  inPortfolio: boolean;
  slug: string | null;
}) {
  return <PortfolioApp initialInPortfolio={inPortfolio} initialSlug={slug} />;
}
