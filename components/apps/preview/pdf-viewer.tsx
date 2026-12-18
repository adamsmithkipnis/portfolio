"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { getPdfProxyUrl } from "@/lib/preview-utils";

interface PdfViewerProps {
  fileUrl: string;
  fileName: string;
  focusOverlayActive?: boolean;
  onRequestFocus?: () => void;
  errorContentClassName?: string;
  /**
   * Zoom by touch, as Quick Look does on a phone: pinch, or double-tap to zoom
   * in on a spot and again to zoom back out. For where the browser's own zoom
   * is switched off (the iOS shell).
   */
  touchZoom?: boolean;
}

// Rendered with pdf.js rather than an <iframe>, because inline PDF display via
// <iframe> depends on the visitor's browser plugin — some Chromium builds render
// nothing, and browsers set to "download PDFs instead of opening them" show an
// empty pane. Canvas rendering behaves identically everywhere.
const PDF_WORKER_SRC = "/pdf.worker.min.mjs";
const RENDER_SCALE = 1.5; // crisp at typical window widths without ballooning memory
const ZOOM_RENDER_SCALE = 2.5; // enough pixels to stay legible zoomed in on a phone
const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_SLOP_PX = 30;

export function PdfViewer({
  fileUrl,
  fileName,
  focusOverlayActive = false,
  onRequestFocus,
  errorContentClassName,
  touchZoom = false,
}: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pageCount, setPageCount] = useState(0);

  const proxyUrl = getPdfProxyUrl(fileUrl);

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    setLoading(true);
    setFailed(false);
    container.replaceChildren();

    (async () => {
      try {
        // Dynamic so pdf.js stays out of the main bundle until a PDF is opened
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

        const document = await pdfjs.getDocument({ url: proxyUrl }).promise;
        if (cancelled) return;
        setPageCount(document.numPages);

        for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
          const page = await document.getPage(pageNumber);
          if (cancelled) return;

          const viewport = page.getViewport({ scale: touchZoom ? ZOOM_RENDER_SCALE : RENDER_SCALE });
          const canvas = window.document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) continue;

          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.className = touchZoom
            ? "mb-4 block h-auto w-full rounded shadow-sm"
            : "mx-auto mb-4 block h-auto w-full max-w-3xl rounded shadow-sm";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${fileName}, page ${pageNumber} of ${document.numPages}`);
          container.appendChild(canvas);

          await page.render({ canvasContext: context, viewport }).promise;
          if (cancelled) return;
        }

        setLoading(false);
      } catch {
        if (cancelled) return;
        setFailed(true);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [proxyUrl, fileName, attempt, touchZoom]);

  // Zoom is the width of the pages inside a scroller, set straight on the
  // element so a pinch does not render React on every move. The point under
  // the fingers stays under them.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const pages = containerRef.current;
    if (!touchZoom || !scroller || !pages) return;

    let zoom = 1;
    const setZoom = (next: number, focusX: number, focusY: number) => {
      const clamped = Math.min(MAX_ZOOM, Math.max(1, next));
      if (clamped === zoom) return;
      const box = scroller.getBoundingClientRect();
      const x = focusX - box.left;
      const y = focusY - box.top;
      const ratio = clamped / zoom;
      const left = (scroller.scrollLeft + x) * ratio - x;
      const top = (scroller.scrollTop + y) * ratio - y;
      zoom = clamped;
      pages.style.width = `${clamped * 100}%`;
      pages.dataset.zoom = String(Math.round(clamped * 100) / 100);
      scroller.scrollLeft = left;
      scroller.scrollTop = top;
    };

    const spread = (touches: TouchList) =>
      Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    let pinch: { spread: number; zoom: number } | null = null;
    let lastTap = { time: 0, x: 0, y: 0 };
    let moved = false;

    const onStart = (event: TouchEvent) => {
      moved = false;
      if (event.touches.length === 2) pinch = { spread: spread(event.touches), zoom };
    };
    const onMove = (event: TouchEvent) => {
      moved = true;
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const [a, b] = [event.touches[0], event.touches[1]];
      setZoom(
        (pinch.zoom * spread(event.touches)) / pinch.spread,
        (a.clientX + b.clientX) / 2,
        (a.clientY + b.clientY) / 2,
      );
    };
    const onEnd = (event: TouchEvent) => {
      if (pinch) {
        if (event.touches.length < 2) pinch = null;
        lastTap = { time: 0, x: 0, y: 0 };
        return;
      }
      const touch = event.changedTouches[0];
      if (!touch || event.touches.length > 0 || moved) return;
      const isSecond =
        event.timeStamp - lastTap.time < DOUBLE_TAP_MS &&
        Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) < DOUBLE_TAP_SLOP_PX;
      if (isSecond) {
        event.preventDefault();
        setZoom(zoom > 1 ? 1 : DOUBLE_TAP_ZOOM, touch.clientX, touch.clientY);
        lastTap = { time: 0, x: 0, y: 0 };
      } else {
        lastTap = { time: event.timeStamp, x: touch.clientX, y: touch.clientY };
      }
    };
    // The same double tap, for a mouse.
    const onDoubleClick = (event: MouseEvent) => setZoom(zoom > 1 ? 1 : DOUBLE_TAP_ZOOM, event.clientX, event.clientY);

    scroller.addEventListener("touchstart", onStart, { passive: true });
    scroller.addEventListener("touchmove", onMove, { passive: false });
    scroller.addEventListener("touchend", onEnd, { passive: false });
    scroller.addEventListener("touchcancel", onEnd, { passive: false });
    scroller.addEventListener("dblclick", onDoubleClick);
    return () => {
      scroller.removeEventListener("touchstart", onStart);
      scroller.removeEventListener("touchmove", onMove);
      scroller.removeEventListener("touchend", onEnd);
      scroller.removeEventListener("touchcancel", onEnd);
      scroller.removeEventListener("dblclick", onDoubleClick);
      pages.style.width = "";
    };
  }, [touchZoom, failed]);

  const retry = useCallback(() => {
    setFailed(false);
    setLoading(true);
    setAttempt((value) => value + 1);
  }, []);

  if (failed) {
    return (
      <div className="flex items-center justify-center h-full text-zinc-500 dark:text-zinc-400">
        <div className={cn("text-center", errorContentClassName)}>
          <svg className="w-16 h-16 mx-auto mb-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="12" y1="18" x2="12" y2="12" />
            <line x1="9" y1="15" x2="15" y2="15" />
          </svg>
          <p className="font-medium">Unable to display PDF</p>
          <p className="text-sm mt-1 mb-3">The PDF viewer couldn&apos;t load this file</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={retry}
              className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-200 dark:bg-zinc-700 rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors"
            >
              Retry
            </button>
            <a
              href={proxyUrl}
              download={fileName}
              className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-200 dark:bg-zinc-700 rounded-lg hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download PDF
            </a>
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 border border-zinc-300 dark:border-zinc-600 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors"
            >
              Open Original
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-zinc-100 dark:bg-zinc-900">
      {focusOverlayActive && onRequestFocus && (
        <div
          className="absolute inset-0 z-10"
          onMouseDown={(event) => {
            event.preventDefault();
            onRequestFocus();
          }}
          onClick={(event) => {
            event.preventDefault();
            onRequestFocus();
          }}
        />
      )}
      {loading && (
        <div className="absolute inset-0 z-[1] flex items-center justify-center bg-zinc-100 dark:bg-zinc-900">
          <div className="flex flex-col items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <svg className="w-8 h-8 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
              <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
            </svg>
            <span className="text-sm">Loading PDF...</span>
          </div>
        </div>
      )}
      <div ref={scrollerRef} className="h-full w-full overflow-auto" data-testid="pdf-scroller">
        <div ref={containerRef} data-page-count={pageCount} className="min-w-full p-4" />
      </div>
    </div>
  );
}
