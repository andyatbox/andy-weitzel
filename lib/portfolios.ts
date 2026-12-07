"use client";

import { useEffect, useState } from "react";
import type { PortableTextBlock } from "@portabletext/react";
import { sanity, urlFor } from "./sanity";
import { inPortfolio } from "./portfolioMeta";

// What the portfolio is lives in lib/portfolioMeta, which the server can read
// too; it is re-exported here so client code has one import whether it wants
// the data or the fetching of it.
export { CATEGORIES, PORTFOLIO_LABEL, inPortfolio } from "./portfolioMeta";

export interface PortfolioItem {
  id: string;
  title: string;
  image: string;
  slug: string;
  /** Raw embed markup/URL of the project's single video, when it has one. */
  video?: string;
  /** The thumbnail then the gallery stills, cycled on the teaser when there's no video. */
  slides?: string[];
  /**
   * The same stills at cell size and only the first few, for the filter
   * grid. A separate run rather than a reuse: a dozen cells each holding a
   * project's full twenty stills at 1280 wide is a hundred megabytes of
   * texture for pictures a third of the canvas across.
   */
  gridSlides?: string[];
  /**
   * Only for a project with an empty gallery slider whose ticked column media
   * mixes videos and images: the teaser plays each segment in turn — a video
   * once through, a run of images once round — and then loops back to the
   * first. A single kind needs no sequence and is carried by `video` or
   * `slides` alone, which loop on their own.
   */
  sequence?: TeaserSegment[];
  /** Tag slugs from the CMS; the words for them live in lib/tags. */
  tags?: string[];
}

/** One stretch of a teaser's sequence: a video, or a run of stills. */
export type TeaserSegment = { video: string } | { slides: string[] };

type RawImage = Parameters<typeof urlFor>[0];

/**
 * A gallery entry the teaser can take stills from. Either a lone `image` or an
 * `imagesSlide` — one entry holding a whole upload of them.
 */
interface RawStill {
  _type?: string;
  images?: RawImage[];
}

interface RawProject {
  _id: string;
  title: string;
  slug: string;
  category: string;
  thumbnail: Parameters<typeof urlFor>[0];
  video?: string;
  slides?: RawStill[];
  /** Whether the gallery holds anything at all, a video included. */
  hasGallery?: boolean;
  columnMedia?: RawColumnMedia[];
  tags?: string[];
}

/** A column group's media, per column, with what each column is set to. */
interface RawColumnMedia {
  columns?: "1" | "2" | "3";
  column1Type?: string;
  column2Type?: string;
  column3Type?: string;
  column1Teaser?: boolean;
  column2Teaser?: boolean;
  column3Teaser?: boolean;
  column1Video?: string;
  column2Video?: string;
  column3Video?: string;
  c1?: RawImage[];
  c2?: RawImage[];
  c3?: RawImage[];
}

/** A ticked column's contribution, before it is turned into URLs. */
type RawMedia = { video: string } | { image: RawImage };

/**
 * What the author ticked "Include in teaser slideshow" on, in reading order:
 * group by group, column 1 before 2 before 3. A Video column gives its video,
 * a Body column every image in it. A column the group's count hides gives
 * nothing, since it can still hold what was typed before the count was
 * lowered.
 */
function teaserMedia(groups: RawColumnMedia[] | undefined): RawMedia[] {
  return (groups ?? []).flatMap((g) => {
    const n = g.columns === "1" ? 1 : g.columns === "3" ? 3 : 2;
    const cols = [
      { on: g.column1Teaser, type: g.column1Type, video: g.column1Video, imgs: g.c1 },
      { on: g.column2Teaser, type: g.column2Type, video: g.column2Video, imgs: g.c2 },
      { on: g.column3Teaser, type: g.column3Type, video: g.column3Video, imgs: g.c3 },
    ];
    return cols.slice(0, n).flatMap((c): RawMedia[] => {
      if (c.on !== true) return [];
      if (c.type === "video") return c.video?.trim() ? [{ video: c.video }] : [];
      return (c.imgs ?? []).map((image) => ({ image }));
    });
  });
}

// What the filter grid's cells cycle: the opening few stills, at about the
// size a cell is actually drawn. Deep enough to read as a slideshow, small
// enough that a screenful of cells holding their own is a few megabytes.
const GRID_STILLS = 4;
const GRID_STILL_WIDTH = 480;

/**
 * Every still in gallery order, with each `imagesSlide` group opened out into
 * its own frames, so a project whose gallery is one multi-image upload cycles
 * exactly like one built from single images. Uncapped: the teaser plays a
 * project's whole run of stills.
 */
