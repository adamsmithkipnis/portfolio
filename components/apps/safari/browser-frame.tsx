"use client";

import { useEffect, useRef, type WheelEvent } from "react";
import { archivePathFor } from "@/lib/archive-site";
import { lockFramedZoom } from "@/lib/ios/zoom-guard";
import { pinViewportUnits } from "@/lib/framed-viewport-units.mjs";

interface BrowserFrameProps {
  /** Path to display. Changing it navigates the frame. */
  src: string;
  /** Called with the path the frame actually settled on, after each load. */
  onNavigate: (path: string) => void;
  /**
   * Keep the framed page at 1×. For the iOS shell, where a zoom would scale
   * the whole simulated phone and not just the page.
   */
  lockZoom?: boolean;
  /**
   * A picture of this page at this width, taken ahead of time, or null. The
   * iOS shell shows it in place of the live frame while it drags the app
   * (`[data-ios-moving]` in globals.css), when the page is scrolled to its top.
   */
  still?: (path: string, width: number) => string | null;
  /** With `still`: what a `vh` is worth on the framed page, as it was on the pictures. */
  stillPxPerVh?: number;
  /**
   * Take over links between archived pages, so the frame never adds to the
   * browser's history. Left alone, each page the frame loads is an entry of
   * its own in the tab's history, in among whatever its owner pushed, and one
   * Back can undo a page here and a screen there. With this set, a tap on such
   * a link is reported (inside the tap) and not followed; the owner answers by
   * changing `src`, which then replaces the page in place.
   */
  onLinkClick?: (path: string) => void;
}

/**
 * The framed archive.
 *
 * Framed rather than composed as components so the archived site's palette and
 * type cannot mix with the macOS tokens in either direction. It is same-origin,
 * so unlike the live Squarespace site — which sends X-Frame-Options: SAMEORIGIN
 * — there is nothing to work around, and we can read back where the frame went.
 *
 * The sandbox is here for one thing: without allow-top-navigation, the frame
 * cannot navigate the whole desktop away. It is not a security boundary —
 * allow-same-origin and allow-scripts together let same-origin content out of
 * it — but both are needed, the former to read the current path and the latter
 * for the YouTube embeds, which inherit these flags. Storage access on user
 * activation is granted for the same reason: the player asks for it on play.
 */
