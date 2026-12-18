"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Download, PanelLeft, Printer, RotateCcwSquare, Share, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { getPdfSourceUrl } from "@/lib/preview-utils";
import { useClickOutside } from "@/lib/hooks/use-click-outside";
import { PdfThumbnails } from "@/components/apps/preview/pdf-thumbnails";
import { PdfPageLayers, usePdfTextSelection } from "@/components/apps/preview/pdf-page-layers";
import {
  PDF_MAX_ZOOM,
  PDF_MIN_ZOOM,
  PDF_VIEWER_PADDING,
  type PdfFitMode,
  clampPdfZoom,
  getPdfFitZoom,
  getPdfZoomStep,
} from "@/lib/pdf-zoom";

interface PdfViewerProps {
  fileUrl: string;
  fileName: string;
  focusOverlayActive?: boolean;
  onRequestFocus?: () => void;
  errorContentClassName?: string;
  /** Cmd/Ctrl +, -, 0 and 9 zoom the document while this is true. */
  shortcutsActive?: boolean;
  /**
   * Places in the window's title bar for the sidebar button and the document
   * controls, as real Preview has them. Pass both (null until mounted) from a
   * window that has a title bar; leave them out, as the mobile shell does, and
   * the controls sit in a strip above the document with no sidebar.
   */
  leadingSlot?: HTMLElement | null;
  controlsSlot?: HTMLElement | null;
  /** Reports the page in view, for the title bar's "Page 1 of 2" line. */
  onPageChange?: (page: number, pageCount: number) => void;
  /**
   * Zoom by touch as iOS does: pinch, or double-tap a spot to zoom in on it
   * and again to fit. The iOS shell locks the browser's own pinch, so the
   * viewer has to do it.
   */
  touchZoom?: boolean;
}

/** How far a pinch can go past fitting the width, and where a double-tap lands. */
const TOUCH_MAX_ZOOM = 4;
const TOUCH_DOUBLE_TAP_ZOOM = 2.5;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP_PX = 30;

// Rendered with pdf.js rather than an <iframe>, because inline PDF display via
// <iframe> depends on the visitor's browser plugin — some Chromium builds render
// nothing, and browsers set to "download PDFs instead of opening them" show an
// empty pane. Canvas rendering behaves identically everywhere.
const PDF_WORKER_SRC = "/pdf.worker.min.mjs";
// PDF units are 1/72in and CSS pixels 1/96in, so 100% zoom is this many CSS
// pixels per PDF unit.
const CSS_UNITS = 96 / 72;
const MAX_PIXEL_RATIO = 2;
// Keeps one page's bitmap within what browsers will allocate at high zoom.
const MAX_CANVAS_PIXELS = 16_000_000;
const PRINT_SCALE = 2;
const PAGE_GAP = 16;
// Documents up to this length load every page's text at once, so the browser's
// find reaches pages that haven't been drawn. Longer ones load it as you scroll.
const MAX_PAGES_WITH_ALL_TEXT = 50;

interface PageSize {
  width: number;
  height: number;
}

// Matches the title bar buttons in preview-window.tsx
const toolbarButtonClass =
  "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-600 transition-colors can-hover:hover:bg-zinc-300 can-hover:hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 dark:text-zinc-400 can-hover:dark:hover:bg-zinc-700 can-hover:dark:hover:text-zinc-200";

function isCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === "RenderingCancelledException";
}

interface PdfPageProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  pageCount: number;
  fileName: string;
  /** Zoom the page is laid out at; follows the controls immediately. */
  zoom: number;
  /** Zoom the bitmap is drawn at; trails `zoom` so dragging stays smooth. */
  renderZoom: number;
  rotation: number;
  /** Unrotated size to hold in the layout until this page's own is known. */
  fallbackSize: PageSize;
  scrollRoot: HTMLDivElement | null;
  registerElement: (pageNumber: number, element: HTMLDivElement | null) => void;
  onGoToPage: (pageNumber: number) => void;
}

