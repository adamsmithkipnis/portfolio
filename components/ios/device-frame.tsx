"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { blockPinchGesture } from "@/lib/ios/zoom-guard";

/**
 * Hand-seeded metrics for the simulated screen. Colours, type and control
 * sizes come from the extracted iOS tokens (design-tokens/README.md); these
 * are the things UIKit does not report. None is a measured iOS value.
 *
 * The chin is the one that real devices have confirmed: at 56px the simulated
 * home indicator stays clear of the system's own bottom-edge gesture on iPad
 * Safari and on Android with gesture navigation (docs/ios-shell.md).
 */
export const IOS_FRAME = {
  maxWidthPx: 430,
  /** The frame needs this much room beside it before it gets its own back swipe. */
  edgeBackMinGutterPx: 40,
  // The real status bar area is 62pt on the phone the references came from; the
  // simulated screen is shorter than that phone, so it gets a little less.
  safeTop: "54px",
  safeBottom: "28px",
} as const;

interface DeviceFrameProps {
  children: ReactNode;
  /** Reports whether the frame sits far enough inside the glass to own a back swipe. */
  onGutterChange: (hasGutter: boolean) => void;
}

/**
 * The device within the device: the simulated screen, inset from the real one
 * so that none of its edges is a physical edge. Touches in the bezel and at the
 * bottom of the chin belong to the visitor's own OS and browser.
 */
export function DeviceFrame({ children, onGutterChange }: DeviceFrameProps) {
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => blockPinchGesture(document), []);

  useEffect(() => {
    const measure = () => {
      const left = frame.current?.getBoundingClientRect().left ?? 0;
      onGutterChange(left > IOS_FRAME.edgeBackMinGutterPx);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [onGutterChange]);

  return (
    <div
      data-shell="ios"
      className="fixed inset-0 bg-black px-2 pb-14 pt-2"
      // pan-x pan-y rather than manipulation, which still allows pinch-zoom.
      style={{ touchAction: "pan-x pan-y", WebkitTouchCallout: "none" }}
    >
      <div
        ref={frame}
        role="main"
        className="relative mx-auto h-full overflow-hidden rounded-[2.5rem] bg-ios-system-background font-ios text-ios-label"
        style={
          {
            maxWidth: IOS_FRAME.maxWidthPx,
            "--ios-safe-top": IOS_FRAME.safeTop,
            "--ios-safe-bottom": IOS_FRAME.safeBottom,
          } as CSSProperties
        }
      >
        {children}
      </div>
      {/*
        The upper part of the chin, straight under the home indicator. The
        indicator's strip is short and the frame's round corners cut into it,
        so a swipe up often starts just below it; the shell takes those too
        (HomeIndicator fills this). The lowest part of the chin, against the
        glass edge, stays the visitor's OS's.
      */}
      <div
        data-ios-chin
        className="absolute inset-x-0 bottom-6 mx-auto h-8"
        style={{ maxWidth: IOS_FRAME.maxWidthPx }}
      />
    </div>
  );
}
