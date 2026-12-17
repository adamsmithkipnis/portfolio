// Zoom and page maths for Preview's PDF toolbar, kept free of React and pdf.js
// so it can be unit tested.

export const PDF_MIN_ZOOM = 0.25;
export const PDF_MAX_ZOOM = 5;
const PDF_ZOOM_STEP = 0.25;
// Padding around the pages inside the scroll area, in CSS pixels per side.
export const PDF_VIEWER_PADDING = 16;

/** How the zoom follows the viewer size. "auto" is fit-width capped at 100%. */
export type PdfFitMode = "auto" | "width" | "page";

interface Size {
  width: number;
  height: number;
}

export function clampPdfZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(PDF_MAX_ZOOM, Math.max(PDF_MIN_ZOOM, zoom));
}

/** The next quarter step above (direction 1) or below (-1) the current zoom. */
export function getPdfZoomStep(zoom: number, direction: 1 | -1): number {
  const steps = zoom / PDF_ZOOM_STEP;
  const epsilon = 1e-6;
  const next =
    direction === 1 ? Math.floor(steps + epsilon) + 1 : Math.ceil(steps - epsilon) - 1;
  return clampPdfZoom(next * PDF_ZOOM_STEP);
}

/** Zoom that fits a page (in CSS pixels at 100%) into the viewer. */
export function getPdfFitZoom(mode: PdfFitMode, page: Size, viewer: Size): number {
  const availableWidth = Math.max(1, viewer.width - PDF_VIEWER_PADDING * 2);
  const availableHeight = Math.max(1, viewer.height - PDF_VIEWER_PADDING * 2);
  const widthZoom = availableWidth / page.width;

  if (mode === "width") return clampPdfZoom(widthZoom);
  if (mode === "page") return clampPdfZoom(Math.min(widthZoom, availableHeight / page.height));
  return clampPdfZoom(Math.min(widthZoom, 1));
}

/** A typed page number, clamped to the document, or null if it isn't a number. */
export function parsePdfPageInput(value: string, pageCount: number): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const page = Number.parseInt(trimmed, 10);
  return Math.min(Math.max(page, 1), Math.max(pageCount, 1));
}
