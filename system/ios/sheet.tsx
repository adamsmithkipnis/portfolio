"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { NavigationBar } from "./navigation-bar";

interface SheetProps {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
  /** Label for the dismiss button; iOS uses "Done" for viewers. */
  dismissLabel?: string;
  /**
   * How far below the top of its container the sheet stops. A sheet presented
   * over the whole screen passes the status bar's height; one inside an app is
   * already below the status bar.
   */
  topInset?: string;
  /** A control for the navigation bar's leading side, such as a download link. */
  leading?: ReactNode;
}

/**
 * A sheet opened on `pointerup` (a Home Screen icon) is on screen before that
 * tap's click arrives, and it is still sliding up, so the click lands on the
 * backdrop. A dismiss this soon after opening is that click, not a tap.
 */
const OPENING_TAP_MS = 350;

/**
 * A full-height iOS sheet. It covers its nearest positioned ancestor: an
 * app's own root for a sheet the app presents, the simulated screen for one
 * the shell presents.
 */
export function Sheet({ title, onDismiss, children, dismissLabel = "Done", topInset = "0.75rem", leading }: SheetProps) {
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
    <div className="absolute inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/40 duration-200 animate-in fade-in"
        onClick={(event) => {
          if (openedAt.current === null || event.timeStamp - openedAt.current < OPENING_TAP_MS) return;
          onDismiss();
        }}
      />
      <div
        data-ios-level="elevated"
        className="relative flex min-h-0 flex-col overflow-hidden rounded-t-[2rem] bg-ios-system-background font-ios text-ios-label duration-300 animate-in slide-in-from-bottom"
        style={{ height: `calc(100% - ${topInset})` }}
      >
        <NavigationBar
          title={title}
          className="border-b border-ios-separator"
          leading={leading}
          trailing={
            <button type="button" className="h-11 px-2 text-ios-headline text-ios-system-blue" onClick={onDismiss}>
              {dismissLabel}
            </button>
          }
        />
        <div className="relative min-h-0 flex-1 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