function stillsFrom(slides: RawStill[] | undefined): RawImage[] {
  return (slides ?? []).flatMap((s) =>
    s._type === "imagesSlide" ? (s.images ?? []) : [s as RawImage],
  );
}

// `video` is the project's single video slide, if it has one — the teaser
// plays it in place of the thumbnail. Projects carry at most one. `slides` is
// every gallery still, which the teaser cycles through instead when there's no
// video — single images and whole multi-image uploads alike. A project whose
// gallery is empty takes its teaser from the column media ticked for it
// instead (`columnMedia`, see `teaserMedia`).
const LIST_QUERY = `*[_type == "project" && defined(thumbnail)] | order(orderRank) {
  _id, title, "slug": slug.current, category, tags, thumbnail,
  "video": gallery[_type == "videoSlide"][0].videoUrl,
  "slides": gallery[_type == "image" || _type == "imagesSlide"]{ ..., images[] },
  "hasGallery": count(gallery) > 0,
  "columnMedia": columnsContent[]{
    columns, column1Type, column2Type, column3Type,
    column1Teaser, column2Teaser, column3Teaser,
    column1Video, column2Video, column3Video,
    "c1": column1[_type == "image"],
    "c2": column2[_type == "image"],
    "c3": column3[_type == "image"]
  }
}`;

/**
 * The portfolio's teasers (title + 16:9 thumbnail + slug) from Sanity, in
 * Sanity's own order.
 *
 * One list. This used to split the same fetch into two portfolios by
 * category; the query was already ordered across all of them, so dropping the
 * split is what interleaves the former Experiential and Branding work into
 * the order the studio has it in.
 */
