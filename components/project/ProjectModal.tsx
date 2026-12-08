"use client";

import { useEffect, useRef, useState } from "react";
import { useProject, type ProjectContent } from "@/lib/portfolios";
import { urlFor } from "@/lib/sanity";
import { tagLabel } from "@/lib/tags";
import { useReveal } from "@/lib/useReveal";
import { useSmoothScroll } from "@/lib/useSmoothScroll";
import ProjectPortableText from "./ProjectPortableText";
import ProjectColumns from "./ProjectColumns";
import ProjectGallery from "./ProjectGallery";
import ScrollHint from "./ScrollHint";

export interface ActiveProject {
  slug: string;
  title: string;
}

interface ProjectModalProps {
  project: ActiveProject | null;
  opened: boolean;
  /** The region's height — the window less the navbar. */
  height: number;
}

// The nav — back, then prev/next — is a row at the top left of this region,
// and the hint is at the bottom right. The copy clears the row by starting
// below it rather than by being inset past them, which is what the old gutter
// did when the nav was a tall column down one edge.
const GUTTER = "px-6 md:px-12 lg:px-20 xl:px-28";
const HEADER_TOP = "pt-24 lg:pt-[10.5px]";
// On a desktop the title sits on the nav row's own line rather than under
// it: centred on the buttons (20px down, 44px tall, so a centre at 42px),
// less half the title's line box (0.98 leading on 48px, 47px). Level with
// them, it has to clear them sideways instead — the row reaches 168px into
// the sheet and the scroll hint 64px in from the other side — so the header
// takes a gutter of 192px a side from lg up, the same both sides so the title
// stays centred on the sheet. A long title wraps below its first line, which
// is the one that lines up.
const HEADER_GUTTER = "px-6 md:px-12 lg:px-48";

/**
 * The project, filling everything to the right of the teaser column.
 *
 * It does not arrive and it does not leave. It is simply *there*, behind the
 * gallery and the list, and opening a project is the gallery narrowing to a
 * column and the list sliding away — which uncovers it. That is why there is
 * no fade here and nothing waits on a transition: the content is laid out
 * and loading from the click, so what slides back is already the project.
 *
 * It used to be a sheet that faded up over a full-screen teaser, through a
 * frosted scrim, once the teaser had finished growing. The scrim existed to
 * make type readable over a picture; there is no picture under it now.
 */
