"use client";

import type { ColumnsGroup } from "@/lib/portfolios";
import ProjectPortableText from "./ProjectPortableText";

/**
 * A group's own copy, above its columns and across them, at the sheet's
 * reading measure. A plain text field, so the author's line breaks are kept.
 */
function Intro({ text }: { text?: string }) {
  if (!text?.trim()) return null;
  return (
    <p data-reveal className="mx-auto mb-6 max-w-[75ch] whitespace-pre-line leading-relaxed">
      {text}
    </p>
  );
}

/**
 * The project's column groups, from Sanity's `columnsContent`.
 *
 * Three shapes, and one of them is not a column at all: **1 Column** is a
 * second body field, and is rendered as one. Same reading measure as the
 * sheet's own body, same full-size type and image spacing (`compact` is for
 * copy in a narrow column, which this isn't) — the point of the option is
 * that an author can put running text *after* a column group without the
 * group's own measure or centring, and the only way for that to read as body
 * copy is for it to be body copy.
 *
 * It sits inside the columns wrapper's wider box (`max-w-8xl` in
 * `ProjectModal`), so the measure is restated here rather than inherited.
 */
export default function ProjectColumns({ groups }: { groups?: ColumnsGroup[] }) {
  if (!groups?.length) return null;

  return (
    <div className="my-12 space-y-16">
      {groups.map((group, i) => {
        if (group.columns === "1") {
          return (
            <div key={i} className="mx-auto max-w-[75ch]">
              <Intro text={group.intro} />
              <ProjectPortableText value={group.column1} />
            </div>
          );
        }
        const cols = [group.column1, group.column2];
        if (group.columns === "3") cols.push(group.column3);
        const three = group.columns === "3";
        return (
          <div key={i}>
            <Intro text={group.intro} />
            <div
              className={
                three
                  ? "grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-10"
                  : "grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-10"
              }
            >
              {cols.map((col, j) => (
                <div
                  key={j}
                  className={three ? "" : "flex flex-col items-center justify-center p-6"}
                >
                  <ProjectPortableText value={col} compact />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
