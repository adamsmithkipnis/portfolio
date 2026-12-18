"use client";

import { useEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SystemPanelProps {
  /** The panel's name, for assistive technology and its dismiss target. */
  name: string;
  testId: string;
  onDismiss: () => void;
  children: ReactNode;
  /** The entrance direction, as a tailwindcss-animate slide class. */
  className?: string;
  /** What lies behind the content; the default blurs and dims the screen under it. */
  backdrop?: ReactNode;
  /** Gesture handlers and the like for the panel's root. */
  rootProps?: HTMLAttributes<HTMLDivElement>;
}

/**
 * The tap that opens a panel acts on its pointerup; the click that follows
 * lands on whatever is under the finger by then, which can be the new panel's
 * empty space. A dismiss this soon after opening is that click, not a tap.
 */
const OPENING_TAP_MS = 350;

/**
 * The layer a system panel (Control Center, Notification Center, Today View)
 * is drawn on: over the app or Home Screen, under the status bar and the home
 * indicator, which stay live. A tap on empty space dismisses it, as does
 * Escape; the shell also dismisses it from the home indicator and from Back.
 */
export function SystemPanel({ name, testId, onDismiss, children, className, backdrop, rootProps }: SystemPanelProps) {
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={name}
      data-testid={testId}
      className="absolute inset-0 z-20 overflow-hidden font-ios text-white"
      {...rootProps}
    >
      {/*
        No stronger than `xl`: at 40px Chromium left parts of the screen sharp
        under the dim (seen in the phone profile this was tested in).
      */}
      {backdrop ?? <div className="absolute inset-0 bg-black/40 backdrop-blur-xl duration-200 animate-in fade-in" />}
      <button
        type="button"
        aria-label={`Close ${name}`}
        data-testid={`${testId}-dismiss`}
        className="absolute inset-0 h-full w-full cursor-default"
        onClick={(event) => {
          if (openedAt.current === null || event.timeStamp - openedAt.current < OPENING_TAP_MS) return;
          onDismiss();
        }}
      />
      {/*
        The content takes taps only where it has something to tap. On its side
        the screen is shorter than any panel, so there the panel scrolls.
      */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 duration-300 animate-in fade-in [&>*]:pointer-events-auto ios-wide:overflow-y-auto ios-wide:pb-12",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