export default function ProjectModal({
  project,
  opened,
  height,
}: ProjectModalProps) {
  const content = useProject(project?.slug ?? null);
  // The slider's expanded view covers this region, so it has to outrank the
  // teaser column and the list beside it. Reset on close so a project opened
  // later starts normally.
  const [galleryExpanded, setGalleryExpanded] = useState(false);
  const galleryExpandedRef = useRef(false);
  galleryExpandedRef.current = galleryExpanded;
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Eased wheel scrolling for the sheet, standing down while the slider's
  // full-screen view has the wheel. Keyed on `project` because the scroll
  // container only exists once there is one (see the early return below).
  const smooth = useSmoothScroll(scrollRef, !!project, galleryExpandedRef);

  // Back to the top for each project, and shut the slider behind a close.
  useEffect(() => {
    if (opened && project) {
      smooth.current.jumpTo(0);
      return;
    }
    setGalleryExpanded(false);
  }, [opened, project, smooth]);

  // Each block animates in as it scrolls into view; closing rearms them for
  // the next project.
  useReveal(scrollRef, opened);

  // Take keyboard focus as the project is uncovered, so Page Down / Space /
  // arrows scroll it straight away rather than only after a click inside it.
  useEffect(() => {
    if (opened) scrollRef.current?.focus({ preventScroll: true });
  }, [opened, project]);

  if (!project) return null;

  return (
    <div
      className="absolute inset-0 bg-white"
      style={{
        // Covered by the gallery and the list while nothing is open, so it
        // must not answer a pointer that is aimed at them.
        pointerEvents: opened ? "auto" : "none",
        zIndex: galleryExpanded ? 30 : undefined,
      }}
    >
      <div
        ref={scrollRef}
        tabIndex={-1}
        className="absolute inset-0 overflow-y-auto overscroll-contain outline-none"
        style={
          {
            // Cap for images in the body and columns (ProjectPortableText).
            "--body-img-max": `${Math.round(height * 0.9)}px`,
          } as React.CSSProperties
        }
      >
        {/* Base copy steps up at >=768px and again at >=1280px — the condensed
          face sets small for its size — while headings keep their own
          explicit sizes. The floor is the measured region height, not
          min-h-screen: that resolves to 100vh, which is the large viewport
          and so overshoots whenever mobile chrome is showing. */}
        <div
          ref={contentRef}
          className="relative pb-32 text-lg text-black md:text-xl xl:text-[22px]"
          style={{ minHeight: height }}
        >
          <header
            className={`mx-auto max-w-8xl text-center ${HEADER_TOP} ${HEADER_GUTTER}`}
          >
            <h1 data-reveal className="title-type text-3xl text-black md:text-5xl">
              {project.title}
            </h1>
          </header>

          {!content ? (
            <div className={`py-10 ${GUTTER}`}>
              <p className="mx-auto max-w-[75ch] text-center text-black/40">Loading…</p>
            </div>
          ) : (
            <div className="pt-6">
              <ProjectHead content={content} />

              {/* No width cap: the slider runs as wide as the gutter allows. */}
              {content.gallery?.length ? (
                <div data-reveal className={`mx-auto mb-14 ${GUTTER}`}>
                  <ProjectGallery
                    images={content.gallery}
                    height={height}
                    active={opened}
                    onExpandedChange={setGalleryExpanded}
                  />
                </div>
              ) : null}

              {/* Running text keeps a reading measure rather than the sheet's
                full width. Stated in ch so the line length follows the font
                size instead of the display; the media above and the columns
                below still take the width they're given. */}
              {content.body && (
                // Two elements, two jobs: the outer keeps the gutter that clears
                // the fixed nav columns, the inner carries the measure. Putting
                // both on one element subtracts the gutter *from* the measure,
                // which left the copy at barely half its intended line length.
                <div className={`mx-auto mt-4 ${GUTTER}`}>
                  <div className="mx-auto max-w-[75ch]">
                    <ProjectPortableText value={content.body} />
                  </div>
                </div>
              )}

              <div className={`mx-auto max-w-8xl ${GUTTER}`}>
                <ProjectColumns groups={content.columnsContent} active={opened} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Top right of the region, opposite the nav row. Stands down once the
          reader has scrolled, and on anything narrower than md — there is no
          gutter to put it in there. Outside the scroller, so it stays put
          while the project moves under it. */}
      <ScrollHint
        scrollRef={scrollRef}
        contentRef={contentRef}
        height={height}
        active={opened && !galleryExpanded}
      />
    </div>
  );
}

// From md up the row is divided by however many facts there are, so three
// share the width rather than leaving a fourth column empty. Spelled out
// whole so Tailwind can find the classes.
const FACT_COLS: Record<number, string> = {
  1: "md:grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
};

/**
 * The head of the open project, under its title: the teaser's own thumbnail,
 * rounded, and under it a row of labelled facts. Roles is Creative Direction
 * followed by the project's tags, as words, comma separated, not pills.
 *
 * The order depends on whether there are awards. With them it is Client,
 * Industry, Roles, Awards, and Awards closes the row. Without them it is
 * Client, Roles, Industry, so Industry closes it instead. Either way the
 * long Roles list sits between short facts rather than at the edge.
 *
 * A fact with nothing in it is left out rather than shown empty, and from md
 * up the last one is set flush right so the row ends on the sheet's right
 * edge.
 */
function ProjectHead({ content }: { content: ProjectContent }) {
  const client = { label: "Client", value: content.client?.trim() ?? "" };
  const industry = { label: "Industry", value: content.industry?.trim() ?? "" };
  const roles = {
    label: "Roles",
    value: ["Creative Direction", ...(content.tags ?? []).map(tagLabel)].join(", "),
  };
  const awards = { label: "Awards", value: content.awards?.trim() ?? "" };
  const facts = (
    awards.value ? [client, industry, roles, awards] : [client, roles, industry]
  ).filter((f) => f.value);

  if (!content.thumbnail?.asset && !facts.length) return null;

  return (
    <div className={`mx-auto mb-14 max-w-8xl ${GUTTER}`}>
      {content.thumbnail?.asset && (
        <div data-reveal>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={urlFor(content.thumbnail).width(2000).fit("max").auto("format").url()}
            alt={content.thumbnail.alt || ""}
            className="block h-auto w-full rounded-2xl"
          />
        </div>
      )}
      {facts.length > 0 && (
        <dl
          data-reveal
          className={`mt-8 grid grid-cols-2 gap-x-8 gap-y-6 text-left ${FACT_COLS[facts.length]}`}
        >
          {facts.map((f, i) => (
            <div
              key={f.label}
              className={i > 0 && i === facts.length - 1 ? "md:text-right" : undefined}
            >
              <dt className="mb-1.5 text-[11px] uppercase tracking-[0.12em] text-black/55 md:text-xs">
                {f.label}
              </dt>
              <dd className="text-sm leading-snug text-black md:text-base">
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
