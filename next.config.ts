import type { NextConfig } from "next";

/**
 * Plain hygiene headers on every response. Automated site checks, the kind a
 * corporate web filter leans on for a domain it has no history with, score
 * a site partly on these. None of them changes what a visitor sees. HSTS
 * already comes from Vercel. A Content-Security-Policy is deliberately left
 * out: the site loads Sanity, Gumlet, Open-Meteo and Google Analytics, and
 * a policy that misses one of them breaks the landing.
 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
