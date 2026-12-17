/**
 * The project tags, as the Sanity studio defines them.
 *
 * The dataset stores slugs, never labels — that is what makes rewording a tag
 * a one-line change instead of a migration — so the words a visitor reads
 * have to live somewhere, and this is the somewhere. Keep the list in step
 * with `tags` in the studio's `project` schema (the box-creative repo); a slug
 * that arrives without an entry here still shows, title-cased, rather than
 * disappearing.
 *
 * They are read in one place, the open project's Roles line. They also drove
 * a filter over the gallery until 2026-12-16; the navbar's three-way toggle
 * replaced it (see VIEWS in lib/portfolioMeta).
 */
export const TAGS: readonly { value: string; label: string }[] = [
  { value: "activation", label: "Activation" },
  { value: "app-development", label: "App Development" },
  { value: "artificial-intelligence", label: "Artificial Intelligence" },
  { value: "augmented-reality", label: "Augmented Reality" },
  { value: "brand-identity-logo", label: "Brand Identity & Logo" },
  { value: "cgi-3d-design", label: "CGI / 3D Design" },
  { value: "copywriting", label: "Copywriting" },
  { value: "illustration", label: "Illustration" },
  { value: "immersive-experience", label: "Immersive Experience" },
  { value: "store-design", label: "Store Design" },
  { value: "marketing-strategy", label: "Marketing Strategy" },
  { value: "motion-animation", label: "Motion & Animation" },
  { value: "print-packaging", label: "Print & Packaging" },
  { value: "product-design", label: "Product Design" },
  { value: "rich-media-ads", label: "Rich Media Ads" },
  { value: "web-design-ux", label: "Web Design & UX" },
];

const LABEL = new Map(TAGS.map((t) => [t.value, t.label]));

/** A tag's words. An unknown slug is title-cased rather than dropped. */
export function tagLabel(value: string): string {
  return (
    LABEL.get(value) ??
    value.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}
