"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { getPdfLinkTarget } from "@/lib/pdf-links";

// pdf.js draws each page as a bitmap. These layers sit on top of it: the page's
// real text, transparent, for selecting, copying, finding, and screen readers;
// and the links embedded in the PDF. Styles are `.pdf-text-layer` in globals.css.

interface PdfLink {
  key: string;
  href: string | null;
  pageNumber: number | null;
  label: string;
  newTab: boolean;
  style: { left: string; top: string; width: string; height: string };
}

// The layers are laid out once on the unturned page and rotated as a whole
const ROTATION_TRANSFORMS: Record<number, string | undefined> = {
  90: "rotate(90deg) translateY(-100%)",
  180: "rotate(180deg) translate(-100%, -100%)",
  270: "rotate(270deg) translateX(-100%)",
};

async function getDestinationPage(pdf: PDFDocumentProxy, dest: unknown): Promise<number | null> {
  try {
    const explicit = typeof dest === "string" ? await pdf.getDestination(dest) : dest;
    const target = Array.isArray(explicit) ? explicit[0] : null;
    if (typeof target === "number") return target + 1;
    if (target && typeof target === "object") return (await pdf.getPageIndex(target)) + 1;
  } catch {
    // A link to a destination the document doesn't define goes nowhere
  }
  return null;
}

interface PdfPageLayersProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  /** CSS pixels per PDF unit at the current zoom. */
  scale: number;
  rotation: number;
  onGoToPage: (pageNumber: number) => void;
  onHasTextChange: (hasText: boolean) => void;
}

