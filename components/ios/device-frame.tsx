"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ARCHIVE_ROOT } from "@/lib/archive-site";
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
  /** Mirrored by `max-w-[430px]` on the frame and the chin below. */
  maxWidthPx: 430,
  /** The frame needs this much room beside it before it gets its own back swipe. */
  edgeBackMinGutterPx: 40,
  // The real status bar area is 62pt on the phone the references came from; the
  // simulated screen is shorter than that phone, so it gets a little less.
  // Set as `--ios-safe-top` / `--ios-safe-bottom` in the frame's classes, which
  // is where landscape gives them smaller values.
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
      const box = frame.current?.getBoundingClientRect();
      onGutterChange((box?.left ?? 0) > IOS_FRAME.edgeBackMinGutterPx);
      // The screen's exact size, for anything that must be laid out at it
      // without being inside it at full size (an App Switcher card). Deriving
      // it by percentages lands a fraction of a pixel off, and a framed page
      // re-flows its text for that fraction when the card opens.
      if (box && frame.current) {
        frame.current.style.setProperty("--ios-screen-width", `${box.width}px`);
        frame.current.style.setProperty("--ios-screen-height", `${box.height}px`);
      }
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
        className={cn(
          "relative mx-auto h-full overflow-hidden rounded-[2.5rem] bg-ios-system-background font-ios text-ios-label",
          "max-w-[430px] [--ios-safe-bottom:28px] [--ios-safe-top:54px]",
          // On its side the screen takes the width it is given, and the bars
          // give back what height they can: there is little of it.
          "ios-wide:max-w-none ios-wide:rounded-[2rem] ios-wide:[--ios-safe-bottom:20px] ios-wide:[--ios-safe-top:30px]",
          "ios-wide:[--ios-home-row-pitch:88px] ios-wide:[--ios-home-top:0.25rem]",
        )}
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
        className="absolute inset-x-0 bottom-6 mx-auto h-8 max-w-[430px] ios-wide:max-w-none"
      />
      {/*
        The way out, for a visitor who would sooner read the site than use a
        phone inside their phone. It is outside the simulated screen, so
        nothing in the simulation has to break character to offer it.
      */}
      <a
        href={ARCHIVE_ROOT}
        data-testid="ios-exit"
        className="absolute inset-x-0 bottom-0 flex h-6 items-center justify-center font-ios text-[11px] text-white/55 underline-offset-2 can-hover:hover:text-white can-hover:hover:underline"
      >
        View as a regular website
      </a>
    </div>
  );
}
