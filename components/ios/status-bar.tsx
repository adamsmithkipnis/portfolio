"use client";

import { useEffect, useState } from "react";
import { getDelayUntilNextClockRefresh } from "@/lib/menu-bar-clock";
import { cn } from "@/lib/utils";

const MINUTE_MS = 60_000;

function formatTime(date: Date) {
  // iOS shows the hour and minute alone, without AM or PM.
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
    .format(date)
    .replace(/\s?[AP]M$/i, "");
}

/** Four solid bars, as iOS draws mobile signal. */
function SignalGlyph() {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor" aria-hidden>
      <rect x="0" y="8" width="3" height="4" rx="1" />
      <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
      <rect x="10" y="3" width="3" height="9" rx="1" />
      <rect x="15" y="0" width="3" height="12" rx="1" />
    </svg>
  );
}

function WifiGlyph() {
  return (
    <svg width="17" height="12" viewBox="0 0 17 12" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden>
      <path d="M1.2 4.3a10.4 10.4 0 0 1 14.6 0" strokeWidth="2.1" />
      <path d="M3.9 7a6.6 6.6 0 0 1 9.2 0" strokeWidth="2.1" />
      <circle cx="8.5" cy="10.2" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** The battery as a filled pill with its terminal. */
function BatteryGlyph() {
  return (
    <svg width="27" height="13" viewBox="0 0 27 13" fill="currentColor" aria-hidden>
      <rect x="0" y="0" width="24" height="13" rx="4.2" />
      <rect x="25" y="4.2" width="2" height="4.6" rx="1" opacity="0.5" />
    </svg>
  );
}

interface StatusBarProps {
  overWallpaper: boolean;
  /**
   * The app this one was opened from. iOS shows its name under the clock as a
   * way back; here it is that, and the tap equivalent of going back.
   */
  returnTo?: { name: string; onReturn: () => void } | null;
}

/**
 * The simulated status bar: clock, signal, Wi-Fi and battery. The pull-down
 * panels it will open (Notification Center, Control Center) arrive later.
 */
export function StatusBar({ overWallpaper, returnTo = null }: StatusBarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: number;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, getDelayUntilNextClockRefresh(Date.now(), MINUTE_MS));
    };
    timer = window.setTimeout(tick, getDelayUntilNextClockRefresh(Date.now(), MINUTE_MS));
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 z-30 flex select-none items-center justify-between px-11 font-ios",
        overWallpaper ? "text-white" : "text-ios-label"
      )}
      style={{ height: "var(--ios-safe-top)" }}
    >
      <span className="flex flex-col items-center leading-none">
        <span className="text-ios-headline leading-none">{formatTime(now)}</span>
        {returnTo ? (
          <button
            type="button"
            data-testid="ios-return-to"
            className="pointer-events-auto -mx-3 -mb-2 px-3 pb-2 pt-1 text-[11px] font-semibold leading-none"
            onClick={returnTo.onReturn}
          >
            ◀ {returnTo.name}
          </button>
        ) : null}
      </span>
      <span className="flex items-center gap-1.5" aria-hidden>
        <SignalGlyph />
        <WifiGlyph />
        <BatteryGlyph />
      </span>
    </div>
  );
}
