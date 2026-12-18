/**
 * Photographs the top of every archived page at the widths the iOS shell's
 * Safari is commonly shown at, for `lib/archive-snapshots.ts`.
 *
 * While the home gesture drags Safari, the shell shows one of these in place
 * of the live framed page (docs/ios-shell.md): a still picture follows the
 * finger where a live frame trails it. A page cannot photograph a frame
 * itself, so the pictures are taken ahead of time, here.
 *
 * Run by hand against a running copy of the site, and commit what it writes:
 *
 *   npm run build && npx next start -p 3000
 *   node scripts/capture-archive-snapshots.mjs http://localhost:3000
 *
 * Needs Playwright with Chromium (`npx playwright install chromium`), which is
 * not a dependency of the site. Run it again whenever the archive changes.
 *
 * A page with an embed (a video) in the photographed area is left out: the
 * embed's picture would be whatever the capturing machine could load, and the
 * live page is shown instead.
 */
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { pinViewportUnits } from "../lib/framed-viewport-units.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARCHIVE = path.join(ROOT, "public/archive/smithkipnis");
const OUT = path.join(ROOT, "public/archive-snapshots");
const MANIFEST = path.join(ROOT, "config/archive-snapshots.json");

/**
 * The frame's width inside the shell: the browser's width less the shell's
 * 16px of margin, up to the frame's 430px. One per common phone.
 */
const WIDTHS = [344, 359, 368, 374, 377, 386, 396, 398, 412, 414, 424, 430];
/** CSS pixels from the top of the page: more than any phone shows of it. */
const HEIGHT = 860;
/**
 * What a `vh` is worth on the photographed page, and on the live one in the
 * shell (lib/framed-viewport-units.mjs): a frame about 670px tall, which is
 * near what a phone shows.
 */
const PX_PER_VH = 6.7;
const SCALE = 2;
const QUALITY = 55;

async function archivedPaths(dir, prefix = "/website") {
  const paths = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) paths.push(...(await archivedPaths(path.join(dir, entry.name), `${prefix}/${entry.name}`)));
    else if (entry.name === "index.html") paths.push(prefix);
  }
  return paths.sort();
}

export function snapshotName(pagePath) {
  return pagePath.replace(/^\/website\/?/, "").replace(/\//g, "__") || "index";
}

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
// `require`, so a Playwright installed outside the project (NODE_PATH) is found.
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const pages = await archivedPaths(ARCHIVE);
const kept = new Set(pages);

await rm(OUT, { recursive: true, force: true });
for (const width of WIDTHS) {
  await mkdir(path.join(OUT, String(width)), { recursive: true });
  const context = await browser.newContext({
    viewport: { width, height: HEIGHT },
    deviceScaleFactor: SCALE,
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
  });
  const page = await context.newPage();
  for (const pagePath of pages) {
    if (!kept.has(pagePath)) continue;
    await page.goto(base + pagePath, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
    await page.evaluate(`(${pinViewportUnits.toString()})(document, ${PX_PER_VH})`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const embedInView = await page.evaluate(
      (height) => [...document.querySelectorAll("iframe, video")].some((el) => el.getBoundingClientRect().top < height),
      HEIGHT
    );
    if (embedInView) {
      kept.delete(pagePath);
      continue;
    }
    const png = await page.screenshot({ type: "png" });
    await sharp(png).webp({ quality: QUALITY }).toFile(path.join(OUT, String(width), `${snapshotName(pagePath)}.webp`));
  }
  await context.close();
  console.log(`${width}px done`);
}
await browser.close();

// A page dropped at a later width has pictures from the earlier ones.
for (const pagePath of pages) {
  if (kept.has(pagePath)) continue;
  for (const width of WIDTHS) await rm(path.join(OUT, String(width), `${snapshotName(pagePath)}.webp`), { force: true });
}

await writeFile(
  MANIFEST,
  `${JSON.stringify({ widths: WIDTHS, height: HEIGHT, pxPerVh: PX_PER_VH, pages: pages.filter((p) => kept.has(p)) }, null, 2)}\n`
);
console.log(`${kept.size} of ${pages.length} pages photographed at ${WIDTHS.length} widths`);
