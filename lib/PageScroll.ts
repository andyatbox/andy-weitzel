/**
 * The page's own move — the one journey the site has, from the landing down
 * on to the work, and back.
 *
 * Deliberately not the document's scroll. Nothing here is a document: the
 * landing is a fixed plate with a WebGL reel inside a monogram, the work is a
 * fixed canvas, and both are *placed* by this number rather than flowed.
 *
 * And deliberately not a scroll at all any more. It began as one — a wheel on
 * the landing moved the page, and the work came up under it — but a wheel is
 * also how the gallery is read, and the two could not be told apart: a notch
 * on the landing scrolled the teasers of a gallery nobody had arrived at, and
 * the journey and the list fought over every gesture. So the page answers
 * nothing but the two controls that name where they are going: the bar's
 * Portfolio button (`end`) and its logo (`home`). The wheel belongs to the
 * gallery, always.
 *
 * That makes this a tween rather than a chase, and it is written as one: a
 * duration and an ease, from wherever it is to wherever it was sent. A chase
 * closes a share of the gap each frame, which starts at its fastest and never
 * quite arrives — the opposite shape to a move someone has asked for by name,
 * which should leave slowly, travel, and settle.
 */

/** How long the journey takes, each way. Slow on purpose: it is the one
 *  transition on the site that changes where you are. */
const GLIDE_MS = 1500;

/**
 * Cubic in-out: still at both ends, and most of the travel in the middle.
 *
 * Not the quintic the ScrollEngine lands on an item with. A quintic is almost
 * flat for its first quarter — over a journey this long that is nearly half a
 * second in which a button that was just pressed appears to have done
 * nothing, which reads as a dropped click rather than as a slow start. A
 * cubic leaves gently and is plainly under way by then.
 */
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v;

export class PageScroll {
  current = 0;
  /** px moved this frame. */
  velocity = 0;
  /** The whole travel: the landing's height, less the docked navbar. */
  max = 0;
  /**
   * True from the moment the journey to the work is committed — not from the
   * moment it arrives. The ease plays out under the lock, which is right: by
   * then the visitor has asked for the work, and everything that asks "are we
   * at the work" during those last frames is answering for the place they are
   * going to.
   */
  locked = false;

  /** Where the tween is heading, and the curve it is on. */
  private from = 0;
  private to = 0;
  private t0 = 0;
  private dur = 0;
  private running = false;

  private glide(to: number, ms = GLIDE_MS) {
    const dest = clamp(to, 0, this.max);
    if (dest === this.current) {
      this.running = false;
      this.velocity = 0;
      return;
    }
    this.from = this.current;
    this.to = dest;
    this.t0 =
      typeof performance === "undefined" ? Date.now() : performance.now();
    // Proportional to how far there is to go, so a journey interrupted
    // half-way back does not take as long as the whole one would.
    const share = this.max > 0 ? Math.abs(dest - this.current) / this.max : 1;
    this.dur = Math.max(260, ms * share);
    this.running = true;
  }

  /**
   * Travel to the work and lock — the Portfolio button, the address bar's way
   * down, and forward out of the landing.
   */
  end() {
    this.locked = true;
    this.glide(this.max);
  }

  /** The navbar's logo: back to the top of the landing. */
  home() {
    this.locked = false;
    this.glide(0);
  }

  /** A direct link to the work: be there, with no journey to watch. */
  jumpToEnd() {
    this.current = this.max;
    this.velocity = 0;
    this.running = false;
    this.locked = true;
  }

  /**
   * The window changed shape. The position is carried across as a share of
   * the travel rather than in px, so a resize at the work leaves you at the
   * work and a resize mid-journey leaves the journey where it was.
   */
  setMax(max: number) {
    const next = Math.max(0, max);
    const was = this.max;
    if (was > 0 && next > 0 && next !== was) {
      const f = next / was;
      this.current *= f;
      this.from *= f;
      this.to *= f;
    }
    this.max = next;
    this.current = clamp(this.current, 0, next);
    this.to = clamp(this.to, 0, next);
    if (this.locked && !this.running) this.current = next;
  }

  reset() {
    this.current = 0;
    this.velocity = 0;
    this.running = false;
    this.locked = false;
  }

  update() {
    if (!this.running) {
      this.velocity = 0;
      return;
    }
    const now =
      typeof performance === "undefined" ? Date.now() : performance.now();
    const k = this.dur > 0 ? Math.min(1, (now - this.t0) / this.dur) : 1;
    const before = this.current;
    this.current = this.from + (this.to - this.from) * ease(k);
    this.velocity = this.current - before;
    if (k >= 1) {
      this.current = this.to;
      this.running = false;
    }
  }

  /** True once the journey has arrived and nothing is moving. */
  get settled() {
    return !this.running;
  }

  /** 0 on the landing, 1 at the work. */
  get progress() {
    return this.max > 0 ? this.current / this.max : 1;
  }
}
