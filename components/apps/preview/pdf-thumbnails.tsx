"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "@/lib/utils";

const THUMBNAIL_WIDTH = 96;
const MAX_PIXEL_RATIO = 2;

interface PageSize {
  width: number;
  height: number;
}

interface PdfThumbnailProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  rotation: number;
  isCurrent: boolean;
  /** Unrotated size to hold in the layout until this page's own is known. */
  fallbackSize: PageSize;
  scrollRoot: HTMLElement | null;
  onSelect: (pageNumber: number) => void;
}

function PdfThumbnail({
  pdf,
  pageNumber,
  rotation,
  isCurrent,
  fallbackSize,
  scrollRoot,
  onSelect,
}: PdfThumbnailProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<PageSize | null>(null);
  const [isNear, setIsNear] = useState(pageNumber === 1);

  // Only draw thumbnails on or near the screen
  useEffect(() => {
    const element = buttonRef.current;
    if (!element || !scrollRoot) return;
    const observer = new IntersectionObserver(([entry]) => setIsNear(entry.isIntersecting), {
      root: scrollRoot,
      rootMargin: "100% 0px",
    });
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
        const unrotated = page.getViewport({ scale: 1, rotation: page.rotate });
        setSize({ width: unrotated.width, height: unrotated.height });

        const base = page.getViewport({ scale: 1, rotation: pageRotation });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        const viewport = page.getViewport({
          scale: (THUMBNAIL_WIDTH * pixelRatio) / base.width,
          rotation: pageRotation,
        });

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
        const superseded = error instanceof Error && error.name === "RenderingCancelledException";
        if (!cancelled && !superseded) console.error("Preview could not draw a PDF thumbnail", error);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, rotation, isNear]);

  // Keep the current page's thumbnail in view as the document scrolls. Done by
  // hand because scrollIntoView would also scroll the desktop behind the window.
  useEffect(() => {
    const element = buttonRef.current;
    if (!isCurrent || !element || !scrollRoot) return;
    const top = element.offsetTop;
    const bottom = top + element.offsetHeight;
    if (top < scrollRoot.scrollTop) {
      scrollRoot.scrollTop = top - 8;
    } else if (bottom > scrollRoot.scrollTop + scrollRoot.clientHeight) {
      scrollRoot.scrollTop = bottom - scrollRoot.clientHeight + 8;
    }
  }, [isCurrent, scrollRoot]);

  const unrotated = size ?? fallbackSize;
  const turned = rotation % 180 !== 0;
  const aspect = turned ? unrotated.width / unrotated.height : unrotated.height / unrotated.width;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => onSelect(pageNumber)}
      aria-label={`Page ${pageNumber}`}
      aria-current={isCurrent ? "page" : undefined}
      className={cn(
        "flex flex-col items-center gap-1.5 rounded-lg px-3 pb-1.5 pt-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isCurrent && "bg-blue-500"
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block bg-white shadow-sm ring-1 ring-black/10"
        style={{ width: THUMBNAIL_WIDTH, height: Math.round(THUMBNAIL_WIDTH * aspect) }}
      />
      <span
        className={cn(
          "text-[11px] tabular-nums leading-none",
          isCurrent ? "text-white" : "text-zinc-500 dark:text-zinc-400"
        )}
      >
        {pageNumber}
      </span>
    </button>
  );
}

interface PdfThumbnailsProps {
  pdf: PDFDocumentProxy;
  currentPage: number;
  rotation: number;
  fallbackSize: PageSize;
  onSelect: (pageNumber: number) => void;
}

/** Preview's sidebar: one thumbnail per page, with the current page marked. */
export function PdfThumbnails({ pdf, currentPage, rotation, fallbackSize, onSelect }: PdfThumbnailsProps) {
  const [scrollRoot, setScrollRoot] = useState<HTMLElement | null>(null);

  return (
    <nav
      ref={setScrollRoot}
      aria-label="Page thumbnails"
      className="relative flex h-full w-[148px] shrink-0 select-none flex-col items-center gap-1 overflow-y-auto border-r border-zinc-300 bg-zinc-200/70 py-2 dark:border-zinc-700 dark:bg-zinc-800/70"
    >
      {Array.from({ length: pdf.numPages }, (_, index) => (
        <PdfThumbnail
          key={index + 1}
          pdf={pdf}
          pageNumber={index + 1}
          rotation={rotation}
          isCurrent={currentPage === index + 1}
          fallbackSize={fallbackSize}
          scrollRoot={scrollRoot}
          onSelect={onSelect}
        />
      ))}
    </nav>
  );
}