export function PdfPageLayers({
  pdf,
  pageNumber,
  scale,
  rotation,
  onGoToPage,
  onHasTextChange,
}: PdfPageLayersProps) {
  const textRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<{ width: number; height: number; rotate: number } | null>(null);
  const [links, setLinks] = useState<PdfLink[]>([]);

  useEffect(() => {
    const container = textRef.current;
    if (!container) return;
    let cancelled = false;
    let textLayer: { cancel: () => void } | null = null;

    (async () => {
      try {
        const [{ TextLayer }, pdfPage] = await Promise.all([
          import("pdfjs-dist"),
          pdf.getPage(pageNumber),
        ]);
        const [textContent, annotations] = await Promise.all([
          pdfPage.getTextContent(),
          pdfPage.getAnnotations(),
        ]);
        if (cancelled) return;

        const viewport = pdfPage.getViewport({ scale: 1, rotation: 0 });
        setPage({ width: viewport.width, height: viewport.height, rotate: pdfPage.rotate });

        const resolved = await Promise.all(
          annotations
            .filter((annotation) => annotation.subtype === "Link")
            .map(async (annotation, index): Promise<PdfLink | null> => {
              const external = getPdfLinkTarget(annotation.url);
              const target =
                external || !annotation.dest ? null : await getDestinationPage(pdf, annotation.dest);
              if (!external && target === null) return null;

              const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(annotation.rect);
              return {
                key: `${annotation.id ?? "link"}-${index}`,
                href: external?.href ?? null,
                pageNumber: target,
                label: external?.label ?? `Go to page ${target}`,
                newTab: external?.newTab ?? false,
                style: {
                  left: `${(Math.min(x1, x2) / viewport.width) * 100}%`,
                  top: `${(Math.min(y1, y2) / viewport.height) * 100}%`,
                  width: `${(Math.abs(x2 - x1) / viewport.width) * 100}%`,
                  height: `${(Math.abs(y2 - y1) / viewport.height) * 100}%`,
                },
              };
            })
        );
        if (cancelled) return;
        setLinks(resolved.filter((link): link is PdfLink => link !== null));

        const layer = new TextLayer({ textContentSource: textContent, container, viewport });
        textLayer = layer;
        await layer.render();
        if (cancelled) return;

        const end = document.createElement("div");
        end.className = "pdf-text-end";
        container.append(end);
        onHasTextChange(layer.textContentItemsStr.some((text) => text.trim() !== ""));
      } catch (error) {
        // The page is still readable as a picture without its layers
        if (!cancelled) console.error("Preview could not read a PDF page's text", error);
      }
    })();

    return () => {
      cancelled = true;
      textLayer?.cancel();
      container.replaceChildren();
      setLinks([]);
      onHasTextChange(false);
    };
  }, [pdf, pageNumber, onHasTextChange]);

  const totalRotation = ((((page?.rotate ?? 0) + rotation) % 360) + 360) % 360;

  return (
    <div
      className="absolute left-0 top-0 origin-top-left"
      style={
        {
          "--scale-factor": scale,
          width: page ? page.width * scale : 0,
          height: page ? page.height * scale : 0,
          transform: ROTATION_TRANSFORMS[totalRotation],
        } as React.CSSProperties
      }
    >
      <div ref={textRef} className="pdf-text-layer" />
      {links.map((link) => {
        const linkProps = {
          "aria-label": link.label,
          title: link.label,
          className:
            "absolute z-[2] block cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          style: link.style,
        };
        return link.href ? (
          <a
            key={link.key}
            {...linkProps}
            href={link.href}
            draggable={false}
            {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          />
        ) : (
          <button
            key={link.key}
            {...linkProps}
            type="button"
            onClick={() => link.pageNumber !== null && onGoToPage(link.pageNumber)}
          />
        );
      })}
    </div>
  );
}

/**
 * Keeps a text selection steady while dragging across the gaps between lines.
 *
 * Text spans are absolutely positioned, so a pointer over blank page would make
 * the browser extend the selection to the end of the page. As in pdf.js's own
 * viewer, an unselectable filler is kept in the DOM next to the moving end of
 * the selection, so blank space resolves to where the selection already is.
 */
export function usePdfTextSelection(scrollRoot: HTMLElement | null) {
  useEffect(() => {
    if (!scrollRoot) return;
    let selecting = false;
    let previous: Range | null = null;

    const getLayers = () => scrollRoot.querySelectorAll<HTMLElement>(".pdf-text-layer");

    const start = (event: PointerEvent) => {
      if (event.button !== 0 || !(event.target as Element).closest(".pdf-text-layer")) return;
      selecting = true;
      previous = null;
      getLayers().forEach((layer) => layer.classList.add("selecting"));
    };

    const stop = () => {
      if (!selecting) return;
      selecting = false;
      previous = null;
      getLayers().forEach((layer) => {
        layer.classList.remove("selecting");
        const end = layer.querySelector(".pdf-text-end");
        if (end) layer.append(end);
      });
    };

    const follow = () => {
      const selection = document.getSelection();
      if (!selecting || !selection || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      const movingStart =
        previous !== null &&
        (range.compareBoundaryPoints(Range.END_TO_END, previous) === 0 ||
          range.compareBoundaryPoints(Range.START_TO_END, previous) === 0);
      previous = range.cloneRange();

      const container = movingStart ? range.startContainer : range.endContainer;
      const anchor = container instanceof Element ? container : container.parentElement;
      const layer = anchor?.parentElement?.closest<HTMLElement>(".pdf-text-layer");
      const end = layer?.querySelector(".pdf-text-end");
      if (!anchor || !end || anchor === end || !scrollRoot.contains(anchor)) return;
      anchor.parentElement?.insertBefore(end, movingStart ? anchor : anchor.nextSibling);
    };

    scrollRoot.addEventListener("pointerdown", start);
    document.addEventListener("pointerup", stop);
    document.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    document.addEventListener("selectionchange", follow);
    return () => {
      scrollRoot.removeEventListener("pointerdown", start);
      document.removeEventListener("pointerup", stop);
      document.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
      document.removeEventListener("selectionchange", follow);
    };
  }, [scrollRoot]);
}
