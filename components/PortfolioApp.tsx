"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePortfolioItems } from "@/lib/portfolios";
import {
  asPanel,
  currentRoute,
  prettySlug,
  routeHref,
  routeTitle,
  type Panel,
  type Route,
} from "@/lib/routes";
import { isPageViewWorthy, pageView, reachedWork } from "@/lib/analytics";
import { ScrollEngine } from "@/lib/ScrollEngine";
import { GridScroll } from "@/lib/GridScroll";
import { PageScroll } from "@/lib/PageScroll";
import { matchesTags, tagsPresent } from "@/lib/tags";
import { useViewport } from "@/lib/useViewport";
import Menu from "./Menu";
import { railWidth } from "@/lib/rail";
import Gallery, { columnSlotAt, type GridLabelLayout } from "./Gallery";
import GridLabels from "./GridLabels";
import ProjectModal, { type ActiveProject } from "./project/ProjectModal";
import InfoModal, { type InfoKind } from "./InfoModal";
import ReelOverlay from "./ReelOverlay";
import PsychedelicFX from "./PsychedelicFX";
import AgentIntro, { landingEdge } from "./AgentIntro";
import SiteNav from "./SiteNav";
import Cursor from "./Cursor";

const DRAG_MULTIPLIER = 1.6;
const FLING_MULTIPLIER = 14;
// How long the wheel has to be still, at the work, before the tail of the
// gesture that sent the page there stops being swallowed.
const WHEEL_QUIET_MS = 200;
// How far a finger has to travel up the landing to count as a swipe.
const SWIPE_PX = 30;

/**
 * What is left of the teaser gallery once a project is open: a column down
 * the left of it. "About 200px" — capped against the window as well, so a
 * narrow laptop doesn't give a fifth of itself to the column.
 *
 * Portrait gets none. The column is a *vertical* scroller, and in portrait
 * the gallery runs horizontally across the top of the region; turning it on
 * its side as a project opens would be a different scene, not a resize. So
 * there the gallery leaves the way the list does and the project takes the
 * whole region — the prev/next buttons are how you move along it.
 */
const teaserColumn = (width: number, isLandscape: boolean) =>
  isLandscape ? Math.round(Math.min(200, width * 0.16)) : 0;

/**
 * Opening or closing a project: how long the whole rearrangement takes, and
 * the curve it runs on. Slow on purpose — three things move at once (the list
 * leaves, the gallery narrows to its column, the project is uncovered behind
 * them) and a visitor has to be able to see that they are one move and not
 * three. Cubic in-out, the same curve the page's own journey uses: still at
 * both ends, most of the travel in the middle, and plainly under way within a
 * couple of frames of the click that asked for it.
 */
const OPEN_MS = 1150;
const OPEN_EASE = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// The reel inside the mark is woken a little before the work arrives and the
// landing's own reel is left running until it has, so neither stream starts
// in the frame it is first needed. Shares of the travel, not pixels.
const WORK_NEAR = 0.45;
const WORK_FAR = 0.08;

