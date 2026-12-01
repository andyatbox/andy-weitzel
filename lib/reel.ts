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

/** Behind the landing gate (`IntroCube`). 2m57s, a 360–1080 ladder. */
export const REEL_BACKDROP_EMBED =
  "https://play.gumlet.io/embed/6ac0ee1dd6a6ba7c2cbf0b19";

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
