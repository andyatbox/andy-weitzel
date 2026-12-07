"use client";

import { useEffect, useRef } from "react";
import type { ColumnsGroup } from "@/lib/portfolios";
import { getVideoEmbedSrc } from "@/lib/videoEmbed";
import ProjectPortableText from "./ProjectPortableText";

/**
 * A group's own title: an h2, centred over its columns, with a 2px rule under
 * it. The rule is as wide as the words rather than the group.
 */
function Title({ text }: { text?: string }) {
  if (!text?.trim()) return null;
  return (
    <h2
      data-reveal
      className="title-type mx-auto mb-10 w-fit max-w-full border-b-2 border-black pb-3 text-center text-2xl md:text-4xl"
    >
      {text}
    </h2>
  );
}

/**
 * A column switched to Video: the provider's own player at 16:9, across the
 * column. Paused when the project closes — the sheet is only slid away, never
 * unmounted, so a player left running would go on being heard over the
 * portfolio (the same reason `ProjectGallery` takes `active`).
 */
function ColumnVideo({ input, active }: { input?: string; active: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const src = getVideoEmbedSrc(input);
  useEffect(() => {
    if (active) return;
    const win = ref.current?.contentWindow;
    if (!win || !src) return;
    win.postMessage(
      src.includes("vimeo")
        ? JSON.stringify({ method: "pause" })
        : JSON.stringify({ context: "player.js", version: "0.0.11", method: "pause" }),
      "*",
    );
  }, [active, src]);
  if (!src) return null;
  return (
    <div data-reveal className="relative aspect-video w-full">
      <iframe
        ref={ref}
        src={src}
        title="Video"
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
        className="absolute inset-0 h-full w-full border-0"
      />
    </div>
  );
}

/**
 * Whether a column keeps its inset: the 1 Column group's reading measure, a
 * 2-column cell's padding. Off lets an image run the column's full width
 * rather than being shrunk to a line of text. Only a body column can be
 * unpadded.
 *
 * Only a box that is actually ticked counts as padded. A column older than
 * the checkbox has no value, and the studio draws that as an empty box — so
 * reading it as on padded columns the author could see were off, with no way
 * to tell why. New columns are ticked on creation (`initialValue`), so the
 * default is still on; what is unset is simply what it looks like.
 */
const padded = (group: ColumnsGroup, n: 1 | 2 | 3) =>
  group[`column${n}Type`] === "video" || group[`column${n}Padded`] === true;

/**
 * One column: its body, or its video if the author switched it to one.
 * Columns written before the switch existed carry no type, and are body.
 */
function Column({
  group,
  n,
  compact = false,
  active,
}: {
  group: ColumnsGroup;
  n: 1 | 2 | 3;
  compact?: boolean;
  active: boolean;
}) {
  if (group[`column${n}Type`] === "video") {
    return <ColumnVideo input={group[`column${n}Video`]} active={active} />;
  }
  return <ProjectPortableText value={group[`column${n}`]} compact={compact} />;
}

/**
 * The project's column groups, from Sanity's `columnsContent`.
 *
 * Three shapes, and one of them is not a column at all: **1 Column** is a
 * second body field, with full-size type and image spacing (`compact` is for
 * copy in a narrow column, which this isn't), so an author can put running
 * text *after* a column group. **Padded** (the default) holds it to the
 * sheet's 75ch reading measure, centred; unpadded, it runs to the group's own
 * edges with no inset, the same edges an unpadded pair of columns runs to,
 * so an image in it is not squeezed.
 *
 * Every column, the 1 Column one included, is either Body or Video.
 */
export default function ProjectColumns({
  groups,
  active = true,
  first = false,
}: {
  groups?: ColumnsGroup[];
  /** False once the project is closing: any column video is paused. */
  active?: boolean;
  /** Nothing above these groups but the title: they start flush under it,
   *  with no air above the first group or the first picture in it. */
  first?: boolean;
}) {
  if (!groups?.length) return null;

  return (
    <div
      className={
        first
          ? "mb-12 space-y-16 [&>div:first-child_figure:first-of-type]:mt-0"
          : "my-12 space-y-16"
      }
    >
      {groups.map((group, i) => {
        if (group.columns === "1") {
          return (
            <div key={i} className={padded(group, 1) ? "mx-auto max-w-[75ch]" : ""}>
              <Title text={group.intro} />
              <Column group={group} n={1} active={active} />
            </div>
          );
        }
        const three = group.columns === "3";
        const ns: (1 | 2 | 3)[] = three ? [1, 2, 3] : [1, 2];
        return (
          <div key={i}>
            <Title text={group.intro} />
            <div
              className={
                three
                  ? "grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-10"
                  : "grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-10"
              }
            >
              {ns.map((n) => (
                <div
                  key={n}
                  className={
                    three
                      ? ""
                      : `flex flex-col items-center justify-center${padded(group, n) ? " p-6" : ""}`
                  }
                >
                  <Column group={group} n={n} compact active={active} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
