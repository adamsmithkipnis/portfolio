"use client";

import { useRef } from "react";
import { type GestureSample, resolveEdgeBack } from "@/lib/ios/gestures";

/**
 * A back swipe on the simulated screen's own left edge. Rendered only where
 * the frame sits well inside the real screen (a tablet): on a phone the frame
 * is at the glass, the visitor's real back swipe fires there, and answering it
 * here as well would go back twice.
 */
export function EdgeBack({ onBack }: { onBack: () => void }) {
  const samples = useRef<GestureSample[]>([]);
  const track = (event: React.PointerEvent) => {
    samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
  };

  return (
    <div
      aria-hidden
      data-testid="ios-edge-back"
      className="absolute bottom-0 left-0 z-40 w-5"
      style={{ top: "var(--ios-safe-top)", touchAction: "none" }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        samples.current = [];
        track(event);
      }}
      onPointerMove={(event) => event.buttons !== 0 && track(event)}
      onPointerUp={(event) => {
        track(event);
        const result = resolveEdgeBack(samples.current);
        samples.current = [];
        if (result === "back") onBack();
      }}
      onPointerCancel={() => {
        samples.current = [];
      }}
    />
  );
}