export function usePortfolioItems(): PortfolioItem[] | null {
  const [items, setItems] = useState<PortfolioItem[] | null>(null);

  useEffect(() => {
    let alive = true;
    sanity.fetch<RawProject[]>(LIST_QUERY).then((rows) => {
      if (!alive) return;
      const next: PortfolioItem[] = [];
      for (const row of rows) {
        if (!inPortfolio(row.category)) continue;
        // While a project's gallery slider has anything in it, the slider is
        // its teaser and the columns are ignored. Once it is empty, the teaser
        // is whatever the author ticked in the columns: their videos and
        // images, in reading order.
        const media: RawMedia[] = row.hasGallery
          ? [
              ...(row.video ? [{ video: row.video }] : []),
              ...stillsFrom(row.slides).map((image) => ({ image })),
            ]
          : teaserMedia(row.columnMedia);
        const images = media.flatMap((m) => ("image" in m ? [m.image] : []));
        const videos = media.flatMap((m) => ("video" in m ? [m.video] : []));
        // The thumbnail opens any run of stills, so a slideshow comes back
        // round to the picture the teaser rests on rather than leaving it the
        // moment the first still lands. Only when there are stills: a project
        // with none keeps its thumbnail still, not a one-frame slideshow.
        const frames = images.length ? [row.thumbnail, ...images] : [];
        const big = (img: RawImage) =>
          urlFor(img).width(1280).height(720).fit("crop").auto("format").url();
        // Column media of both kinds: the teaser plays them as a sequence,
        // each video once and each run of consecutive stills once round,
        // thumbnail first. Not for a gallery, whose video has always stood in
        // for its stills rather than taking turns with them — and whose
        // stills are still what a touch device's grid cell cycles.
        let sequence: TeaserSegment[] | undefined;
        if (!row.hasGallery && images.length && videos.length) {
          sequence = [{ slides: [big(row.thumbnail)] }];
          for (const m of media) {
            const last = sequence[sequence.length - 1];
            if ("video" in m) sequence.push({ video: m.video });
            else if ("slides" in last) last.slides.push(big(m.image));
            else sequence.push({ slides: [big(m.image)] });
          }
        }
        next.push({
          id: row._id,
          title: row.title,
          slug: row.slug,
          // A sequence carries its own videos; `video` is then only the grid's,
          // which plays a project's first video rather than the sequence.
          video: videos[0],
          sequence,
          tags: row.tags,
          // Same 16:9 crop as the thumbnail, so cycling between them never
          // shifts the framing.
          // Same 16:9 crop as the thumbnail so cycling never shifts framing,
          // but requested smaller: a project can carry twenty of these and the
          // active teaser holds them all on the GPU at once. 1280x720 matches
          // the cap the teaser video already renders at, on a plane that is at
          // most window-sized.
          slides: frames.map(big),
          gridSlides: frames
            .slice(0, GRID_STILLS)
            .map((img) =>
              urlFor(img)
                .width(GRID_STILL_WIDTH)
                .height(Math.round((GRID_STILL_WIDTH * 9) / 16))
                .fit("crop")
                .auto("format")
                .url(),
            ),
          // Force a 16:9 crop (respecting the hotspot) so the WebGL cover logic
          // and procedural fallback stay consistent.
          image: urlFor(row.thumbnail)
            .width(1600)
            .height(900)
            .fit("crop")
            .auto("format")
            .url(),
        });
      }
      setItems(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  return items;
}

// ---- Full project content (fetched per slug when a project is opened) -------

export interface SanityImage {
  _type: "image";
  alt?: string;
  caption?: string;
  asset?: { url?: string };
}

// A gallery slide is either an image or a video embed (Vimeo/Gumlet URL or
// full embed code), matching the CMS's videoSlide object.
export interface VideoSlide {
  _type: "videoSlide";
  videoUrl: string;
}

/**
 * Several stills uploaded into one gallery entry. Never reaches a component:
 * `useProject` opens it out into its images, so downstream a gallery is always
 * a flat run of slides.
 */
export interface ImagesSlide {
  _type: "imagesSlide";
  images?: SanityImage[];
}

export type GallerySlide = SanityImage | VideoSlide;

export interface ColumnsGroup {
  /** "1" is a full-width body field rather than a column layout. */
  columns: "1" | "2" | "3";
  /** The group's title, set above its columns. */
  intro?: string;
  column1?: PortableTextBlock[];
  column2?: PortableTextBlock[];
  column3?: PortableTextBlock[];
  /** Body or Video, per column; unset on columns older than the switch. */
  column1Type?: "body" | "video";
  column2Type?: "body" | "video";
  column3Type?: "body" | "video";
  /** Only true pads; unset (shown unticked in the studio) runs edge to edge. */
  column1Padded?: boolean;
  column2Padded?: boolean;
  column3Padded?: boolean;
  /** The pasted Gumlet (or Vimeo) embed code or URL, when Video. */
  column1Video?: string;
  column2Video?: string;
  column3Video?: string;
}

export interface ProjectContent {
  _id: string;
  title: string;
  category: string;
  /** The teaser's own still, shown at the head of the open project. */
  thumbnail?: SanityImage;
  /** Tag slugs; the words for them are in lib/tags. */
  tags?: string[];
  /** Short facts shown beside the tags under the thumbnail. */
  client?: string;
  industry?: string;
  awards?: string;
  gallery?: GallerySlide[];
  body?: PortableTextBlock[];
  columnsContent?: ColumnsGroup[];
}

const PROJECT_QUERY = `*[_type == "project" && slug.current == $slug][0]{
  _id, title, category, tags, client, industry, awards,
  thumbnail{ ..., asset-> },
  gallery[]{
    ...,
    _type == "image" => { ..., asset-> },
    _type == "imagesSlide" => { ..., images[]{ ..., asset-> } }
  },
  body[]{ ..., _type == "image" => { ..., asset-> } },
  columnsContent[]{
    ...,
    column1[]{ ..., _type == "image" => { ..., asset-> } },
    column2[]{ ..., _type == "image" => { ..., asset-> } },
    column3[]{ ..., _type == "image" => { ..., asset-> } }
  }
}`;

/** As fetched: the gallery may still hold multi-image groups. */
type RawProjectContent = Omit<ProjectContent, "gallery"> & {
  gallery?: (GallerySlide | ImagesSlide)[];
};

/**
 * One slide per image. The slider has no notion of a group — its dots, drag
 * and per-slide video state are all indexed off a flat array — so a group is
 * opened out here rather than teaching every consumer about it.
 */
function flattenGallery(doc: RawProjectContent): ProjectContent {
  return {
    ...doc,
    gallery: doc.gallery?.flatMap((slide) =>
      slide._type === "imagesSlide" ? (slide.images ?? []) : [slide],
    ),
  };
}

/** Loads the full structured content for one project by slug. */
export function useProject(slug: string | null): ProjectContent | null {
  const [project, setProject] = useState<ProjectContent | null>(null);

  useEffect(() => {
    if (!slug) {
      setProject(null);
      return;
    }
    let alive = true;
    setProject(null);
    sanity
      .fetch<RawProjectContent>(PROJECT_QUERY, { slug })
      .then((doc) => alive && setProject(doc ? flattenGallery(doc) : doc));
    return () => {
      alive = false;
    };
  }, [slug]);

  return project;
}
