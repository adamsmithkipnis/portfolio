/**
 * Pictures of the top of the archived pages, taken ahead of time by
 * `scripts/capture-archive-snapshots.mjs`.
 *
 * The iOS shell's Safari shows one in place of the live framed page while the
 * home gesture drags it: a still picture follows the finger where a live frame
 * trails it. A picture only stands in for the page when it is exactly what the
 * page shows: the same page, at the same width, scrolled to the top.
 */
import manifest from "@/config/archive-snapshots.json";

const WIDTHS = new Set<number>(manifest.widths);
const PAGES = new Set<string>(manifest.pages);

/** How much of the page a picture holds, in CSS pixels from its top. */
export const ARCHIVE_SNAPSHOT_HEIGHT: number = manifest.height;

/**
 * What a `vh` was worth on the photographed pages. The live page is given the
 * same (lib/framed-viewport-units.mjs), or its spacing would follow the
 * frame's height and no picture could match it.
 */
export const ARCHIVE_SNAPSHOT_PX_PER_VH: number = manifest.pxPerVh;

/** As the capture script names its files. */
export function archiveSnapshotName(path: string): string {
  return path.replace(/^\/website\/?/, "").replace(/\//g, "__") || "index";
}

/** The picture of this page at this width, or null when none was taken. */
export function archiveSnapshotFor(path: string, width: number): string | null {
  const page = path.length > 1 ? path.replace(/\/$/, "") : path;
  if (!WIDTHS.has(width) || !PAGES.has(page)) return null;
  return `/archive-snapshots/${width}/${archiveSnapshotName(page)}.webp`;
}
