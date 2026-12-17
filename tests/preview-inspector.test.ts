import assert from "node:assert/strict";
import test from "node:test";
import {
  formatPreviewDimensions,
  formatPreviewFileSize,
  getPreviewFileKind,
  getPreviewFileLocation,
} from "../lib/preview-inspector";
import {
  clampPdfZoom,
  getPdfFitZoom,
  getPdfZoomStep,
  parsePdfPageInput,
} from "../lib/pdf-zoom";

test("describes supported Preview document kinds", () => {
  assert.equal(getPreviewFileKind("portrait.jpg", "image"), "JPEG image");
  assert.equal(getPreviewFileKind("diagram.svg", "image"), "SVG image");
  assert.equal(getPreviewFileKind("statement.pdf", "pdf"), "PDF document");
});

test("formats file sizes with compact native-style units", () => {
  assert.equal(formatPreviewFileSize(829), "829 bytes");
  assert.equal(formatPreviewFileSize(8_290), "8.3 KB");
  assert.equal(formatPreviewFileSize(82_900), "83 KB");
  assert.equal(formatPreviewFileSize(2_420_000), "2.4 MB");
  assert.equal(formatPreviewFileSize(null), "Unavailable");
});

test("formats image dimensions and containing folders", () => {
  assert.equal(formatPreviewDimensions(2400, 1600), "2,400 × 1,600 pixels");
  assert.equal(
    getPreviewFileLocation("/Users/visitor/Desktop/portrait.jpg"),
    "/Users/visitor/Desktop"
  );
  assert.equal(getPreviewFileLocation("portrait.jpg"), "/");
});

test("steps PDF zoom to the next quarter and stays in range", () => {
  assert.equal(getPdfZoomStep(1, 1), 1.25);
  assert.equal(getPdfZoomStep(0.95, 1), 1);
  assert.equal(getPdfZoomStep(0.95, -1), 0.75);
  assert.equal(getPdfZoomStep(1, -1), 0.75);
  assert.equal(getPdfZoomStep(5, 1), 5);
  assert.equal(getPdfZoomStep(0.25, -1), 0.25);
  assert.equal(clampPdfZoom(Number.NaN), 1);
});

test("fits a PDF page to the viewer", () => {
  const page = { width: 800, height: 1000 };
  const viewer = { width: 432, height: 532 };
  // 16px of padding on each side leaves 400 x 500 for the page.
  assert.equal(getPdfFitZoom("width", page, viewer), 0.5);
  assert.equal(getPdfFitZoom("page", page, viewer), 0.5);
  assert.equal(getPdfFitZoom("page", page, { width: 832, height: 532 }), 0.5);
  assert.equal(getPdfFitZoom("width", page, { width: 832, height: 532 }), 1);
  // "auto" fills the width but never enlarges past actual size.
  assert.equal(getPdfFitZoom("auto", page, { width: 2000, height: 532 }), 1);
  assert.equal(getPdfFitZoom("auto", page, viewer), 0.5);
});

test("accepts only page numbers the document has", () => {
  assert.equal(parsePdfPageInput("3", 5), 3);
  assert.equal(parsePdfPageInput(" 5 ", 5), 5);
  assert.equal(parsePdfPageInput("9", 5), 5);
  assert.equal(parsePdfPageInput("0", 5), 1);
  assert.equal(parsePdfPageInput("abc", 5), null);
  assert.equal(parsePdfPageInput("", 5), null);
});