export function BrowserFrame({ src, onNavigate, lockZoom = false, onLinkClick, still, stillPxPerVh }: BrowserFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  const stillRef = useRef<HTMLImageElement>(null);

  // The picture is marked ready only while it is exactly what the frame
  // shows: this page, this width, loaded, and scrolled to the top. All by
  // hand on the element, so nothing renders as the page scrolls.
  useEffect(() => {
    const frame = ref.current;
    const picture = stillRef.current;
    if (!still || !frame || !picture) return;
    let framed: Window | null = null;
    const update = () => {
      try {
        const page = frame.contentWindow;
        const source = page ? still(page.location.pathname, frame.clientWidth) : null;
        if (!page || !source) {
          picture.dataset.iosStill = "";
          return;
        }
        if (picture.getAttribute("src") !== source) {
          picture.dataset.iosStill = "";
          picture.src = source;
          picture.decode().then(update, () => {});
          return;
        }
        const atTop = page.scrollY <= 1 && page.scrollX === 0;
        picture.dataset.iosStill = atTop && picture.complete && picture.naturalWidth > 0 ? "ready" : "";
      } catch {
        // A cross-origin document would throw; the live frame stays.
        picture.dataset.iosStill = "";
      }
    };
    const attach = () => {
      framed?.removeEventListener("scroll", update);
      framed = frame.contentWindow;
      try {
        if (stillPxPerVh && frame.contentDocument) pinViewportUnits(frame.contentDocument, stillPxPerVh);
      } catch {
        // Cross-origin content would throw. Nothing here should be.
      }
      framed?.addEventListener("scroll", update, { passive: true });
      update();
    };
    attach();
    frame.addEventListener("load", attach);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(frame);
    return () => {
      frame.removeEventListener("load", attach);
      observer?.disconnect();
      try {
        framed?.removeEventListener("scroll", update);
      } catch {
        // The document it was listening to is gone.
      }
    };
  }, [still, stillPxPerVh]);
  // The frame is uncontrolled after mount. Rendering src={src} made React
  // rewrite the attribute whenever history changed, and assigning an iframe
  // src navigates even when the value is identical — so every link click
  // loaded the page once for the click and again for the history entry it
  // produced. Holding the mount value still keeps React off the attribute.
  const wrapperRef = useRef<HTMLDivElement>(null);
  const initialSrc = useRef(src);
  // Where the frame actually is, per its own load event, which is the only
  // thing that can tell a page we asked for from a page a link went to.
  const loadedPath = useRef(src);
  const ownsHistory = Boolean(onLinkClick);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const report = () => {
      try {
        const path = frame.contentWindow?.location.pathname;
        if (path) {
          loadedPath.current = path;
          onNavigate(path);
        }
      } catch {
        // A cross-origin document would throw. Nothing here should be, but a
        // stray navigation should not take the app down with it.
      }
    };
    frame.addEventListener("load", report);
    return () => frame.removeEventListener("load", report);
  }, [onNavigate]);

  // Each page the frame loads is a new document, so the lock is applied again
  // on every load, and once now in case the first page is already there.
  useEffect(() => {
    const frame = ref.current;
    if (!frame || !lockZoom) return;
    let unlock: (() => void) | undefined;
    const lock = () => {
      unlock?.();
      unlock = undefined;
      try {
        const framed = frame.contentDocument;
        if (framed) unlock = lockFramedZoom(framed);
      } catch {
        // Cross-origin content would throw. Nothing here should be.
      }
    };
    lock();
    frame.addEventListener("load", lock);
    return () => {
      frame.removeEventListener("load", lock);
      try {
        unlock?.();
      } catch {
        // The document it was applied to is gone.
      }
    };
  }, [lockZoom]);

  // Drive the frame only towards a page it is not already showing. A path that
  // matches came from the frame itself — the toolbar catching up with a link
  // click — and re-asserting it would just reload what is on screen.
  useEffect(() => {
    const frame = ref.current;
    if (!frame || src === loadedPath.current) return;
    loadedPath.current = src;
    if (ownsHistory) {
      try {
        frame.contentWindow?.location.replace(src);
        return;
      } catch {
        // Fall through to an ordinary navigation.
      }
    }
    frame.src = src;
  }, [src, ownsHistory]);

  const linkClick = useRef(onLinkClick);
  useEffect(() => {
    linkClick.current = onLinkClick;
  }, [onLinkClick]);

  // Each loaded page is a new document, so the listener is attached per load.
  useEffect(() => {
    const frame = ref.current;
    if (!frame || !ownsHistory) return;
    let detach: (() => void) | undefined;
    const attach = () => {
      detach?.();
      detach = undefined;
      try {
        const framed = frame.contentDocument;
        const location = frame.contentWindow?.location;
        if (!framed || !location) return;
        const onClick = (event: MouseEvent) => {
          if (event.defaultPrevented || event.button !== 0) return;
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
          if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
          const url = new URL(anchor.href, location.href);
          // Only another archived page. Off-site links and jumps within this
          // page keep doing what they do.
          if (url.origin !== location.origin || url.search) return;
          if (url.pathname === location.pathname) return;
          const path = archivePathFor(url.pathname);
          if (!path) return;
          event.preventDefault();
          linkClick.current?.(path);
        };
        framed.addEventListener("click", onClick);
        detach = () => framed.removeEventListener("click", onClick);
      } catch {
        // Cross-origin content would throw. Nothing here should be.
      }
    };
    attach();
    frame.addEventListener("load", attach);
    return () => {
      frame.removeEventListener("load", attach);
      try {
        detach?.();
      } catch {
        // The document it was attached to is gone.
      }
    };
  }, [ownsHistory]);

  // After the window is resized by hand, the frame's size is rewritten
  // imperatively and then again by React, and the shell makes the frame inert
  // for the length of the gesture and interactive again afterwards. Chrome can
  // be left with a stale scroller or hit-test target that ignores the wheel
  // until the frame is clicked. So once the size settles, and again just after
  // any release (the frame turns interactive then, without a size change), tell
  // the page it was resized and round-trip its scroll position by a pixel so
  // the scroller is re-attached. Both writes happen in one task: nothing paints.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    let raf: number | null = null;
    const nudge = () => {
      raf = null;
      try {
        const win = ref.current?.contentWindow;
        if (!win) return;
        win.dispatchEvent(new Event("resize"));
        const { scrollX, scrollY } = win;
        win.scrollTo(scrollX, scrollY + 1);
        win.scrollTo(scrollX, scrollY);
      } catch {
        // Cross-origin content would throw; nothing here should be.
      }
    };
    const schedule = () => {
      if (raf !== null) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(nudge);
      });
    };
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(wrapper);
    window.addEventListener("mouseup", schedule, true);
    window.addEventListener("pointerup", schedule, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("mouseup", schedule, true);
      window.removeEventListener("pointerup", schedule, true);
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, []);

  // While the window is in the background, the shell makes the frame inert so
  // the first click lands on the window and brings it forward (see the iframe
  // rule in `components/desktop/window.tsx`). That also stops wheel events
  // reaching the page, so the site could not be scrolled until it was clicked.
  // macOS scrolls whatever window is under the cursor, focused or not — so
  // hand the wheel through. An inert frame lets the event fall onto this
  // wrapper; an interactive one swallows it first, so this never double-scrolls.
  const forwardWheel = (event: WheelEvent<HTMLDivElement>) => {
    const target = ref.current?.contentWindow;
    if (!target) return;
    const unit = wheelDeltaUnit(event.deltaMode, target);
    try {
      target.scrollBy(event.deltaX * unit, event.deltaY * unit);
    } catch {
      // Cross-origin content would throw. Nothing here should be, but a
      // stray navigation should not take the app down with it.
    }
  };

  return (
    // The frame stays a flex child rather than being absolutely positioned:
    // Chrome loses track of an absolutely positioned frame's scroller when its
    // containing block is resized by hand, and the page stops responding to
    // the wheel until the next layout change. As a flex child it survives.
    <div ref={wrapperRef} className="relative isolate flex flex-1 min-h-0 flex-col" onWheel={forwardWheel}>
      {still ? (
        // Under the frame, which covers it, until the shell hides the frame.
        // eslint-disable-next-line @next/next/no-img-element -- the source is set by hand, once it is known
        <img ref={stillRef} alt="" aria-hidden data-ios-still="" className="absolute inset-x-0 top-0 -z-10 w-full" />
      ) : null}
      <iframe
        ref={ref}
        src={initialSrc.current}
        title="smithkipnis.com"
        // The shell makes embeds inert during a drag or resize and while the
        // window is in the background. Flipping this frame's own pointer-events
        // left Chrome with a stale wheel target after a resize, so scrolling
        // died until a few clicks forced a fresh hit test. The shield below
        // does the blocking instead; the frame itself is never toggled.
        className="flex-1 w-full border-0 bg-background !pointer-events-auto"
        sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox allow-presentation allow-storage-access-by-user-activation"
      />
      <div
        aria-hidden
        className="absolute inset-0 hidden group-data-[interacting=true]/window:block group-data-[focused=false]/window:block"
      />
    </div>
  );
}

/** Pixels per unit of wheel delta: trackpads and most mice report pixels, some mice lines. */
function wheelDeltaUnit(deltaMode: number, frame: Window): number {
  if (deltaMode === 1) return 16; // DOM_DELTA_LINE
  if (deltaMode === 2) return frame.innerHeight; // DOM_DELTA_PAGE
  return 1; // DOM_DELTA_PIXEL
}
