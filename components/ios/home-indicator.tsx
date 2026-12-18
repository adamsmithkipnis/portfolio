"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  type GestureSample,
  type HomeGestureResult,
  isHomeGesturePaused,
  resolveHomeGesture,
} from "@/lib/ios/gestures";
import { cn } from "@/lib/utils";

/** A drag from the indicator, in pixels from where it began. */
export interface HomeDrag {
  up: number;
  across: number;
  /** The simulated screen's height, which the drag is measured against. */
  height: number;
}

interface HomeIndicatorProps {
  /** Whether the indicator has anything to act on: an app in front, or apps to switch between. */
  active: boolean;
  overWallpaper: boolean;
  /** Where the finger is while a drag is in progress; null once it ends. */
  onDrag: (drag: HomeDrag | null) => void;
  onResult: (result: HomeGestureResult) => void;
}

/**
 * The simulated home indicator and the strip around it that the shell owns.
 * It sits well above the real bottom edge (see DeviceFrame), so a swipe that
 * starts here is ours and one from the glass edge is still the visitor's OS's.
 */
export function HomeIndicator({ active, overWallpaper, onDrag, onResult }: HomeIndicatorProps) {
  const samples = useRef<GestureSample[]>([]);
  const [dragging, setDragging] = useState(false);
  const [paused, setPaused] = useState(false);

  // A still finger sends no events, so a pause has to be polled for.
  useEffect(() => {
    if (!dragging) return;
    const timer = window.setInterval(() => {
      setPaused(isHomeGesturePaused(samples.current, performance.now()));
    }, 40);
    return () => window.clearInterval(timer);
  }, [dragging]);

  // The strip of chin the device frame leaves for this gesture.
  const [chin, setChin] = useState<Element | null>(null);
  useEffect(() => {
    setChin(document.querySelector("[data-ios-chin]"));
  }, []);

  const strip = useRef<HTMLDivElement>(null);

  const reset = () => {
    samples.current = [];
    setDragging(false);
    setPaused(false);
    onDrag(null);
  };

  const track = (event: React.PointerEvent) => {
    samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
  };

  // The same drag, whether it starts on the strip or in the chin under it.
  const drag = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!active) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      samples.current = [];
      track(event);
      setDragging(true);
      // Before any movement, so the shell can ready the app for it.
      onDrag({ up: 0, across: 0, height: strip.current?.parentElement?.clientHeight ?? window.innerHeight });
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      if (!dragging || event.buttons === 0) return;
      track(event);
      const height = strip.current?.parentElement?.clientHeight ?? window.innerHeight;
      const first = samples.current[0];
      onDrag({ up: Math.max(0, first.y - event.clientY), across: event.clientX - first.x, height });
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      if (!dragging) return;
      const wasPaused = isHomeGesturePaused(samples.current, event.timeStamp);
      track(event);
      const height = strip.current?.parentElement?.clientHeight ?? window.innerHeight;
      const raw = resolveHomeGesture(samples.current, height);
      const inChin = event.currentTarget !== strip.current;
      reset();
      // A touch on the bare chin is not a tap on the indicator.
      if (inChin && raw === "tap") return;
      // Once the drag has settled into a pause, lifting cannot become a flick.
      onResult(wasPaused && raw === "home" ? "switcher" : raw);
    },
    // The browser or OS took the touch: put everything back.
    onPointerCancel: reset,
  };

  return (
    <div
      ref={strip}
      role="button"
      tabIndex={active ? 0 : -1}
      aria-label="Home indicator"
      data-testid="ios-home-indicator"
      // The blend sits on this element, not the bar: it has a z-index, so it is
      // the stacking context that meets the app underneath. It is over sheets
      // (z-50) too: the indicator works whatever is presented.
      className={cn(
        "absolute inset-x-0 bottom-0 z-[60] flex select-none items-center justify-center outline-none",
        // Not while dragging: a blend has to read back everything under it on
        // every frame, and the app is leaving the bar for the wallpaper anyway.
        !overWallpaper && !dragging && "mix-blend-difference"
      )}
      style={{ height: "var(--ios-safe-bottom)", touchAction: "none" }}
      onKeyDown={(event) => {
        // Enter is the flick (Home); Space is the tap (App Switcher).
        if (active && event.key === "Enter") onResult("home");
        if (active && event.key === " ") onResult("tap");
      }}
      {...drag}
    >
      {chin
        ? createPortal(
            <div
              aria-hidden
              data-testid="ios-home-chin"
              className="h-full w-full"
              style={{ touchAction: "none" }}
              // A portal's events bubble to the strip: each drag is handled once.
              onPointerDown={(event) => {
                event.stopPropagation();
                drag.onPointerDown(event);
              }}
              onPointerMove={(event) => {
                event.stopPropagation();
                drag.onPointerMove(event);
              }}
              onPointerUp={(event) => {
                event.stopPropagation();
                drag.onPointerUp(event);
              }}
              onPointerCancel={(event) => {
                event.stopPropagation();
                reset();
              }}
            />,
            chin
          )
        : null}
      <div
        className={cn(
          "h-[5px] w-32 rounded-full transition-transform",
          // Over an app the wrapper blends by difference, so white becomes the
          // inverse of what is under it: dark on a page, light on a canvas.
          "bg-white",
          paused && "scale-x-110"
        )}
      />
    </div>
  );
}
