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
import { isPageViewWorthy, pageView } from "@/lib/analytics";
import { ScrollEngine } from "@/lib/ScrollEngine";
import { GridScroll } from "@/lib/GridScroll";
import { matchesTags, tagsPresent } from "@/lib/tags";
import { useViewport } from "@/lib/useViewport";
import Menu from "./Menu";
import { railWidth } from "@/lib/rail";
import Gallery, { type GridLabelLayout } from "./Gallery";
import GridLabels from "./GridLabels";
import ProjectModal, { type ActiveProject } from "./project/ProjectModal";
import ProjectStrip from "./project/ProjectStrip";
import InfoModal, { type InfoKind } from "./InfoModal";
import ReelOverlay from "./ReelOverlay";
import PsychedelicFX from "./PsychedelicFX";
import AgentIntro from "./AgentIntro";
import LogoMark from "./LogoMark";
import Cursor from "./Cursor";

const DRAG_MULTIPLIER = 1.6;
const FLING_MULTIPLIER = 14;
// Slide-reveal timing (ms) for the intro.
const SLIDE_HOLD = 1100;
const SLIDE_DUR = 620;
// Landing fade-out (must match the transition duration in AgentIntro). The
// gallery intro only starts once this has finished.
const SPLASH_FADE = 400;
// How long after the teaser reaches full screen the bottom teaser strip comes
// up: past the project sheet's own fade-in (ProjectModal waits 340ms, then
// fades over 320ms) plus a beat, so opening a project reads as the project
// first and the way onward second.
const STRIP_DELAY_MS = 1200;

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
  // True only once the teaser has finished growing to full screen; gates the
  // project sheet's reveal.
  const [expandDone, setExpandDone] = useState(deepProject);
  // The bottom teaser strip, held back until STRIP_DELAY_MS after expandDone.
  const [stripUp, setStripUp] = useState(false);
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
  const [intro, setIntro] = useState(deepProject);
  // Slide-reveal intro: the menu/gallery panel starts pushed off by the canvas
  // size (menu parked at the window edge), a hero logo sits centered in the
  // exposed empty area, then the panel slides home.
  const [slideIn, setSlideIn] = useState(deepProject);
  const [introLogo, setIntroLogo] = useState(!deepProject);
  // Splash gate: a full-page black overlay holds the landing until the
  // visitor asks for the work. `started` flips once they have and the splash
  // has faded, which is what releases the gallery intro below.
  const [started, setStarted] = useState(initialInPortfolio);
  const [splashHiding, setSplashHiding] = useState(false);
  // Resumé / Contact popup + the halftone trigger (hovering those buttons or
  // having their modal open).
  const [infoModal, setInfoModal] = useState<InfoKind | null>(
    initialPanel === "resume" || initialPanel === "contact"
      ? initialPanel
      : null,
  );
  const [reelOpen, setReelOpen] = useState(initialPanel === "reel");
  const [infoHover, setInfoHover] = useState(false);
  // The filter view: the rail trades the brand block for the tag row and the
  // strip of teasers becomes a grid. Deliberately not in the address — it is
  // a way of looking at a portfolio, not a place, and a link to it would be
  // a link to a page of someone else's choices.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  // Press-and-hold on the menu logo: the effect, on any device.
  const [logoHeld, setLogoHeld] = useState(false);
  // The gallery's WebGL canvas, sampled by the post-process distortion.
  const [galleryCanvas, setGalleryCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const introFired = useRef(deepProject);
  const openedRef = useRef(deepProject);
  // True while a Resumé/Contact modal is open, so the global wheel/drag scroll
  // stands down and the modal can scroll natively.
  const infoOpenRef = useRef(initialPanel !== null);
  const splashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  // A step of a back/forward move that has to wait for the one before it to
  // finish animating (see applyRoute).
  const routeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  // True until the splash is dismissed, so window-level scroll/drag and the
  // hover tooltip stand down while the gate is up.
  const splashOpenRef = useRef(!initialInPortfolio);
  // Touch devices fire mouseenter (but not mouseleave) on tap, which would
  // latch the hover effect on. So on touch, ignore hover entirely — the
  // psychedelic effect only shows while a modal is open.
  const isTouch = useMemo(
    () =>
      typeof window !== "undefined" &&
      ((navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window),
    [],
  );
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
    portfolio: initialInPortfolio,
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

  useEffect(
    () => () => {
      clearTimeout(splashTimer.current);
      clearTimeout(routeTimer.current);
    },
    [],
  );

  // The gate answered: fade the overlay out, and only then release the intro
  // (which holds on the hero logo before sliding the gallery home).
  const chooseStart = useCallback(() => {
    if (splashHiding) return;
    go({ portfolio: true, slug: null });
    engine.reset();
    splashOpenRef.current = false;
    setSplashHiding(true);
    clearTimeout(splashTimer.current);
    splashTimer.current = setTimeout(() => setStarted(true), SPLASH_FADE);
  }, [engine, go, splashHiding]);

  // The menu logo, tapped: back to the landing. The landing fades in over the
  // gallery; once it covers everything, the gallery's own intro is rearmed
  // out of sight, so choosing a portfolio again plays it as on first arrival.
  const returnToLanding = useCallback(() => {
    if (openedRef.current || splashOpenRef.current) return;
    go({ portfolio: false, slug: null, panel: null });
    gridOpenRef.current = false;
    setFiltersOpen(false);
    setSelectedTags([]);
    splashOpenRef.current = true;
    setInfoHover(false);
    setLogoHeld(false);
    // Mount hidden, then fade in on the next frame (AgentIntro's opacity
    // transition needs a frame at 0 to run from).
    setSplashHiding(true);
    setStarted(false);
    clearTimeout(splashTimer.current);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setSplashHiding(false)),
    );
    splashTimer.current = setTimeout(() => {
      introFired.current = false;
      setIntro(false);
      setSlideIn(false);
      setIntroLogo(true);
    }, SPLASH_FADE + 50);
  }, [go]);

  // --- the filter view ----------------------------------------------------
  const closeFilters = useCallback(() => {
    gridOpenRef.current = false;
    setFiltersOpen(false);
  }, []);
  const openFilters = useCallback(() => {
    if (openedRef.current || splashOpenRef.current) return;
    // Whatever the pointer was over when the rail slid away, it is not over
    // it now — and a latched hover would leave the warp running over the
    // grid for as long as the cursor sat still.
    setInfoHover(false);
    setLogoHeld(false);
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

  // The title layer only exists while there is a grid, so its frame loop
  // isn't running the rest of the time — but it has to outlive the close by
  // the length of the morph, or the names would vanish before the teasers
  // they belong to have left their cells.
  const [gridMounted, setGridMounted] = useState(false);
  useEffect(() => {
    if (filtersOpen) {
      setGridMounted(true);
      return;
    }
    const t = setTimeout(() => setGridMounted(false), 1400);
    return () => clearTimeout(t);
  }, [filtersOpen]);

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

      if (!route.portfolio) {
        if (openedRef.current) closeProject();
        returnToLanding();
        return;
      }

      const slug = route.slug;

      if (splashOpenRef.current) {
        chooseStart();
        if (slug) {
          routeTimer.current = setTimeout(
            () => openSlug(slug),
            SPLASH_FADE + SLIDE_HOLD + SLIDE_DUR,
          );
        }
        return;
      }

      if (slug) openSlug(slug);
      else if (openedRef.current) closeProject();
    },
    [applyPanel, chooseStart, closeProject, openSlug, returnToLanding],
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

    const onWheel = (e: WheelEvent) => {
      if (openedRef.current || infoOpenRef.current || splashOpenRef.current)
        return;
      // The window swallows wheels to drive the gallery, so the one place on
      // the page with a scrollbar of its own — the tag list, when there are
      // more tags than the rail is tall — has to be let through.
      if ((e.target as Element | null)?.closest?.("[data-filter-scroll]"))
        return;
      e.preventDefault();
      const delta =
        e.deltaMode === 1
          ? e.deltaY * 16
          : e.deltaMode === 2
            ? e.deltaY * window.innerHeight
            : e.deltaY;
      if (gridOpenRef.current) gridScroll.input(delta);
      else engine.input(delta);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (openedRef.current || infoOpenRef.current || splashOpenRef.current)
        return;
      // A drag inside the tag list is that list's own scroll, not the
      // gallery's — otherwise flicking through the tags takes the grid with
      // it, which on touch is the only way to reach the ones further down.
      if ((e.target as Element | null)?.closest?.("[data-filter-scroll]"))
        return;
      active = true;
      dragging = false;
      axis = "y";
      downOnGallery =
        !!galleryRef.current && galleryRef.current.contains(e.target as Node);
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
      } else if (allowOpen && downOnGallery && !openedRef.current) {
        if (gridOpenRef.current) {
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
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      document.body.style.cursor = "";
      document.body.classList.remove("cursor-drag");
    };
  }, [engine, gridScroll, openProject, openFromGrid, isTouch]);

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
      splashOpenRef.current ||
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

  // Fire the intro once — after the splash has been dismissed and both
  // viewport and portfolios are ready. Content fades in immediately (parked
  // at the edge beside the hero logo); after a hold the panel slides home,
  // then the hero logo is removed.
  useEffect(() => {
    if (!ready || !started || introFired.current) return;
    introFired.current = true;
    const t0 = setTimeout(() => setIntro(true), 60);
    const t1 = setTimeout(() => setSlideIn(true), SLIDE_HOLD);
    const t2 = setTimeout(() => setIntroLogo(false), SLIDE_HOLD + SLIDE_DUR);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // `started` must be here: it flips long after `ready` does, and without it
    // this effect never re-runs, so the reveal never fires.
  }, [ready, started]);

  // Animate open/close every frame: resize the canvas DOM and slide the menu
  // imperatively, easing the shared `anim.t`. Resizing the canvas per frame
  // forces R3F to re-measure each frame, so the plane dimensions (and camera
  // frustum) animate smoothly instead of jumping when the observer catches up.
  useLayoutEffect(() => {
    if (!viewport) return;
    const { width, height, isLandscape } = viewport;
    // The rail is a quarter of the window plus whatever inset a wide display
    // earns, so the canvas is simply what's left — not a fixed three quarters.
    const rail = railWidth(width, isLandscape);
    const closed = isLandscape
      ? { left: rail, top: 0, width: width - rail, height }
      : { left: 0, top: 0, width, height: height * 0.6 };
    const open = { left: 0, top: 0, width, height };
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
      // Publish the live size so the WebGL scene scales its planes to match.
      anim.w = w;
      anim.h = h;
    };

    // The sheet waits on this rather than on a timer, so the content never
    // appears over a teaser still growing behind it — the ease is frame-based,
    // so its real duration moves with the refresh rate and with any change to
    // the easing constant.
    const settle = () => {
      anim.animating = false;
      setExpandDone(target === 1);
    };

    let raf = 0;
    const tick = () => {
      anim.t += (target - anim.t) * 0.17;
      if (Math.abs(target - anim.t) < 0.001) anim.t = target;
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
      setExpandDone(false);
      raf = requestAnimationFrame(tick);
    } else {
      settle();
    }
    return () => cancelAnimationFrame(raf);
    // `ready` is included so this re-runs once the gallery div is actually
    // rendered (the component returns null until data + viewport are ready),
    // otherwise the canvas would never get its imperative size.
  }, [opened, viewport, anim, ready]);

  // Only the first arrival waits: prev/next and the strip's own thumbs change
  // the project without touching `opened` or `expandDone`, so the strip stays
  // up while browsing. Closing drops it straight away.
  useEffect(() => {
    if (!opened || !expandDone) {
      setStripUp(false);
      return;
    }
    const t = setTimeout(() => setStripUp(true), STRIP_DELAY_MS);
    return () => clearTimeout(t);
  }, [opened, expandDone]);

  if (!viewport || !allItems) return null;

  const { width, height, isLandscape } = viewport;

  // Post-process shows while hovering the pills (non-touch only) or with a
  // modal open.
  const halftone = (!isTouch && infoHover) || infoModal !== null || logoHeld;

  // Menu docks in its corner; the layout effect slides it off via transform.
  const rail = railWidth(width, isLandscape);
  const canvasW = width - rail;
  const menuRect = isLandscape
    ? { left: 0, top: 0, width: rail, height }
    : { left: 0, top: height * 0.6, width, height: height * 0.4 };

  // Intro: push the whole panel off by the canvas size so the menu parks at the
  // window edge; the hero logo centers in the exposed (canvas-sized) gap.
  const slideTransform = slideIn
    ? "none"
    : isLandscape
      ? `translateX(${canvasW}px)`
      : `translateY(${-(height * 0.6)}px)`;
  const heroRect: React.CSSProperties = isLandscape
    ? { left: 0, top: 0, width: canvasW, height }
    : { left: 0, top: height * 0.4, width, height: height * 0.6 };

  return (
    <main
      className="relative w-full overflow-hidden bg-[#070707] text-white"
      style={{ height }}
    >
      {/* What is behind the panel while it is still parked at the edge: an
          off-white field with the monogram in the middle of it. It used to be
          a 650px SVG tile (`public/logo-bg.svg`) of the mark knocked out of a
          full-bleed field of diagonal stripes, scaled to cover — so the
          stripes, not the logo, were most of what showed. The mark is the
          component the rail uses, at the size the gap allows, so there is one
          AW on the site rather than one in markup and one in an asset nobody
          could find — but `still`, because this field is itself being
          uncovered by a slide and a second motion inside it reads as a
          glitch. */}
      {introLogo && (
        <div
          aria-hidden
          className="pointer-events-none absolute flex items-center justify-center bg-[#eeeeee]"
          style={heroRect}
        >
          <LogoMark
            still
            className="h-auto text-black"
            style={{ width: "min(42%, 460px)" }}
          />
        </div>
      )}

      <div
        className="absolute inset-0"
        style={{
          transform: slideTransform,
          transition: `transform ${SLIDE_DUR}ms cubic-bezier(0.7, 0, 0.2, 1)`,
        }}
      >
        <div ref={menuRef} className="absolute" style={menuRect}>
          <Menu
            items={items}
            totalCount={everything.length}
            isLandscape={isLandscape}
            viewport={viewport}
            engine={engine}
            intro={intro}
            onSelectItem={selectItem}
            onStepItem={stepItem}
            onOpenInfo={openInfo}
            onOpenReel={openReel}
            onInfoHover={setInfoHover}
            onHome={returnToLanding}
            onLogoHold={setLogoHeld}
            filtersOpen={filtersOpen}
            filterTags={filterTags}
            selectedTags={selectedTags}
            onOpenFilters={openFilters}
            onCloseFilters={closeFilters}
            onToggleTag={toggleTag}
            onResetTags={resetTags}
          />
        </div>

        {/* Static gray backdrop stays put; only the canvas inside fades, so the
            crossfade passes through gray rather than flashing the dark page. */}
        <div
          ref={galleryRef}
          className="absolute touch-none overflow-hidden bg-[#070707]"
          style={{
            opacity: intro ? 1 : 0,
            transition: "opacity 0.45s ease 60ms",
          }}
        >
          <div className="h-full w-full">
            <Gallery
              items={everything}
              order={order}
              isLandscape={isLandscape}
              engine={engine}
              opened={opened}
              anim={anim}
              // Dormant behind the splash and in the grid — a page of cells
              // has no one active teaser, and nothing should stream while the
              // gallery is covered.
              visible={started && !filtersOpen}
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

          {/* The project names under the grid's cells — DOM over the canvas,
              positioned from the scene. Last inside the gallery box, so it
              paints over both the teasers and the post-process. */}
          {gridMounted && <GridLabels items={everything} layout={labelRef} />}
        </div>
      </div>

      {/* Custom cursor, with the gallery's "View … Project" pill riding beside
          it (non-touch only). */}
      {!isTouch && <Cursor tooltipRef={tooltipRef} />}

      {/* Scrollable project content overlay — below the close button (z-50). */}
      <ProjectModal
        project={activeProject}
        opened={opened}
        expandDone={expandDone}
        height={height}
      />

      {/* The way out and the way on, in one column at the top right.
          Back used to sit on the other side with the two portfolio pills
          under it; with the portfolios gone there was one button left on an
          otherwise empty edge, and the sheet's copy was inset to clear a
          column that no longer held anything. It leads this stack now, and
          takes the same shape as the pair below it — a circle that opens
          into a pill on hover to say what it does.

          Each expands circle-to-pill to reveal its label after the icon,
          opening exactly as wide as the label: the label sits in a grid
          column that animates from 0fr to 1fr, which (unlike a width
          transition) tracks the text's real width, so the condensed face
          doesn't leave a tail of empty pill. Only the shape animates — these
          don't invert colour on hover. */}
      <div
        className="fixed right-5 top-5 z-50 flex flex-col items-end gap-2 transition-opacity duration-300"
        style={{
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
            <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 ease-out group-hover:grid-cols-[1fr] group-focus-visible:grid-cols-[1fr]">
              <span className="overflow-hidden">
                <span className="block pl-2 text-[15px] font-medium opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                  {label}
                </span>
              </span>
            </span>
          </button>
        ))}
      </div>

      {/* Every project as a looping strip of teasers along the bottom, the
          open one centred (z-50, beside the nav). */}
      <ProjectStrip
        items={items}
        activeIndex={
          activeProject
            ? items.findIndex((it) => it.slug === activeProject.slug)
            : -1
        }
        visible={opened && stripUp && items.length > 1}
        isLandscape={isLandscape}
        width={width}
        height={height}
        isTouch={isTouch}
        onSelect={goToProject}
      />

      {/* Opening gate (z-80): ask for the work, then the intro reveal runs.
          It also repeats the Resumé/Contact links, so the popup sits above it
          at z-90. */}
      {!started && (
        <AgentIntro
          onChoose={chooseStart}
          onOpenInfo={openInfo}
          onOpenReel={openReel}
          hiding={splashHiding}
          width={width}
          height={height}
        />
      )}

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
