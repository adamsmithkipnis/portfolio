"use client";

import { useRef } from "react";
import { type GestureSample, type TopEdgeTarget, GESTURE_TUNING, resolvePullDown } from "@/lib/ios/gestures";
import { useSystemSettings } from "@/lib/system-settings-context";
import { cn } from "@/lib/utils";
import { formatClockTime, useClock } from "./use-clock";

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

/** Airplane Mode: the aeroplane stands where the signal bars were. */
function AirplaneGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden data-testid="ios-status-airplane">
      <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5Z" />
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
  /** The app in front is light in both appearances: black glyphs. */
  overLight?: boolean;
  /**
   * The app this one was opened from. iOS shows its name under the clock as a
   * way back; here it is that, and the tap equivalent of going back.
   */
  returnTo?: { name: string; onReturn: () => void } | null;
  /**
   * Open a system panel, or null while none can open. The clock's side of the
   * bar is Notification Center and the status icons' corner is Control Center,
   * by a pull down or a tap.
   */
  onOpenPanel: ((panel: TopEdgeTarget) => void) | null;
}

const DUPLICATE_OPEN_MS = 700;

const PANEL_NAMES: Record<TopEdgeTarget, string> = {
  "notification-center": "Notification Center",
  "control-center": "Control Center",
};

/**
 * One side of the status bar as a pull-down strip. It is the simulated status
 * bar, inside the frame, so a drag that starts here is ours and one from the
 * top of the glass is still the visitor's browser's.
 */
function PullStrip({ panel, onOpen }: { panel: TopEdgeTarget; onOpen: (panel: TopEdgeTarget) => void }) {
  const samples = useRef<GestureSample[]>([]);
  // A tap can arrive as a pointerup, a click, or both; the second is ignored.
  const openedAt = useRef(Number.NEGATIVE_INFINITY);

  const open = (timeStamp: number) => {
    if (timeStamp - openedAt.current < DUPLICATE_OPEN_MS) return;
    openedAt.current = timeStamp;
    onOpen(panel);
  };

  const track = (event: React.PointerEvent) => {
    samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
  };

  return (
    <button
      type="button"
      aria-label={`Open ${PANEL_NAMES[panel]}`}
      data-testid={`ios-open-${panel}`}
      className="pointer-events-auto h-full outline-none"
      style={{
        touchAction: "none",
        flexBasis: `${(panel === "control-center" ? GESTURE_TUNING.controlCenterFraction : 1 - GESTURE_TUNING.controlCenterFraction) * 100}%`,
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        samples.current = [];
        track(event);
      }}
      onPointerMove={(event) => {
        if (samples.current.length > 0 && event.buttons !== 0) track(event);
      }}
      onPointerUp={(event) => {
        if (samples.current.length === 0) return;
        track(event);
        const height = event.currentTarget.closest("[role='main']")?.clientHeight ?? window.innerHeight;
        const result = resolvePullDown(samples.current, height);
        samples.current = [];
        if (result !== "cancel") open(event.timeStamp);
        // A pull that was let go early must not open through the click after it.
        else openedAt.current = event.timeStamp;
      }}
      onPointerCancel={() => {
        samples.current = [];
      }}
      // A click with no pointerup before it: the keyboard, assistive technology.
      onClick={(event) => open(event.timeStamp)}
    />
  );
}

/**
 * The simulated status bar: clock, signal, Wi-Fi and battery, and under them
 * the two strips that open Notification Center and Control Center.
 */
export function StatusBar({ overWallpaper, overLight = false, returnTo = null, onOpenPanel }: StatusBarProps) {
  const now = useClock();
  const { airplaneMode, wifiEnabled } = useSystemSettings();

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 z-30 flex select-none items-center justify-between px-11 font-ios",
        overWallpaper ? "text-white" : overLight ? "text-black" : "text-ios-label"
      )}
      style={{ height: "var(--ios-safe-top)" }}
    >
      {onOpenPanel ? (
        <div className="absolute inset-0 flex">
          <PullStrip panel="notification-center" onOpen={onOpenPanel} />
          <PullStrip panel="control-center" onOpen={onOpenPanel} />
        </div>
      ) : null}
      <span className="relative flex flex-col items-center leading-none">
        <span className="text-ios-headline leading-none">{formatClockTime(now)}</span>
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
      <span className="relative flex items-center gap-1.5" aria-hidden>
        {airplaneMode ? <AirplaneGlyph /> : <SignalGlyph />}
        {wifiEnabled ? <WifiGlyph /> : null}
        <BatteryGlyph />
      </span>
    </div>
  );
}