export default function PortfolioApp({
  initialInPortfolio = false,
  initialSlug = null,
}: {
  /** True when the address named the portfolio; false is the landing gate. */
  initialInPortfolio?: boolean;
  /** The project the address named, if it named one. */
  initialSlug?: string | null;
}) {
  // An address that names the portfolio skips the gate, and one that names a
  // project arrives with it already open: someone sent a link to a piece of
  // work should land on the work, not watch the arrival sequence play at them
  // first and then jump.
  const deepProject = !!(initialInPortfolio && initialSlug);
  // The overlays are a query rather than a path, and the route segment
  // deliberately doesn't read it — it is the one part of the address only the
  // browser acts on — so it is picked up here instead.
  const [initialPanel] = useState<Panel | null>(() =>
    typeof window === "undefined"
      ? null
      : asPanel(new URLSearchParams(window.location.search).get("panel")),
  );
  const viewport = useViewport();
  const allItems = usePortfolioItems();
  const [opened, setOpened] = useState(deepProject);
  const [activeProject, setActiveProject] = useState<ActiveProject | null>(
    deepProject && initialSlug
      ? {
          slug: initialSlug,
          // Stands in for one render. The real title comes with the dataset
          // (see the effect by `ready`), long before the sheet fades up.
          title: prettySlug(initialSlug),
        }
      : null,
  );
  // Where the page is. The landing and the work are stacked on one scroll
  // (see lib/PageScroll), so these are not modes but places:
  //  - `atWork`   the scroll has locked at the portfolio. The page has
  //               stopped answering the wheel, and the address says /work.
  //  - `workNear` most of the way there — the teaser video is woken here
  //               rather than on arrival, so it is playing by the time the
  //               gallery is actually looked at.
  //  - `stuck`    the navbar has reached the top of the window. A little
  //               before the travel ends, since it docks while the landing
  //               is still sliding the last of the stroke's inset away.
  const [atWork, setAtWork] = useState(initialInPortfolio);
  const [workNear, setWorkNear] = useState(initialInPortfolio);
  const [stuck, setStuck] = useState(initialInPortfolio);
  // The navbar's own measured height. Everything about the page's geometry
  // is derived from it — the travel, where the bar rests on the landing, the
  // band the weather sits in, the height of the work — and it cannot be
  // stated here, because the wordmark is set in the display face and its
  // line box is not a number this file can know before the font loads.
  const [navH, setNavH] = useState(0);
  // Resumé / Contact popup + the halftone trigger (hovering those buttons or
  // having their modal open).
  const [infoModal, setInfoModal] = useState<InfoKind | null>(
    initialPanel === "resume" || initialPanel === "contact"
      ? initialPanel
      : null,
  );
  const [reelOpen, setReelOpen] = useState(initialPanel === "reel");
  // The filter view: the rail trades the brand block for the tag row and the
  // strip of teasers becomes a grid. Deliberately not in the address — it is
  // a way of looking at a portfolio, not a place, and a link to it would be
  // a link to a page of someone else's choices.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  // The gallery's WebGL canvas, sampled by the post-process distortion.
  const [galleryCanvas, setGalleryCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const openedRef = useRef(deepProject);
  // True while a Resumé/Contact modal is open, so the global wheel/drag scroll
  // stands down and the modal can scroll natively.
  const infoOpenRef = useRef(initialPanel !== null);
  // A step of a back/forward move that has to wait for the one before it to
  // finish animating (see applyRoute).
  const routeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  // True once the page has come to rest on the work. Until then the wheel
  // and the drag belong to the page itself, and the gallery's hover tooltip
  // has no teaser to name.
  const atWorkRef = useRef(initialInPortfolio);
  // Touch devices fire mouseenter (but not mouseleave) on tap, which would
  // latch the hover effect on. So on touch, ignore hover entirely — the
  // psychedelic effect only shows while a modal is open.
  const isTouch = useMemo(
    () =>
      typeof window !== "undefined" &&
      ((navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window),
    [],
  );
  // The page's own scroll: the landing down on to the work, and the lock at
  // the end of it. Read and written by one rAF loop (see the page loop
  // below), which is also what places all three fixed layers.
  // A wheel or a swipe on the landing is read once as the Portfolio pill.
  // Disarmed the instant it fires (or the pill or chevron is used), and armed
  // again only when the page is back at rest on the landing — so one gesture
  // is one journey, and nothing the same gesture does afterwards counts.
  const landingArmedRef = useRef(!initialInPortfolio);
  // After a gesture has sent the page down, the rest of it (a trackpad's
  // momentum runs on for a second or more) is swallowed until the wheel has
  // gone quiet *at the work*, so its tail doesn't also scroll the teasers.
  const swallowWheelRef = useRef(false);
  const lastWheelAtRef = useRef(0);
  const pageRef = useRef<PageScroll | null>(null);
  if (!pageRef.current) pageRef.current = new PageScroll();
  const page = pageRef.current;
  const landingRef = useRef<HTMLDivElement>(null);
  const workRef = useRef<HTMLDivElement>(null);
  const navOuterRef = useRef<HTMLDivElement>(null);
  // Kicks the page loop when it has stopped because nothing was moving.
  const wakePageRef = useRef<(() => void) | null>(null);
  const wakePage = useCallback(() => wakePageRef.current?.(), []);
  // A nav link is under the cursor: on the landing the reel inside the mark
  // warps, on the work the gallery does. One hover, two answers.
  const [navHover, setNavHover] = useState(false);
  // The page's arrival: set once, when the landing has everything it needs,
  // and read by the landing and the navbar alike (see lib/entrance).
  const [entered, setEntered] = useState(false);
  const enter = useCallback(() => setEntered(true), []);
  const engineRef = useRef<ScrollEngine | null>(null);
  if (!engineRef.current) engineRef.current = new ScrollEngine();
  const engine = engineRef.current;
  // The grid's own scroll, kept apart from the engine so the strip is exactly
  // where it was when the filters close. See lib/GridScroll.
  const gridScrollRef = useRef<GridScroll | null>(null);
  if (!gridScrollRef.current) gridScrollRef.current = new GridScroll();
  const gridScroll = gridScrollRef.current;
  // Read by the window-level pointer handlers, which are subscribed once and
  // must not be torn down and rebuilt every time the filters open.
  const gridOpenRef = useRef(false);
  // Filled in by the gallery: viewport coords to a slot in the grid.
  const hitRef = useRef<((x: number, y: number) => number | null) | null>(null);
  // And where to draw each project's name under its cell.
  const labelRef = useRef<GridLabelLayout | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const projRef = useRef<HTMLDivElement>(null);
  // Shared, mutable open/close progress (0=closed, 1=open). The layout effect
  // eases it each frame and resizes the canvas DOM; the WebGL scene reads the
  // same value, so plane dims, zoom and gap animate together.
  // Open from the first frame when the address named a project, so the
  // teaser is full-screen on arrival instead of growing into it.
  const animRef = useRef({
    t: deepProject ? 1 : 0,
    w: 0,
    h: 0,
    animating: false,
  });
  const anim = animRef.current;

  // Everything in the portfolio, and the part of it the tags let through.
  // The filtered list is what the whole app counts in — the engine's slots,
  // the menu's rows, prev/next, the bottom strip — while the gallery keeps
  // the full one, because a teaser that has just been filtered out still has
  // to be on screen long enough to fade.
  const everything = useMemo(() => allItems ?? [], [allItems]);
  const filterTags = useMemo(() => tagsPresent(everything), [everything]);
  const order = useMemo(
    () =>
      everything
        .map((_, i) => i)
        .filter((i) => matchesTags(everything[i], selectedTags)),
    [everything, selectedTags],
  );
  const items = useMemo(
    () => order.map((i) => everything[i]),
    [order, everything],
  );
  // Mirror into refs so the open handler stays stable (items is a fresh array
  // each render — depending on it directly would re-subscribe the window
  // listeners every render and drop in-progress pointer state).
  const itemsRef = useRef(items);
  itemsRef.current = items;
  // Which project the strip is sitting on, by id rather than by index, so a
  // filter change can put it back on the same work instead of on whatever
  // has inherited its number.
  const activeIdRef = useRef<string | null>(null);
  const activeProjectRef = useRef(activeProject);
  activeProjectRef.current = activeProject;
  // Hover tooltip ("View … Project") element, driven imperatively so mouse
  // tracking never re-renders React.
  const tooltipRef = useRef<HTMLDivElement>(null);
  // Published by the tooltip effect below so the gallery can ask for a repaint
  // when the item under a stationary cursor changes.
  const repaintTip = useRef<(() => void) | null>(null);

  // ---- The address bar ----------------------------------------------------
  //
  // The app moves its own URL instead of routing to it. Every address on the
  // site resolves to one page component (see app/[[...path]]/page.tsx), so a
  // push here changes the address and the history stack without unmounting
  // anything: the two WebGL contexts, the video decode and the scroll
  // position all carry on through a move from a portfolio to a project,
  // which is the whole point of the animation that move plays.
  //
  // `silent` is up wherever a push would be wrong — while the back/forward
  // buttons are being played back into state, since that entry is already in
  // the stack, and across the first half of a move whose last step is what
  // the address should say.
  const silent = useRef(false);
  const routeRef = useRef<Route>({
    slug: deepProject ? initialSlug : null,
    panel: initialPanel,
  });

  /** A route's title, with the project's real one if the dataset is in. */
  const titleFor = useCallback((route: Route) => {
    const item = route.slug
      ? itemsRef.current.find((it) => it.slug === route.slug)
      : null;
    return routeTitle(route, item?.title);
  }, []);

  /**
   * Move to an address. Everything the visitor can click goes through here,
   * so what the address bar says and what is on screen cannot drift apart.
   */
  const go = useCallback(
    (next: Partial<Route>, opts?: { replace?: boolean; force?: boolean }) => {
      if (silent.current && !opts?.force) return;
      const prev = routeRef.current;
      const route = { ...prev, ...next };
      routeRef.current = route;
      const url = routeHref(route);
      const title = titleFor(route);
      document.title = title;
      if (url === window.location.pathname + window.location.search) return;
      if (opts?.replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
      // The address and the title always follow the move; only the count is
      // selective — see isPageViewWorthy.
      if (isPageViewWorthy(prev, route)) pageView(url, title);
    },
    [titleFor],
  );

  /** Put the overlays where an address says they are. */
  const applyPanel = useCallback((panel: Panel | null) => {
    infoOpenRef.current = panel !== null;
    setInfoModal(panel === "resume" || panel === "contact" ? panel : null);
    setReelOpen(panel === "reel");
  }, []);

  useEffect(() => () => clearTimeout(routeTimer.current), []);

  // Down to the work: the bar's Portfolio button, the address bar, and
  // forward out of the landing all come here.
  //
  // It used to be a *gate* answered by a button: a full-page plate over the
  // portfolio, which faded off it when the Portfolio pill was clicked, and
  // before that slid the whole panel home from the window's edge. The work
  // is not behind the landing any more, it is under it, so there is nothing
  // to reveal and nothing to dismiss — only a distance to travel. `end`
  // commits the travel and locks it; the loop eases the rest.
  const goToWork = useCallback(() => {
    // Nothing to push: the work shares the landing's address, because it is
    // the same page one viewport down. The count still wants to know, so it
    // is an event instead of a page view — see lib/analytics.
    go({ slug: null });
    landingArmedRef.current = false;
    // The pill was under the cursor and is about to ride away from it.
    setNavHover(false);
    page.end();
    wakePage();
  }, [go, page, wakePage]);

  // The navbar's logo: back to the top of the landing. The one way back, by
  // design — the wheel belongs to the gallery, so there is no gesture that
  // could mean "up". Nothing is torn down behind it: the work stays exactly
  // as it was, one viewport below, which is what makes this the journey down
  // run backwards.
  const returnToLanding = useCallback(() => {
    if (openedRef.current) {
      openedRef.current = false;
      setOpened(false);
    }
    go({ slug: null, panel: null });
    gridOpenRef.current = false;
    setFiltersOpen(false);
    setSelectedTags([]);
    setNavHover(false);
    page.home();
    wakePage();
  }, [go, page, wakePage]);

  // --- the filter view ----------------------------------------------------
  const closeFilters = useCallback(() => {
    gridOpenRef.current = false;
    setFiltersOpen(false);
  }, []);
  const openFilters = useCallback(() => {
    if (openedRef.current || !atWorkRef.current) return;
    // Whatever the pointer was over when the rail slid away, it is not over
    // it now — and a latched hover would leave the warp running over the
    // grid for as long as the cursor sat still.
    setNavHover(false);
    gridScroll.reset();
    gridOpenRef.current = true;
    setFiltersOpen(true);
  }, [gridScroll]);
  const toggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }, []);
  const resetTags = useCallback(() => setSelectedTags([]), []);

  // Re-anchor the strip whenever the tags change what it shows. The engine
  // counts slots, so a filter that removes three items ahead of the current
  // one would otherwise leave it pointing at a different project — and
  // possibly past the end. Invisible while the grid is up, which is the only
  // time it can happen, and it decides where closing the panel lands.
  //
  // Keyed on the tags rather than on the list, and skipped on the first run:
  // the list also changes when the dataset arrives and when the portfolio
  // does, and an address that named a project has already put the strip on
  // it by then — anchoring again would take it straight back to the first.
  const tagKey = selectedTags.join("|");
  const anchoredFor = useRef<string | null>(null);
  useEffect(() => {
    const first = anchoredFor.current === null;
    anchoredFor.current = tagKey;
    if (first) return;
    const list = itemsRef.current;
    const id = activeIdRef.current;
    const slot = id ? list.findIndex((it) => it.id === id) : -1;
    engine.jumpToIndex(slot >= 0 ? slot : 0);
    if (slot < 0) activeIdRef.current = list[0]?.id ?? null;
    gridScroll.reset();
  }, [tagKey, engine, gridScroll]);

  // The title layer exists while there is something for it to name — the
  // grid's cells, or the teasers in an open project's column — so its frame
  // loop isn't running the rest of the time. It has to outlive either close
  // by the length of that move, or the names would vanish before the teasers
  // they belong to have left.
  const [gridMounted, setGridMounted] = useState(false);
  useEffect(() => {
    if (filtersOpen || opened) {
      setGridMounted(true);
      return;
    }
    const t = setTimeout(() => setGridMounted(false), 1400);
    return () => clearTimeout(t);
  }, [filtersOpen, opened]);

  // Escape leaves the filter view. The close X is at the end of the tag row
  // and a long enough list puts it below the fold on a phone, so the panel
  // has to have a way out that cannot scroll away.
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeFilters();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtersOpen, closeFilters]);

  const selectItem = useCallback(
    (index: number) => {
      if (openedRef.current) return;
      engine.scrollToIndex(index);
    },
    [engine],
  );

  // Menu chevrons: move one teaser without any wheel/drag input.
  const stepItem = useCallback(
    (delta: number) => {
      if (openedRef.current) return;
      engine.stepItems(delta);
    },
    [engine],
  );

  const openProject = useCallback(() => {
    const item = itemsRef.current[engine.activeIndex];
    if (!item) return;
    setActiveProject({ slug: item.slug, title: item.title });
    openedRef.current = true;
    setOpened(true);
    go({ slug: item.slug });
  }, [engine, go]);

  // A tap on a grid cell. Be on that teaser first, then drop the grid and
  // open it: the morph out and the project's own growth run on the same
  // frames, so the cell appears to fly out of the grid and fill the window.
  const openFromGrid = useCallback(
    (slot: number) => {
      if (!itemsRef.current[slot]) return;
      engine.jumpToIndex(slot);
      gridOpenRef.current = false;
      setFiltersOpen(false);
      openProject();
    },
    [engine, openProject],
  );

  const closeProject = useCallback(() => {
    openedRef.current = false;
    setOpened(false);
    go({ slug: null });
  }, [go]);

  // Go to another project. The modal fades
  // out on the project change while the engine slides the full-screen teaser
  // behind it to the new item, then the content fades in. Used by prev/next
  // and by the teaser strip along the bottom.
  const goToProject = useCallback(
    (index: number) => {
      const item = itemsRef.current[index];
      const cur = activeProjectRef.current;
      if (!item || !cur || item.slug === cur.slug) return;
      setActiveProject({ slug: item.slug, title: item.title });
      engine.scrollToIndex(index);
      go({ slug: item.slug });
    },
    [engine, go],
  );

  // Prev/next (wraps at the ends).
  const navigateProject = useCallback(
    (dir: 1 | -1) => {
      const list = itemsRef.current;
      const cur = activeProjectRef.current;
      if (!cur || list.length < 2) return;
      const idx = list.findIndex((it) => it.slug === cur.slug);
      goToProject(((idx < 0 ? 0 : idx) + dir + list.length) % list.length);
    },
    [goToProject],
  );

  const openInfo = useCallback(
    (kind: InfoKind) => {
      infoOpenRef.current = true;
      setInfoModal(kind);
      go({ panel: kind });
    },
    [go],
  );
  const closeInfo = useCallback(() => {
    infoOpenRef.current = false;
    setInfoModal(null);
    go({ panel: null });
  }, [go]);

  // The reel rides the same gate as the info panels: `infoOpenRef` is what
  // tells the window-level scroll/drag handlers and the hover tooltip to
  // stand down, and an overlay covering the gallery wants exactly that.
  const openReel = useCallback(() => {
    infoOpenRef.current = true;
    setInfoModal(null);
    setReelOpen(true);
    go({ panel: "reel" });
  }, [go]);
  const closeReel = useCallback(() => {
    infoOpenRef.current = false;
    setReelOpen(false);
    go({ panel: null });
  }, [go]);

  /**
   * Open the project with this slug. The address bar's way in — a direct link, or back and forward — never a
   * click, which already knows which teaser it is on.
   */
  const openSlug = useCallback(
    (slug: string, opts?: { jump?: boolean }) => {
      const index = itemsRef.current.findIndex((it) => it.slug === slug);
      if (index < 0) {
        // Nothing carries that slug. Show the portfolio and say so in the
        // address bar, rather than hold an empty sheet open on a dead link. Forced, because correcting a bad address is the one
        // push that has to go through while an address is being played back,
        // and a replace so the dead link leaves no entry behind.
        if (openedRef.current) {
          openedRef.current = false;
          setOpened(false);
        }
        setActiveProject(null);
        go({ slug: null }, { replace: true, force: true });
        return;
      }
      const item = itemsRef.current[index];
      setActiveProject({ slug: item.slug, title: item.title });
      // Already open: let the engine carry the full-screen teaser across
      // behind the sheet, the way prev/next does. Otherwise simply be there.
      if (opts?.jump || !openedRef.current) engine.jumpToIndex(index);
      else engine.scrollToIndex(index);
      if (!openedRef.current) {
        openedRef.current = true;
        setOpened(true);
      }
    },
    [engine, go],
  );

  /**
   * Drive the app to match an address. Only the back and forward buttons come
   * through here; everything else changes state and pushes as it goes.
   *
   * A move can still take two steps — back to the gate and forward again has
   * to let the whole arrival sequence run before a project can open over the
   * top of it — so that one waits rather than racing it.
   */
  const applyRoute = useCallback(
    (route: Route) => {
      clearTimeout(routeTimer.current);
      applyPanel(route.panel);

      const slug = route.slug;

      // `/` says only "no project open". It cannot say whether the visitor
      // is on the landing or down at the work, because the two share it — so
      // a pop to it closes whatever is open and leaves the page exactly
      // where it stands. Going back up is the logo's job, and only the
      // logo's.
      if (!slug && atWorkRef.current) {
        if (openedRef.current) closeProject();
        return;
      }

      // Still up on the landing: travel down first. A project named in the
      // address opens once the page has arrived — over a portfolio that is
      // on screen, rather than over one still coming up.
      if (!atWorkRef.current) {
        goToWork();
        if (slug) {
          routeTimer.current = setTimeout(() => openSlug(slug), 900);
        }
        return;
      }

      if (slug) openSlug(slug);
      else if (openedRef.current) closeProject();
    },
    [applyPanel, goToWork, closeProject, openSlug, returnToLanding],
  );

  // Back and forward. That entry is already in the stack, so nothing here may
  // push — `silent` holds the handlers' own pushes off while the address is
  // played back into state.
  useEffect(() => {
    const onPop = () => {
      const route = currentRoute();
      const prev = routeRef.current;
      routeRef.current = route;
      silent.current = true;
      try {
        applyRoute(route);
      } finally {
        silent.current = false;
      }
      const title = titleFor(route);
      document.title = title;
      // Back out of a project is the same return as closing it, and is left
      // uncounted for the same reason.
      if (isPageViewWorthy(prev, route)) pageView(routeHref(route), title);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [applyRoute, titleFor]);

  // Scroll driven by vertical wheel/drag on the entire window. A small
  // movement threshold (4px) ensures taps and menu clicks fire normally —
  // drag mode only engages once the pointer has actually moved. A clean tap
  // on the gallery (no drag) opens the active project; scrolling is suppressed
  // while a project is open.
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let lastTime = 0;
    let flingVelocity = 0;
    let active = false; // pointer is down
    let dragging = false; // threshold crossed — suppress clicks
    let axis: "x" | "y" = "y"; // locked drag axis (horizontal is touch-only)
    let downOnGallery = false;
    const THRESHOLD = 4;
    const overGallery = (t: EventTarget | null) =>
      !!galleryRef.current && galleryRef.current.contains(t as Node);

    // One wheel, two places it can go: the grid, while the filters are up,
    // or the gallery's own strip. An open project takes neither — the sheet
    // scrolls itself.
    //
    // Never the page as a scroll. A wheel on the landing used to move the page
    // down on to the work, which meant the same gesture was both "go to the
    // portfolio" and "read the portfolio": a notch on the landing scrolled
    // the teasers of a gallery nobody had arrived at yet. What it does now is
    // press the Portfolio pill, once: the first wheel down (or swipe up) on
    // the landing starts the journey and disarms itself, the rest of that
    // gesture is swallowed until it has gone quiet at the work, and nothing
    // arms it again until the page is back at rest on the landing.
    const onWheel = (e: WheelEvent) => {
      if (infoOpenRef.current) return;
      // The window swallows wheels to drive the gallery, so the one place on
      // the page with a scrollbar of its own — the tag list, when there are
      // more tags than the rail is tall — has to be let through.
      if ((e.target as Element | null)?.closest?.("[data-filter-scroll]"))
        return;
      const delta =
        e.deltaMode === 1
          ? e.deltaY * 16
          : e.deltaMode === 2
            ? e.deltaY * window.innerHeight
            : e.deltaY;
      const now = performance.now();
      // The tail of the gesture that sent the page down: swallowed until the
      // wheel has gone quiet for a beat at the work.
      if (swallowWheelRef.current) {
        const quiet = now - lastWheelAtRef.current > WHEEL_QUIET_MS;
        lastWheelAtRef.current = now;
        if (!atWorkRef.current || !quiet) {
          e.preventDefault();
          return;
        }
        swallowWheelRef.current = false;
      }
      // On the landing a wheel down is read once as the Portfolio pill.
      if (!atWorkRef.current) {
        if (landingArmedRef.current && delta > 0) {
          e.preventDefault();
          swallowWheelRef.current = true;
          lastWheelAtRef.current = now;
          goToWork();
        }
        return;
      }
      // With a project open the region is two scrollers side by side: the
      // teaser column answers a wheel over itself, and everything else is
      // the project sheet's own (it listens for its own wheel, eased — see
      // lib/useSmoothScroll), so this stands out of the way rather than
      // swallowing it.
      if (openedRef.current) {
        if (overGallery(e.target)) {
          e.preventDefault();
          engine.input(delta);
        }
        return;
      }
      e.preventDefault();
      if (gridOpenRef.current) gridScroll.input(delta);
      else engine.input(delta);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (infoOpenRef.current) return;
      // The landing answers no gesture: the page is moved by name or not at
      // all.
      if (!atWorkRef.current) return;
      // With a project open only the teaser column takes a drag; the sheet
      // beside it scrolls natively.
      if (openedRef.current && !overGallery(e.target)) return;
      // A drag inside the tag list is that list's own scroll, not the
      // gallery's — otherwise flicking through the tags takes the grid with
      // it, which on touch is the only way to reach the ones further down.
      if ((e.target as Element | null)?.closest?.("[data-filter-scroll]"))
        return;
      active = true;
      dragging = false;
      axis = "y";
      downOnGallery = overGallery(e.target);
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      lastTime = performance.now();
      flingVelocity = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!active) return;
      if (!dragging) {
        const totalX = e.clientX - startX;
        const totalY = e.clientY - startY;
        // Vertical engages for any input; horizontal only on touch devices.
        const crossedY = Math.abs(totalY) > THRESHOLD;
        const crossedX = isTouch && Math.abs(totalX) > THRESHOLD;
        if (!crossedX && !crossedY) return;
        dragging = true;
        // Lock to the dominant axis on touch; non-touch is always vertical.
        axis = isTouch && Math.abs(totalX) > Math.abs(totalY) ? "x" : "y";
        // The engine is only told a gesture is in hand when the gesture is
        // actually its own: held with no release to balance it, it would
        // still be waiting the next time the strip is scrolled.
        if (!gridOpenRef.current) engine.setInputHeld(true);
        document.body.style.cursor = "grabbing";
        document.body.classList.add("cursor-drag");
      }
      // Drag up (y) or swipe left (x) advances; the strip follows the finger.
      const d = axis === "x" ? lastX - e.clientX : lastY - e.clientY;
      if (gridOpenRef.current) gridScroll.input(d * DRAG_MULTIPLIER);
      else engine.target += d * DRAG_MULTIPLIER;
      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      flingVelocity = (d / dt) * 16.7;
      lastX = e.clientX;
      lastY = e.clientY;
      lastTime = now;
    };

    const finish = (allowOpen: boolean) => {
      if (!active) return;
      active = false;
      if (dragging) {
        dragging = false;
        // Land in one motion, carrying the fling's momentum. The grid has
        // nothing to land on, so its fling is simply distance.
        if (gridOpenRef.current) gridScroll.release(flingVelocity);
        else engine.release(flingVelocity * FLING_MULTIPLIER);
        document.body.style.cursor = "";
        document.body.classList.remove("cursor-drag");
      } else if (allowOpen && downOnGallery && atWorkRef.current) {
        if (openedRef.current) {
          // The open project's column shows a dozen teasers at once, so a
          // tap means the one under the finger rather than the one in the
          // middle. The strip is evenly pitched, so this is arithmetic
          // (see columnSlotAt for the two conversions it needs) rather than
          // a hit test — unlike the grid below, where the cells are bent and
          // swirled and the question is which cell.
          const box = galleryRef.current?.getBoundingClientRect();
          const sp = engine.spacing;
          const list = itemsRef.current;
          if (box && sp > 0 && list.length) {
            const rel = lastY - (box.top + box.height / 2);
            const raw = columnSlotAt(rel, engine.current, sp);
            const n = list.length;
            goToProject(
              engine.bounded
                ? Math.min(n - 1, Math.max(0, raw))
                : ((raw % n) + n) % n,
            );
          }
        } else if (gridOpenRef.current) {
          // In the grid a tap means the cell under it, not the centre one.
          const slot = hitRef.current?.(lastX, lastY);
          if (slot != null) openFromGrid(slot);
        } else {
          openProject();
        }
      }
    };
    const onPointerUp = () => finish(true);
    const onPointerCancel = () => finish(false);

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);

    // A swipe up on the landing, on touch, is the same one-shot as a wheel
    // down. Touch events rather than the pointer stream above: the browser
    // may claim a vertical pan for itself and cancel the pointer before it
    // has travelled anywhere.
    let touchY: number | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touchY =
        !atWorkRef.current && landingArmedRef.current && !infoOpenRef.current
          ? e.touches[0]?.clientY ?? null
          : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (touchY == null || !landingArmedRef.current) return;
      const y = e.touches[0]?.clientY;
      if (y != null && touchY - y > SWIPE_PX) {
        touchY = null;
        goToWork();
      }
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      document.body.style.cursor = "";
      document.body.classList.remove("cursor-drag");
    };
  }, [
    engine,
    gridScroll,
    page,
    wakePage,
    openProject,
    openFromGrid,
    goToProject,
    goToWork,
    isTouch,
  ]);

  const ready = !!viewport && !!allItems;

  // A directly linked project. The dataset is in by now, so put the strip on
  // it — without travelling there, since it is meant to have been there all
  // along — and take its real title. Nothing has painted yet (this component
  // renders null until the viewport and the portfolios are both in hand), so
  // this still is the first frame, which is why it is a layout effect.
  const deepResolved = useRef(false);
  useLayoutEffect(() => {
    if (!ready || !deepProject || !initialSlug || deepResolved.current) return;
    deepResolved.current = true;
    openSlug(initialSlug, { jump: true });
    document.title = titleFor(routeRef.current);
  }, [ready, deepProject, initialSlug, openSlug, titleFor]);

  // Cursor-following "View … Project" tooltip over the gallery teasers.
  // Non-touch only; hidden while dragging, while a project or info modal is
  // open, and during portfolio switches. Driven imperatively (no re-renders).
  //
  // The label has to refresh without a pointermove: scrolling changes which
  // teaser sits under a stationary cursor, and a move-only update left the
  // tooltip naming the previous project until the mouse happened to twitch.
  // That used to be a permanent rAF; it's now driven by the gallery's
  // index-change callback (published into `repaintTip`), so a parked cursor
  // costs nothing and the main thread isn't woken 60 times a second for it.
  //
  // Depends on `ready`: the component returns null (no DOM at all, including
  // the tooltip div) until viewport + portfolios load, so this effect must
  // re-run once that flips true — otherwise it captures a null ref from a
  // loading-phase render and never attaches its listeners.
  useEffect(() => {
    if (isTouch || !ready) return;
    const tip = tooltipRef.current;
    if (!tip) return;
    let down = false;
    let overGallery = false;

    // The pill shows beside the custom cursor, which swells into its teaser
    // state while it does.
    const hide = () => {
      tip.style.opacity = "0";
      document.body.classList.remove("cursor-teaser");
    };
    // Everything that suppresses the tooltip, checked fresh each frame.
    const suppressed = () =>
      down ||
      !overGallery ||
      openedRef.current ||
      infoOpenRef.current ||
      !atWorkRef.current ||
      // The grid has no one active teaser, so a pill naming one would name
      // the wrong project wherever the cursor happened to be.
      gridOpenRef.current;

    const paint = () => {
      if (suppressed()) {
        hide();
        return;
      }
      const item = itemsRef.current[engine.activeIndex];
      if (!item) {
        hide();
        return;
      }
      // Compare the rendered string, so a filter change that happens to land
      // on the same index is caught too.
      const label = `View ${item.title} Project`;
      if (tip.textContent !== label) tip.textContent = label;
      tip.style.opacity = "1";
      document.body.classList.add("cursor-teaser");
    };

    repaintTip.current = paint;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      overGallery =
        !!galleryRef.current && galleryRef.current.contains(e.target as Node);
      // Position is the cursor's job (it rides beside the trailing ring).
      paint();
    };
    const onDown = () => {
      down = true;
      hide();
    };
    const onUp = () => {
      down = false;
    };
    const onLeave = () => {
      overGallery = false;
      hide();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.documentElement.addEventListener("pointerleave", onLeave);
    paint();
    return () => {
      repaintTip.current = null;
      document.body.classList.remove("cursor-teaser");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [engine, isTouch, ready]);

  // ---- The page itself ---------------------------------------------------
  //
  // The landing and the work are two fixed layers one viewport apart, and the
  // navbar is a third that rides between them. All three are placed from a
  // single number by a single loop, which is the whole of the site's scroll:
  //
  //   landing   translateY(-y)
  //   work      translateY(-y)   (its own top is one landing down)
  //   navbar    translateY(max(0, navRest - y))
  //
  // So the bar rises with the landing and then simply stops, and the work
  // arrives flush underneath it. The travel is the landing's height less the
  // docked bar, which is exactly the distance that takes the landing off the
  // window and brings the work's top to the bar's bottom edge — one number,
  // and nothing in the three layers has to agree about anything else.
  //
  // Written imperatively for the usual reason: this is a gesture, and a React
  // render per frame of it would be a render of the R3F scene inside the
  // landing and of the gallery's whole tree. The four pieces of state the
  // loop does set — docked, near, arrived — each flip once per journey, and
  // are compared against a ref so they cost one render each and not sixty.
  const edge = viewport ? landingEdge(viewport.width) : 0;
  const navRest = viewport
    ? Math.max(0, viewport.height - edge - navH)
    : 0;
  const pageMax = viewport ? Math.max(1, viewport.height - navH) : 1;
  const stuckRef = useRef(initialInPortfolio);
  const nearRef = useRef(initialInPortfolio);
  const seeded = useRef(false);

  useLayoutEffect(() => {
    if (!ready || !viewport) return;
    page.setMax(pageMax);
    // An address that named the work arrives there, with no journey to watch:
    // someone sent a link to the portfolio should land on it.
    if (!seeded.current) {
      seeded.current = true;
      if (initialInPortfolio) page.jumpToEnd();
    }

    let raf = 0;
    const write = () => {
      const y = page.current;
      if (landingRef.current)
        landingRef.current.style.transform = `translateY(${-y}px)`;
      if (workRef.current)
        workRef.current.style.transform = `translateY(${-y}px)`;
      if (navOuterRef.current)
        navOuterRef.current.style.transform = `translateY(${Math.max(
          0,
          navRest - y,
        )}px)`;
    };

    const tick = () => {
      page.update();
      write();

      // The bar is docked a little before the travel ends — the last of the
      // stroke's inset is still sliding away — so this is its own question,
      // asked of the bar's position and not of the page's.
      const isStuck = navRest - page.current <= 0.5;
      if (isStuck !== stuckRef.current) {
        stuckRef.current = isStuck;
        setStuck(isStuck);
      }
      // Waking the teasers takes a moment, so it is asked for on the way
      // rather than on arrival; and let go of well before the landing is
      // back, so a visitor who returns and leaves again doesn't restart it.
      const p = page.progress;
      const near = nearRef.current ? p > WORK_FAR : p > WORK_NEAR;
      if (near !== nearRef.current) {
        nearRef.current = near;
        setWorkNear(near);
      }
      // Arrived: the page has stopped, the wheel belongs to the gallery, and
      // the address says so.
      const here = page.locked && page.settled;
      if (here !== atWorkRef.current) {
        atWorkRef.current = here;
        setAtWork(here);
        if (here) reachedWork();
      }

      // Back at rest on the landing: a wheel or a swipe may send the page
      // down again.
      if (page.settled && !page.locked && page.current === 0) {
        landingArmedRef.current = true;
        swallowWheelRef.current = false;
      }

      if (page.settled) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    // Before paint, so a resize or a deep link is already in place.
    write();
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    wakePageRef.current = wake;
    if (!page.settled) wake();
    return () => {
      if (wakePageRef.current === wake) wakePageRef.current = null;
      cancelAnimationFrame(raf);
    };
  }, [ready, viewport, page, pageMax, navRest, initialInPortfolio, go]);

  // Animate open/close every frame: resize the canvas DOM and slide the menu
  // imperatively, easing the shared `anim.t`. Resizing the canvas per frame
  // forces R3F to re-measure each frame, so the plane dimensions (and camera
  // frustum) animate smoothly instead of jumping when the observer catches up.
  useLayoutEffect(() => {
    if (!viewport) return;
    const { width, isLandscape } = viewport;
    // Everything here is in the work's *region*, which is the window less the
    // docked navbar — not the window. The region is placed as a whole by the
    // page loop; these rects divide it up.
    const height = Math.max(1, viewport.height - navH);
    // The rail is a quarter of the window plus whatever inset a wide display
    // earns, so the canvas is simply what's left — not a fixed three quarters.
    const rail = railWidth(width, isLandscape);
    const closed = isLandscape
      ? { left: rail, top: 0, width: width - rail, height }
      : { left: 0, top: 0, width, height: height * 0.6 };
    // Opening narrows the gallery to a column at the left of the region,
    // uncovering the project that has been sitting behind it. The teasers
    // keep their resting sizing inside it (see Gallery), so the column shows
    // the open project with as many of its neighbours as fit — which is what
    // the strip along the bottom of the sheet used to be for.
    //
    // Portrait has no column to narrow to, so the gallery slides out the way
    // the list does. Its box keeps the size it had, since nothing is going to
    // be seen in it and a resize is the expensive part.
    const col = teaserColumn(width, isLandscape);
    const open = isLandscape
      ? { left: 0, top: 0, width: col, height }
      : { left: -width, top: 0, width, height: height * 0.6 };
    const target = opened ? 1 : 0;
    const mix = (a: number, b: number, e: number) => a + (b - a) * e;

    const apply = (e: number) => {
      const w = mix(closed.width, open.width, e);
      const h = mix(closed.height, open.height, e);
      const g = galleryRef.current;
      if (g) {
        g.style.left = `${mix(closed.left, open.left, e)}px`;
        g.style.top = `${mix(closed.top, open.top, e)}px`;
        g.style.width = `${w}px`;
        g.style.height = `${h}px`;
      }
      const m = menuRef.current;
      if (m) {
        m.style.transform = isLandscape
          ? `translateX(${-e * 100}%)`
          : `translateY(${e * 100}%)`;
      }
      // The project rides the gallery's right edge. Its box is already where
      // it will come to rest — against the open column — and this slides it
      // out to the right by however much of that column is still gallery, so
      // its left edge *is* the gallery's right edge on every frame of the
      // move. At rest closed that puts it exactly one region to the right:
      // off the side of the site, which is where it waits.
      //
      // A slide, not a reveal. It used to sit still behind the gallery and
      // be uncovered as the gallery narrowed, which from the front reads as
      // the project fading up through the teasers — two planes occupying one
      // rectangle, with no sense of where the thing came from. Translated
      // rather than re-laid-out so the sheet keeps one width throughout and
      // nothing inside it reflows for the length of the move.
      const pr = projRef.current;
      if (pr) {
        const right = mix(
          closed.left + closed.width,
          open.left + open.width,
          e,
        );
        pr.style.transform = `translateX(${right - open.left - open.width}px)`;
      }
      // Publish the live size so the WebGL scene scales its planes to match.
      anim.w = w;
      anim.h = h;
    };

    const settle = () => {
      anim.animating = false;
    };

    let raf = 0;
    // A timed curve, not a chase. A chase closes a share of the gap each
    // frame: it is at its fastest the instant it starts and then crawls, so
    // the teasers leapt to their new size and the last tenth of the move was
    // the part anyone had time to look at — the opposite shape to what this
    // is, which is a room rearranging itself. OPEN_EASE is still at both ends
    // and spends its speed in the middle, and the whole move is a duration
    // that can simply be lengthened.
    const from = anim.t;
    const span = Math.abs(target - from);
    const dur = Math.max(1, OPEN_MS * span);
    const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      anim.t = from + (target - from) * OPEN_EASE(k);
      if (k >= 1) anim.t = target;
      apply(anim.t);
      if (anim.t !== target) {
        raf = requestAnimationFrame(tick);
      } else {
        settle();
      }
    };
    apply(anim.t); // sync immediately (first mount + resize-while-open)
    if (anim.t !== target) {
      anim.animating = true;
      raf = requestAnimationFrame(tick);
    } else {
      settle();
    }
    return () => cancelAnimationFrame(raf);
    // `ready` is included so this re-runs once the gallery div is actually
    // rendered (the component returns null until data + viewport are ready),
    // otherwise the canvas would never get its imperative size.
  }, [opened, viewport, navH, anim, ready]);

  if (!viewport || !allItems) return null;

  const { width, height, isLandscape } = viewport;

  // The psychedelic post-process: while a nav link is under the cursor over
  // the work (non-touch only), or with a panel open. On the landing the same
  // hover warps the reel inside the mark instead — see AgentIntro — so the
  // two surfaces answer the hand in their own way.
  const halftone = (!isTouch && navHover && atWork) || infoModal !== null;

  // Menu docks in its corner; the open-project animation slides it off via
  // transform (see the layout effect). Measured in the work's own region —
  // the window less the docked navbar — not in the window.
  const regionH = Math.max(1, height - navH);
  const rail = railWidth(width, isLandscape);
  // Where the project begins: the right-hand edge of the teaser column, and
  // so also the left edge of the row of buttons that belong to it.
  const teaserCol = teaserColumn(width, isLandscape);
  const menuRect = isLandscape
    ? { left: 0, top: 0, width: rail, height: regionH }
    : { left: 0, top: regionH * 0.6, width, height: regionH * 0.4 };

  return (
    <main
      className="relative w-full overflow-hidden bg-white text-black"
      style={{ height }}
    >
      {/* The work, one landing below the landing. It is laid out and
          textured from the first frame — nothing about it waits on the
          visitor arriving, which is exactly what lets the move down on to it
          be a move rather than a load. Its height is the window less the
          docked navbar, so when the travel ends it sits flush under the bar
          with nothing left over. */}
      <div
        ref={workRef}
        data-work
        className="fixed left-0 z-10 w-full"
        style={{ top: height, height: regionH, willChange: "transform" }}
      >
        <div className="absolute inset-0 overflow-hidden">
          {/* The project. It is laid out where it will come to rest — against
              the right edge of the open teaser column — and parked one whole
              region to the right of that, off the side of the site, until a
              teaser is clicked. Then it slides in, its left edge tracking the
              gallery's right edge as the gallery narrows to the column, so
              the two move as one thing: the strip gives up the width and the
              project takes it.

              It used to sit still behind the gallery and be uncovered as the
              gallery narrowed. The geometry was the same, but from the front
              that reads as the project fading up *through* the teasers rather
              than arriving from anywhere. The slide is written imperatively in
              the open/close loop beside the gallery's own box — see `apply` —
              which is also why the box has `right: 0` rather than a width: a
              transform doesn't disturb the layout, so the sheet keeps one
              width for the whole move and nothing inside it reflows.

              `overflow-hidden` on the region above is what keeps the parked
              sheet off the page. First in source order and with no z-index of
              its own, so the gallery and the list still cover it exactly on
              the frames where they overlap. */}
          <div
            ref={projRef}
            className="absolute"
            style={{
              left: teaserCol,
              top: 0,
              right: 0,
              bottom: 0,
              willChange: "transform",
            }}
          >
            <ProjectModal
              project={activeProject}
              opened={opened}
              height={regionH}
            />
          </div>

          <div ref={menuRef} className="absolute z-20" style={menuRect}>
            <Menu
              items={items}
              isLandscape={isLandscape}
              viewport={viewport}
              height={menuRect.height}
              engine={engine}
              onSelectItem={selectItem}
              onStepItem={stepItem}
              filtersOpen={filtersOpen}
              filterTags={filterTags}
              selectedTags={selectedTags}
              onCloseFilters={closeFilters}
              onToggleTag={toggleTag}
              onResetTags={resetTags}
            />
          </div>

          {/* The teasers' own field. The backing is the page's own near-white,
              so a frame where a texture has not yet uploaded is that rather
              than transparent. */}
          <div
            ref={galleryRef}
            className="absolute z-10 touch-none overflow-hidden bg-[#F8F8F8]"
          >
            <div className="h-full w-full">
              <Gallery
                items={everything}
                order={order}
                isLandscape={isLandscape}
                engine={engine}
                opened={opened}
                // Which teaser the column's mark points at: the project that
                // is open, not the one the column is centred on. The two
                // part company as soon as anyone scrolls the column.
                openIndex={
                  activeProject
                    ? everything.findIndex((p) => p.slug === activeProject.slug)
                    : -1
                }
                anim={anim}
                // Dormant while the work is still off the bottom of the window
                // and in the grid — a page of cells has no one active teaser,
                // and nothing should stream while nothing is looking at it.
                visible={workNear && !filtersOpen}
                gridOpen={filtersOpen}
                gridScroll={gridScroll}
                hitRef={hitRef}
                labelRef={labelRef}
                onIndexChange={(slot) => {
                  activeIdRef.current = itemsRef.current[slot]?.id ?? null;
                  repaintTip.current?.();
                }}
                onReady={setGalleryCanvas}
              />
            </div>

            {/* Real WebGL post-process: samples the rendered gallery and warps it
              (swirl + domain-warp displacement + chromatic aberration +
              psychedelic recolor). Ramps in on Resumé/Contact hover or while
              their modal is open; only runs its shader loop while active. */}
            <PsychedelicFX active={halftone} source={galleryCanvas} />

            {/* The project names: under the grid's cells, and under the
              teasers in an open project's column. DOM over the canvas,
              positioned from the scene. Last inside the gallery box, so it
              paints over both the teasers and the post-process. */}
            {gridMounted && <GridLabels items={everything} layout={labelRef} />}
          </div>
        </div>
      </div>

      {/* Custom cursor, with the gallery's "View … Project" pill riding beside
          it (non-touch only). */}
      {!isTouch && <Cursor tooltipRef={tooltipRef} />}

      {/* The way out and the way on, in a row at the top left of the
          project's own region — against the teaser column's edge, with the
          scroll hint opposite it at the top right, so the project is framed
          by its two controls rather than by one column down an edge.

          A row, where it was a column: a column down the left of a region
          that starts 200px in would have run down the middle of the page.
          Each expands circle-to-pill on hover to reveal its label after the
          icon, opening exactly as wide as the label — the label sits in a
          grid column that animates from 0fr to 1fr, which (unlike a width
          transition) tracks the text's real width, so the condensed face
          doesn't leave a tail of empty pill. The ones to its right are
          moved along by that, which is what a row does. Only the shape
          animates — these don't invert colour on hover. */}
      <div
        className="fixed z-50 flex items-center gap-2 transition-opacity duration-500"
        style={{
          left: teaserCol + 20,
          top: navH + 12,
          opacity: opened ? 1 : 0,
          pointerEvents: opened ? "auto" : "none",
        }}
      >
        {(
          [
            {
              key: "back",
              label: "All Projects",
              onClick: closeProject,
              icon: (
                <>
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </>
              ),
            },
            // Previous points up, Next points down — the list rides up as the
            // index grows, which is the direction a wheel would push it.
            ...(items.length > 1
              ? ([
                  {
                    key: "prev",
                    label: "Previous Project",
                    onClick: () => navigateProject(-1),
                    icon: <polyline points="18 15 12 9 6 15" />,
                  },
                  {
                    key: "next",
                    label: "Next Project",
                    onClick: () => navigateProject(1),
                    icon: <polyline points="6 9 12 15 18 9" />,
                  },
                ] as const)
              : []),
          ] as const
        ).map(({ key, label, onClick, icon }) => (
          <button
            key={key}
            type="button"
            onClick={onClick}
            aria-label={label}
            className="group flex h-11 items-center overflow-hidden whitespace-nowrap rounded-full bg-white px-[13px] text-black shadow-lg ring-2 ring-inset ring-black"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#000000"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
            >
              {icon}
            </svg>
            <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-700 ease-[cubic-bezier(0.65,0,0.2,1)] group-hover:grid-cols-[1fr] group-focus-visible:grid-cols-[1fr]">
              <span className="overflow-hidden">
                <span className="block pl-2 text-[15px] font-medium opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100">
                  {label}
                </span>
              </span>
            </span>
          </button>
        ))}
      </div>

      {/* The landing, at the top of the page. Always mounted: it is a place
          on the page rather than an overlay over one, and the way back to it
          is a scroll rather than a remount — which is what lets the work keep
          its textures, its video decode and its scroll position through a
          return. */}
      <div
        ref={landingRef}
        className="fixed inset-x-0 top-0 z-20"
        style={{ willChange: "transform" }}
      >
        <AgentIntro
          width={width}
          height={height}
          navH={navH}
          edge={edge}
          // The landing's own reel runs until the page has settled on the
          // work and starts again on the way back. Two streams overlap for
          // the length of the journey, which is the price of neither of them
          // starting in the frame it is first wanted.
          reelOn={!atWork}
          warp={!isTouch && navHover && !atWork}
          entered={entered}
          onEnter={enter}
          onDown={goToWork}
        />
      </div>

      {/* The one navbar: it rests in the landing's bottom band, rides up with
          it, and docks at the top of the window over the work. The page loop
          above owns where it is; this owns what is in it. */}
      <SiteNav
        entered={entered}
        outerRef={navOuterRef}
        stuck={stuck}
        gutter="px-12 sm:px-20 md:px-24"
        width={width}
        height={height}
        isPhone={width < 640}
        onHeight={setNavH}
        totalCount={everything.length}
        shownCount={items.length}
        filtered={selectedTags.length > 0}
        // Inert inside an open project: the filters take the project list's
        // place, and there is no list on screen to take. Whatever is already
        // applied still applies — the teaser column honours it.
        filtersEnabled={atWork && !opened}
        projectOpen={opened}
        onOpenFilters={openFilters}
        onResetTags={resetTags}
        // The pill on the landing is the site's one way down on to the work.
        onEnterWork={goToWork}
        onOpenReel={openReel}
        onOpenInfo={openInfo}
        onHome={returnToLanding}
        onLinkHover={setNavHover}
      />

      {/* Resumé / Contact popup — above everything, including the splash. */}
      {infoModal && (
        <InfoModal kind={infoModal} onClose={closeInfo} height={height} />
      )}

      {/* The sizzle reel, flat and full-screen — the landing gate's shape and
          sky play the same stream through WebGL. */}
      {reelOpen && <ReelOverlay onClose={closeReel} height={height} />}
    </main>
  );
}
