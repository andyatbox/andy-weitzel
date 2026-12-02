/**
 * The two Gumlet assets the reel surfaces play.
 *
 * There was one id here, shared, because both surfaces showed the same film
 * and the danger was that they drift apart. They are deliberately different
 * films now, and the danger is the opposite one — that a caller reaches for
 * "the reel" and gets the wrong surface's — so there is no shared name left
 * to grab by accident. Each surface imports its own.
 *
 * `BACKDROP` is wallpaper: it runs behind the landing gate under a scrim and
 * a shader, silent, looping, never looked at directly. `WATCH` is the piece
 * someone chooses to sit through from the Reel button, shown flat with
 * nothing between it and the viewer.
 *
 * Replacing a Gumlet asset in place regenerates only its DASH output and
 * leaves the HLS ladder on the old video — upload a new asset and swap the id
 * here instead (see CLAUDE.md).
 */

/**
 * Behind the landing gate (`IntroCube`). 3m17s, 1080p59.94, no audio track.
 *
 * Swapped on 2026-12-02; the one before it was 2m57s (6ac0ee1d…). At the
 * time of the swap its manifest advertised 1080p alone — the partial ladder
 * a Gumlet asset serves for its first hour, not a mis-encode (see
 * `REEL_WATCH_EMBED` below and CLAUDE.md). `attachHls` caps only when it
 * finds a rendition that fits, so it plays uncapped until the rest land.
 */
export const REEL_BACKDROP_EMBED =
  "https://play.gumlet.io/embed/6b0faf101af6301d8902220e";

/**
 * The full reel (`ReelOverlay`). 4m35s, a 360-1080 ladder like the backdrop's.
 *
 * It did not look like that for the first hour after upload: Gumlet publishes
 * the top rendition before the rest are encoded, so the master manifest
 * briefly advertised 1080p alone, at a provisional bitrate three times the
 * finished one. Nothing is wrong with a new asset that reads that way — give
 * it an hour and re-read the manifest before changing anything to suit it.
 */
export const REEL_WATCH_EMBED =
  "https://play.gumlet.io/embed/6b0e2ebd787910661dac4548";
