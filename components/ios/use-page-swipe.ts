"use client";

import { useRef } from "react";
import { type GestureSample, type PageSwipeResult, resolvePageSwipe } from "@/lib/ios/gestures";

/**
 * Sideways swipes on a Home Screen page, as handlers for the page's root.
 * The root needs `touch-action: none` (or `pan-y`), or the browser takes the
 * drag for a pan and cancels it.
 *
 * Nothing is captured, so taps still reach the icons and widgets inside; the
 * click that some browsers send after a recognised swipe is swallowed.
 */
export function usePageSwipe(onSwipe: (result: Exclude<PageSwipeResult, "cancel">) => void) {
  const samples = useRef<GestureSample[]>([]);
  const swallowClick = useRef(false);

  return {
    onPointerDown: (event: React.PointerEvent) => {
      swallowClick.current = false;
      samples.current = [{ x: event.clientX, y: event.clientY, t: event.timeStamp }];
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (samples.current.length === 0 || event.buttons === 0) return;
      samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
    },
    onPointerUp: (event: React.PointerEvent) => {
      if (samples.current.length === 0) return;
      samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
      const result = resolvePageSwipe(samples.current);
      samples.current = [];
      if (result === "cancel") return;
      swallowClick.current = true;
      onSwipe(result);
    },
    onPointerCancel: () => {
      samples.current = [];
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (!swallowClick.current) return;
      swallowClick.current = false;
      event.stopPropagation();
      event.preventDefault();
    },
  };
}