function PdfPage({
  pdf,
  pageNumber,
  pageCount,
  fileName,
  zoom,
  renderZoom,
  rotation,
  fallbackSize,
  scrollRoot,
  registerElement,
  onGoToPage,
}: PdfPageProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<PageSize | null>(null);
  const [isNear, setIsNear] = useState(pageNumber === 1);
  const [hasText, setHasText] = useState(false);

  const setWrapper = useCallback(
    (element: HTMLDivElement | null) => {
      wrapperRef.current = element;
      registerElement(pageNumber, element);
    },
    [pageNumber, registerElement]
  );

  // Only draw pages on or near the screen, so long documents open quickly and
  // a zoom change doesn't redraw every page at once.
  useEffect(() => {
    const element = wrapperRef.current;
    if (!element || !scrollRoot) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsNear(entry.isIntersecting),
      { root: scrollRoot, rootMargin: "100% 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollRoot]);

  useEffect(() => {
    if (!isNear) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;

    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const pageRotation = (((page.rotate + rotation) % 360) + 360) % 360;
        // Kept unrotated so pages that haven't been drawn yet can still turn
        const unrotated = page.getViewport({ scale: CSS_UNITS, rotation: page.rotate });
        setSize({ width: unrotated.width, height: unrotated.height });
        const base = page.getViewport({ scale: CSS_UNITS, rotation: pageRotation });

        const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        let scale = CSS_UNITS * renderZoom * pixelRatio;
        const pixels = (base.width / CSS_UNITS) * (base.height / CSS_UNITS) * scale * scale;
        if (pixels > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
        const viewport = page.getViewport({ scale, rotation: pageRotation });

        // Draw off screen and swap in when finished, so the previous bitmap
        // stays visible instead of flashing blank during a redraw.
        const buffer = document.createElement("canvas");
        buffer.width = Math.max(1, Math.floor(viewport.width));
        buffer.height = Math.max(1, Math.floor(viewport.height));
        const bufferContext = buffer.getContext("2d");
        if (!bufferContext) return;

        renderTask = page.render({ canvasContext: bufferContext, viewport });
        await renderTask.promise;
        if (cancelled) return;

        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");
        if (!canvas || !context) return;
        canvas.width = buffer.width;
        canvas.height = buffer.height;
        context.drawImage(buffer, 0, 0);
      } catch (error) {
        // A superseded draw is expected; a page that fails to draw is left blank
        // rather than taking the whole document down.
        if (!cancelled && !isCancelled(error)) console.error("Preview could not draw a PDF page", error);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, renderZoom, rotation, isNear]);

  const unrotatedSize = size ?? fallbackSize;
  const layout =
    rotation % 180 !== 0
      ? { width: unrotatedSize.height, height: unrotatedSize.width }
      : unrotatedSize;

  return (
    <div
      ref={setWrapper}
      data-page-number={pageNumber}
      role="group"
      aria-label={`Page ${pageNumber} of ${pageCount}`}
      className="relative mx-auto shrink-0 overflow-hidden rounded bg-white shadow-sm"
      style={{
        width: layout.width * zoom,
        height: layout.height * zoom,
        marginBottom: pageNumber === pageCount ? 0 : PAGE_GAP,
      }}
    >
      {/* A page with no text of its own, such as a scan, is announced as a picture */}
      <canvas
        ref={canvasRef}
        role="img"
        aria-hidden={hasText}
        aria-label={`${fileName}, page ${pageNumber} of ${pageCount}`}
        className="block h-full w-full"
      />
      {(isNear || pageCount <= MAX_PAGES_WITH_ALL_TEXT) && (
        <PdfPageLayers
          pdf={pdf}
          pageNumber={pageNumber}
          scale={CSS_UNITS * zoom}
          rotation={rotation}
          onGoToPage={onGoToPage}
          onHasTextChange={setHasText}
        />
      )}
    </div>
  );
}

export function PdfViewer({
  fileUrl,
  fileName,
  focusOverlayActive = false,
  onRequestFocus,
  errorContentClassName,
  shortcutsActive = false,
  leadingSlot,
  controlsSlot,
  onPageChange,
  touchZoom = false,
}: PdfViewerProps) {
  const inTitleBar = controlsSlot !== undefined;
  const [scrollRoot, setScrollRoot] = useState<HTMLDivElement | null>(null);
  const pageElementsRef = useRef(new Map<number, HTMLDivElement>());
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [firstPageSize, setFirstPageSize] = useState<PageSize | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [viewerSize, setViewerSize] = useState<PageSize | null>(null);
  const [fitMode, setFitMode] = useState<PdfFitMode | null>("auto");
  const [manualZoom, setManualZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [printing, setPrinting] = useState(false);
  // null follows the default: open for documents with more than one page
  const [sidebarChoice, setSidebarChoice] = useState<boolean | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const shareRef = useRef<HTMLDivElement>(null);
  const shareMenuId = useId();
  const closeShare = useCallback(() => setIsShareOpen(false), []);
  useClickOutside(shareRef, closeShare, isShareOpen);

  const sourceUrl = getPdfSourceUrl(fileUrl);
  const pageCount = pdf?.numPages ?? 0;

  // Load the document
  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;

    setLoading(true);
    setFailed(false);
    setPdf(null);
    setFirstPageSize(null);
    setCurrentPage(1);
    setRotation(0);
    setSidebarChoice(null);
    setIsShareOpen(false);
    setFitMode("auto");
    pageElementsRef.current.clear();

    (async () => {
      try {
        // Dynamic so pdf.js stays out of the main bundle until a PDF is opened
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

        const task = pdfjs.getDocument({ url: sourceUrl });
        loadingTask = task;
        const document = await task.promise;
        if (cancelled) return;

        const firstPage = await document.getPage(1);
        if (cancelled) return;
        const viewport = firstPage.getViewport({ scale: CSS_UNITS, rotation: firstPage.rotate });

        setFirstPageSize({ width: viewport.width, height: viewport.height });
        setPdf(document);
        setLoading(false);
      } catch {
        if (cancelled) return;
        setFailed(true);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [sourceUrl, attempt]);

  // Track the scroll area so the fit modes follow the window as it resizes
  useEffect(() => {
    if (!scrollRoot) return;
    const update = () => setViewerSize({ width: scrollRoot.clientWidth, height: scrollRoot.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(scrollRoot);
    return () => observer.disconnect();
  }, [scrollRoot]);

  const isQuarterTurn = rotation % 180 !== 0;
  const fitPageSize =
    firstPageSize && isQuarterTurn
      ? { width: firstPageSize.height, height: firstPageSize.width }
      : firstPageSize;

  const zoom =
    fitMode && fitPageSize && viewerSize
      ? getPdfFitZoom(fitMode, fitPageSize, viewerSize)
      : clampPdfZoom(manualZoom);

  // Redraw bitmaps shortly after the zoom settles rather than on every step of
  // a window resize.
  const [renderZoom, setRenderZoom] = useState(zoom);
  useEffect(() => {
    const timeoutId = setTimeout(() => setRenderZoom(zoom), 150);
    return () => clearTimeout(timeoutId);
  }, [zoom]);

  const zoomIn = useCallback(() => {
    setManualZoom(getPdfZoomStep(zoom, 1));
    setFitMode(null);
  }, [zoom]);

  const zoomOut = useCallback(() => {
    setManualZoom(getPdfZoomStep(zoom, -1));
    setFitMode(null);
  }, [zoom]);

  const resetZoom = useCallback(() => {
    setManualZoom(1);
    setFitMode(null);
  }, []);

  const zoomToFit = useCallback(() => setFitMode("page"), []);

  // Touch zoom is measured against the zoom that fits the page's width.
  const fitWidthZoom =
    fitPageSize && viewerSize ? getPdfFitZoom("auto", fitPageSize, viewerSize) : 1;
  const touchState = useRef({ zoom, fit: fitWidthZoom });
  useEffect(() => {
    touchState.current = { zoom, fit: fitWidthZoom };
  }, [zoom, fitWidthZoom]);
  // Where the scroll has to move once the new zoom is laid out, so the point
  // under the fingers stays under them.
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const target = pendingScroll.current;
    if (!target || !scrollRoot) return;
    pendingScroll.current = null;
    scrollRoot.scrollLeft = target.left;
    scrollRoot.scrollTop = target.top;
  }, [zoom, scrollRoot]);

  useEffect(() => {
    if (!touchZoom || !scrollRoot) return;

    const zoomTo = (next: number, focusX: number, focusY: number) => {
      const { zoom: from, fit } = touchState.current;
      const to = Math.min(Math.min(PDF_MAX_ZOOM, fit * TOUCH_MAX_ZOOM), Math.max(fit, next));
      if (to === from) return;
      const box = scrollRoot.getBoundingClientRect();
      const x = focusX - box.left;
      const y = focusY - box.top;
      const ratio = to / from;
      pendingScroll.current = {
        left: (scrollRoot.scrollLeft + x - PDF_VIEWER_PADDING) * ratio + PDF_VIEWER_PADDING - x,
        top: (scrollRoot.scrollTop + y - PDF_VIEWER_PADDING) * ratio + PDF_VIEWER_PADDING - y,
      };
      touchState.current = { zoom: to, fit };
      if (to === fit) setFitMode("auto");
      else {
        setManualZoom(to);
        setFitMode(null);
      }
    };

    const spread = (touches: TouchList) =>
      Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    let pinch: { spread: number; zoom: number } | null = null;
    let lastTap = { time: 0, x: 0, y: 0 };
    let moved = false;

    const onStart = (event: TouchEvent) => {
      moved = false;
      if (event.touches.length === 2) pinch = { spread: spread(event.touches), zoom: touchState.current.zoom };
    };
    const onMove = (event: TouchEvent) => {
      moved = true;
      if (!pinch || event.touches.length !== 2) return;
      // Ours, not the browser's: the page itself must not zoom or pan.
      event.preventDefault();
      const [a, b] = [event.touches[0], event.touches[1]];
      zoomTo(
        (pinch.zoom * spread(event.touches)) / pinch.spread,
        (a.clientX + b.clientX) / 2,
        (a.clientY + b.clientY) / 2
      );
    };
    const onEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null;
      if (event.touches.length > 0 || moved || event.changedTouches.length !== 1) return;
      const touch = event.changedTouches[0];
      const again =
        event.timeStamp - lastTap.time < DOUBLE_TAP_MS &&
        Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) < DOUBLE_TAP_SLOP_PX;
      lastTap = { time: again ? 0 : event.timeStamp, x: touch.clientX, y: touch.clientY };
      if (!again) return;
      event.preventDefault();
      const { zoom: from, fit } = touchState.current;
      zoomTo(from > fit * 1.01 ? fit : fit * TOUCH_DOUBLE_TAP_ZOOM, touch.clientX, touch.clientY);
    };

    scrollRoot.addEventListener("touchstart", onStart, { passive: true });
    scrollRoot.addEventListener("touchmove", onMove, { passive: false });
    scrollRoot.addEventListener("touchend", onEnd);
    scrollRoot.addEventListener("touchcancel", onEnd);
    return () => {
      scrollRoot.removeEventListener("touchstart", onStart);
      scrollRoot.removeEventListener("touchmove", onMove);
      scrollRoot.removeEventListener("touchend", onEnd);
      scrollRoot.removeEventListener("touchcancel", onEnd);
    };
  }, [touchZoom, scrollRoot]);

  const rotateLeft = useCallback(() => {
    setRotation((current) => (current + 270) % 360);
  }, []);

  const registerElement = useCallback((pageNumber: number, element: HTMLDivElement | null) => {
    if (element) pageElementsRef.current.set(pageNumber, element);
    else pageElementsRef.current.delete(pageNumber);
  }, []);

  const goToPage = useCallback(
    (pageNumber: number) => {
      const element = pageElementsRef.current.get(pageNumber);
      if (!element || !scrollRoot) return;
      scrollRoot.scrollTop = element.offsetTop - PDF_VIEWER_PADDING;
      setCurrentPage(pageNumber);
    },
    [scrollRoot]
  );

  usePdfTextSelection(scrollRoot);

  // The current page is the one crossing the middle of the scroll area
  useEffect(() => {
    if (!scrollRoot || pageCount === 0) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const middle = scrollRoot.scrollTop + scrollRoot.clientHeight / 2;
      let page = 1;
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        const element = pageElementsRef.current.get(pageNumber);
        if (!element || element.offsetTop > middle) break;
        page = pageNumber;
      }
      setCurrentPage(page);
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    scrollRoot.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scrollRoot.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [scrollRoot, pageCount]);

  useEffect(() => {
    if (pageCount > 0) onPageChange?.(currentPage, pageCount);
  }, [currentPage, pageCount, onPageChange]);

  // Zoom shortcuts, as in Preview's View menu: 0 is Actual Size, 9 Zoom to Fit
  useEffect(() => {
    if (!shortcutsActive) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key === "=" || event.key === "+") {
        event.preventDefault();
        zoomIn();
      } else if (event.key === "-") {
        event.preventDefault();
        zoomOut();
      } else if (event.key === "0") {
        event.preventDefault();
        resetZoom();
      } else if (event.key === "9") {
        event.preventDefault();
        zoomToFit();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcutsActive, zoomIn, zoomOut, resetZoom, zoomToFit]);

  useEffect(() => {
    if (!isShareOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsShareOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isShareOpen]);

  // Printing draws every page to an image inside a hidden frame and prints
  // that, so it doesn't depend on the browser's own PDF plugin either.
  const print = useCallback(async () => {
    if (!pdf || printing) return;
    setPrinting(true);

    try {
      const images: string[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: PRINT_SCALE, rotation: (page.rotate + rotation) % 360 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const context = canvas.getContext("2d");
        if (!context) continue;
        await page.render({ canvasContext: context, viewport }).promise;
        images.push(canvas.toDataURL("image/jpeg", 0.92));
      }

      const frame = document.createElement("iframe");
      frame.setAttribute("aria-hidden", "true");
      frame.tabIndex = -1;
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";

      const printDocument = document.implementation.createHTMLDocument(fileName);
      const style = printDocument.createElement("style");
      style.textContent =
        "@page{margin:0}html,body{margin:0}img{display:block;width:100%;break-after:page}img:last-child{break-after:auto}";
      printDocument.head.appendChild(style);
      for (const source of images) {
        const image = printDocument.createElement("img");
        image.src = source;
        image.alt = "";
        printDocument.body.appendChild(image);
      }

      const remove = () => frame.remove();
      frame.addEventListener("load", () => {
        const frameWindow = frame.contentWindow;
        if (!frameWindow) return remove();
        frameWindow.addEventListener("afterprint", remove);
        frameWindow.focus();
        frameWindow.print();
      });
      frame.srcdoc = `<!doctype html>${printDocument.documentElement.outerHTML}`;
      document.body.appendChild(frame);
    } catch (error) {
      console.error("Preview could not print the PDF", error);
    } finally {
      setPrinting(false);
    }
  }, [pdf, printing, rotation, fileName]);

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
              href={sourceUrl}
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

  const ready = !!pdf && !!firstPageSize;
  const sidebarOpen = inTitleBar && ready && (sidebarChoice ?? pageCount > 1);
  const menuItemClass =
    "flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] can-hover:hover:bg-blue-500 can-hover:hover:text-white focus-visible:bg-blue-500 focus-visible:text-white focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";

  const sidebarButton = (
    <button
      type="button"
      onClick={() => setSidebarChoice(!sidebarOpen)}
      disabled={!ready}
      aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
      aria-pressed={sidebarOpen}
      title={sidebarOpen ? "Hide Sidebar" : "Show Sidebar"}
      className={toolbarButtonClass}
    >
      <PanelLeft aria-hidden="true" className="h-4 w-4" />
    </button>
  );

  const controls = (
    <>
      <button
        type="button"
        onClick={zoomOut}
        disabled={!ready || zoom <= PDF_MIN_ZOOM}
        aria-label="Zoom out"
        title="Zoom Out (Cmd -)"
        className={toolbarButtonClass}
      >
        <ZoomOut aria-hidden="true" className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={zoomIn}
        disabled={!ready || zoom >= PDF_MAX_ZOOM}
        aria-label="Zoom in"
        title="Zoom In (Cmd +)"
        className={toolbarButtonClass}
      >
        <ZoomIn aria-hidden="true" className="h-4 w-4" />
      </button>
      <div ref={shareRef} className="relative flex">
        <button
          type="button"
          onClick={() => setIsShareOpen((open) => !open)}
          aria-label="Share"
          aria-haspopup="menu"
          aria-expanded={isShareOpen}
          aria-controls={shareMenuId}
          title="Share"
          className={cn(
            toolbarButtonClass,
            isShareOpen && "bg-zinc-300 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200"
          )}
        >
          <Share aria-hidden="true" className="h-4 w-4" />
        </button>
        {isShareOpen && (
          <div
            id={shareMenuId}
            role="menu"
            aria-label="Share"
            className="absolute right-0 top-[calc(100%+12px)] z-30 w-40 cursor-default rounded-xl border border-black/10 bg-zinc-100/95 p-1 text-zinc-900 shadow-2xl backdrop-blur-2xl dark:border-white/15 dark:bg-zinc-800/95 dark:text-zinc-100"
          >
            <a
              role="menuitem"
              href={sourceUrl}
              download={fileName}
              onClick={closeShare}
              className={menuItemClass}
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              Download
            </a>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeShare();
                void print();
              }}
              disabled={!ready || printing}
              className={menuItemClass}
            >
              <Printer aria-hidden="true" className="h-3.5 w-3.5" />
              Print…
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={rotateLeft}
        disabled={!ready}
        aria-label="Rotate left"
        title="Rotate Left"
        className={toolbarButtonClass}
      >
        <RotateCcwSquare aria-hidden="true" className="h-4 w-4" />
      </button>
    </>
  );

  return (
    <div className="relative flex h-full w-full flex-col bg-zinc-100 dark:bg-zinc-900">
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

      {inTitleBar ? (
        <>
          {leadingSlot && createPortal(sidebarButton, leadingSlot)}
          {controlsSlot && createPortal(controls, controlsSlot)}
        </>
      ) : (
        <div
          role="toolbar"
          aria-label="PDF controls"
          className="flex h-9 shrink-0 select-none items-center justify-between gap-2 border-b border-zinc-300 bg-zinc-200/70 px-2 text-xs text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-400"
        >
          <span className="whitespace-nowrap tabular-nums">
            {ready ? `Page ${currentPage} of ${pageCount}` : ""}
          </span>
          <div className="flex items-center gap-1">{controls}</div>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {sidebarOpen && pdf && firstPageSize && (
          <PdfThumbnails
            pdf={pdf}
            currentPage={currentPage}
            rotation={rotation}
            fallbackSize={firstPageSize}
            onSelect={goToPage}
          />
        )}
      <div className="relative min-h-0 min-w-0 flex-1">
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
        <div
          ref={setScrollRoot}
          data-page-count={pageCount}
          data-testid="pdf-scroller"
          data-zoom={Math.round((zoom / fitWidthZoom) * 100) / 100}
          className="relative h-full w-full overflow-auto"
          style={{ padding: PDF_VIEWER_PADDING }}
        >
          {/* min-w-max lets a page wider than the window scroll sideways from its left edge */}
          <div className="flex min-w-max flex-col">
            {pdf &&
              firstPageSize &&
              Array.from({ length: pdf.numPages }, (_, index) => (
                <PdfPage
                  key={index + 1}
                  pdf={pdf}
                  pageNumber={index + 1}
                  pageCount={pdf.numPages}
                  fileName={fileName}
                  zoom={zoom}
                  renderZoom={renderZoom}
                  rotation={rotation}
                  fallbackSize={firstPageSize}
                  scrollRoot={scrollRoot}
                  registerElement={registerElement}
                  onGoToPage={goToPage}
                />
              ))}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
