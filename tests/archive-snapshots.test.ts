import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import manifest from "@/config/archive-snapshots.json";
import { ARCHIVE_PATHS } from "@/lib/archive-site";
import { archiveSnapshotFor } from "@/lib/archive-snapshots";

test("every picture the manifest promises is on disk", () => {
  for (const page of manifest.pages) {
    for (const width of manifest.widths) {
      const url = archiveSnapshotFor(page, width);
      assert.ok(url, `${page} at ${width}`);
      assert.ok(existsSync(path.join(process.cwd(), "public", url)), url);
    }
  }
});

test("pictures are only of pages the archive holds", () => {
  for (const page of manifest.pages) assert.ok(ARCHIVE_PATHS.includes(page), page);
});

test("no picture for a width or a page that was not photographed", () => {
  assert.equal(archiveSnapshotFor("/website", 375), null);
  assert.equal(archiveSnapshotFor("/website/nowhere", manifest.widths[0]), null);
  assert.equal(archiveSnapshotFor("/website/", manifest.widths[0]), `/archive-snapshots/${manifest.widths[0]}/index.webp`);
});
