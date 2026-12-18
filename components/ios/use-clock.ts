"use client";

import { useEffect, useState } from "react";
import { getDelayUntilNextClockRefresh } from "@/lib/menu-bar-clock";

const MINUTE_MS = 60_000;

/** The current time, refreshed as each minute turns. */
export function useClock(): Date {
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

  return now;
}

/** The hour and minute alone, as iOS shows them: no AM or PM. */
export function formatClockTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
    .format(date)
    .replace(/\s?[AP]M$/i, "");
}
