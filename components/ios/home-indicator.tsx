"use client";

import { useEffect, useRef, useState } from "react";
import {
  type GestureSample,
  type HomeGestureResult,
  homeGestureProgress,
  isHomeGesturePaused,
  resolveHomeGesture,
} from "@/lib/ios/gestures";
import { cn } from "@/lib/utils";

interface HomeIndicatorProps {
  /** Whether the indicator has anything to act on: an app in front, or apps to switch between. */
  active: boolean;
  overWallpaper: boolean;
  /** 0 at rest to 1 at the top of the screen, while a drag is in progress. */
  onProgress: (progress: number) => void;
  onResult: (result: HomeGestureResult) => void;
}

/**
 * The simulated home indicator and the strip around it that the shell owns.
 * It sits well above the real bottom edge (see DeviceFrame), so a swipe that
 * starts here is ours and one from the glass edge is still the visitor's OS's.
 */
export function HomeIndicator({ active, overWallpaper, onProgress, onResult }: HomeIndicatorProps) {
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

  const reset = () => {
    samples.current = [];
    setDragging(false);
    setPaused(false);
    onProgress(0);
  };

  const track = (event: React.PointerEvent) => {
    samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
  };

  return (
    <div
      role="button"
      tabIndex={active ? 0 : -1}
      aria-label="Home indicator"
      data-testid="ios-home-indicator"
      // The blend sits on this element, not the bar: it has a z-index, so it is
      // the stacking context that meets the app underneath.
      className={cn(
        "absolute inset-x-0 bottom-0 z-40 flex select-none items-center justify-center outline-none",
        !overWallpaper && "mix-blend-difference"
      )}
      style={{ height: "var(--ios-safe-bottom)", touchAction: "none" }}
      onKeyDown={(event) => {
        // Enter is the flick (Home); Space is the tap (App Switcher).
        if (active && event.key === "Enter") onResult("home");
        if (active && event.key === " ") onResult("tap");
      }}
      onPointerDown={(event) => {
        if (!active) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        samples.current = [];
        track(event);
        setDragging(true);
      }}
      onPointerMove={(event) => {
        if (!dragging || event.buttons === 0) return;
        track(event);
        const height = event.currentTarget.parentElement?.clientHeight ?? window.innerHeight;
        onProgress(homeGestureProgress(samples.current, height));
      }}
      onPointerUp={(event) => {
        if (!dragging) return;
        const wasPaused = isHomeGesturePaused(samples.current, event.timeStamp);
        track(event);
        const raw = resolveHomeGesture(samples.current);
        reset();
        // Once the drag has settled into a pause, lifting cannot become a flick.
        onResult(wasPaused && raw === "home" ? "switcher" : raw);
      }}
      // The browser or OS took the touch: put everything back.
      onPointerCancel={reset}
    >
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
