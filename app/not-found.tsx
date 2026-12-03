/**
 * Anything that isn't a page here. Plain HTML on the site's own white, with
 * the way back out — the app itself is a WebGL scene that takes a moment to
 * arrive, and a wrong address shouldn't start it up just to say no.
 *
 * One way out, not two. There used to be "Start over" and a second button to
 * the portfolio, which were two different addresses; the work shares the
 * landing's now (see lib/routes), so a second button would be the same link
 * twice.
 *
 * The link is an ordinary anchor: from here the app has to load anyway, so
 * there is nothing to preserve by routing it in the client.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center gap-8 bg-white px-6 text-center text-black">
      <p className="text-sm uppercase tracking-[0.3em] text-black/40">404</p>
      <h1 className="max-w-xl text-3xl font-medium leading-tight tracking-tight sm:text-5xl">
        There’s nothing at this address.
      </h1>
      <a
        href="/"
        className="inline-flex items-center rounded-full border border-black px-5 py-2 font-medium text-black transition-colors hover:bg-black hover:text-white"
      >
        Start over
      </a>
    </main>
  );
}
