"use client";

import { useEffect, useState } from "react";
import { BatteryFull, Signal, Wifi } from "lucide-react";
import { getDelayUntilNextClockRefresh } from "@/lib/menu-bar-clock";
import { cn } from "@/lib/utils";

const MINUTE_MS = 60_000;

function formatTime(date: Date) {
  // iOS shows the hour and minute alone, without AM or PM.
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
    .format(date)
    .replace(/\s?[AP]M$/i, "");
}

/**
 * The simulated status bar. Decorative in this phase: the pull-down panels it
 * will open (Notification Center, Control Center) arrive later.
 */
export function StatusBar({ overWallpaper }: { overWallpaper: boolean }) {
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
        "pointer-events-none absolute inset-x-0 top-0 z-30 flex select-none items-center justify-between px-7 text-[15px] font-semibold",
        overWallpaper ? "text-white" : "text-foreground"
      )}
      style={{ height: "var(--ios-safe-top)" }}
    >
      <span>{formatTime(now)}</span>
      <span className="flex items-center gap-1.5" aria-hidden>
        <Signal size={16} />
        <Wifi size={16} />
        <BatteryFull size={22} />
      </span>
    </div>
  );
}
