/**
 * The Gumlet asset the landing's reel plays, inside the logo film's mark.
 *
 * There used to be two here: this one, and the full 4m35s reel that the
 * navbar's Work Reel link opened flat and full-screen over the page
 * (`REEL_WATCH_EMBED`, 6b0e2ebd…, and `ReelOverlay`). Work Reel was removed on
 * 2026-12-07, overlay and all; the history has both. The name keeps its
 * `BACKDROP` so that a caller reaching for "the reel" still has to say which
 * one it means, should there ever be a second again.
 *
 * Replacing a Gumlet asset in place regenerates only its DASH output and
 * leaves the HLS ladder on the old video — upload a new asset and swap the id
 * here instead (see CLAUDE.md).
 */

/**
 * Inside the landing's mark (`IntroCube`). 3m18s (198.37s), 1080p59.94. The
 * logo film holds its pill for exactly this long, read off the video rather
 * than stated, so a new asset needs nothing else changed.
 *
 * Swapped on 2026-12-09; the ones before it were 3m17s (6b0faf10…, from
 * 2026-12-02) and 2m57s (6ac0ee1d…). A freshly
 * uploaded Gumlet asset serves its top rendition alone for its first hour or
 * so, at a provisional bitrate — that is a partial ladder, not a mis-encode,
 * so give it an hour and re-read the manifest before changing anything to
 * suit it. `attachHls` caps only when it finds a rendition that fits, so it
 * plays uncapped until the rest land.
 */
export const REEL_BACKDROP_EMBED =
  "https://play.gumlet.io/embed/6b18f1f93d279f2e09166c4d";
