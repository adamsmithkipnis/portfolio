"use client";

import { useEffect, useState } from "react";
import { WeatherSceneEffects } from "@/components/apps/weather/weather-scene-effects";
import { buildOpenMeteoForecastUrl, getWeatherDescription, getWeatherScene } from "@/lib/weather";
import { ARCHIVE_ROOT } from "@/lib/archive-site";
import { cn } from "@/lib/utils";
import { CLEAR_GLASS_STYLE } from "@/system/ios/glass";
import { SystemPanel } from "./system-panel";
import { useClock } from "./use-clock";
import { usePageSwipe } from "./use-page-swipe";

interface TodayViewProps {
  onDismiss: () => void;
  onOpenApp: (appId: string) => void;
}

const WIDGET = "overflow-hidden rounded-[1.75rem] text-left";

/** The Weather app's first city, and the one the desktop's widget shows. */
const CITY = { name: "Seattle", latitude: 47.61, longitude: -122.33 };

interface Conditions {
  temperature: number;
  time: string;
  code: number;
  high: number;
  low: number;
}

function useConditions(): Conditions | null {
  const [conditions, setConditions] = useState<Conditions | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(
          buildOpenMeteoForecastUrl({
            latitude: CITY.latitude,
            longitude: CITY.longitude,
            currentFields: ["temperature_2m", "weather_code"],
            dailyFields: ["temperature_2m_max", "temperature_2m_min"],
            forecastDays: 1,
          })
        );
        if (!response.ok) return;
        const data = await response.json();
        if (cancelled) return;
        setConditions({
          temperature: data.current.temperature_2m,
          time: data.current.time ?? new Date().toISOString(),
          code: data.current.weather_code,
          high: data.daily.temperature_2m_max[0],
          low: data.daily.temperature_2m_min[0],
        });
      } catch {
        // No forecast: the widget stays a way into the app, with no numbers.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return conditions;
}

/**
 * Today View: the page before the first Home Screen page, a column of widgets
 * over the blurred Home Screen. Each widget shows something true and opens its
 * app; the real one's News, Maps and Screen Time have nothing behind them here.
 */
export function TodayView({ onDismiss, onOpenApp }: TodayViewProps) {
  const now = useClock();
  const conditions = useConditions();
  const scene = conditions ? getWeatherScene(conditions.time, conditions.code) : null;
  const swipe = usePageSwipe((result) => {
    if (result === "next") onDismiss();
  });

  return (
    <SystemPanel
      name="Today View"
      testId="ios-today"
      onDismiss={onDismiss}
      className="slide-in-from-left-10"
      rootProps={{ ...swipe, style: { touchAction: "pan-y" } }}
    >
      <div
        className="mx-auto grid w-full max-w-[22rem] grid-cols-2 gap-4 px-5"
        style={{ paddingTop: "calc(var(--ios-safe-top) + 0.75rem)" }}
      >
        <button
          type="button"
          data-testid="ios-widget-calendar"
          aria-label="Open Calendar"
          className={cn(WIDGET, "flex aspect-square flex-col p-4")}
          style={CLEAR_GLASS_STYLE}
          onClick={() => onOpenApp("calendar")}
        >
          <span className="text-ios-caption1 font-semibold uppercase text-ios-system-red">
            {new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(now)}
          </span>
          <span className="text-[2.75rem] font-light leading-none">{now.getDate()}</span>
          <span className="mt-auto text-ios-footnote text-white/60">
            {new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(now)}
          </span>
        </button>

        <button
          type="button"
          data-testid="ios-widget-weather"
          aria-label="Open Weather"
          className={cn(WIDGET, "relative flex aspect-square flex-col p-4")}
          style={scene ? { background: scene.background } : CLEAR_GLASS_STYLE}
          onClick={() => onOpenApp("weather")}
        >
          {scene ? <WeatherSceneEffects scene={scene} surface="preview" /> : null}
          <span className="relative text-ios-subheadline font-semibold">{CITY.name}</span>
          {conditions ? (
            <>
              <span className="relative text-[2.75rem] font-light leading-none">
                {Math.round(conditions.temperature)}°
              </span>
              <span className="relative mt-auto text-ios-footnote font-semibold">
                {getWeatherDescription(conditions.code)}
              </span>
              <span className="relative text-ios-footnote">
                H:{Math.round(conditions.high)}° L:{Math.round(conditions.low)}°
              </span>
            </>
          ) : (
            <span className="relative mt-auto text-ios-footnote text-white/60">Weather</span>
          )}
        </button>

        <div className={cn(WIDGET, "col-span-2 bg-ios-system-yellow p-4 text-black")} data-testid="ios-widget-tips">
          <p className="text-ios-caption1 font-semibold uppercase opacity-60">Tips</p>
          <p className="mt-1 text-ios-headline">Getting around</p>
          <ul className="mt-2 space-y-1.5 text-ios-subheadline">
            <li>Swipe up on the bar at the bottom to go Home, or pause on the way for the App Switcher.</li>
            <li>Pull down on the clock for notifications, and on the status icons for Control Center.</li>
            <li>Your browser&rsquo;s Back goes back inside the phone.</li>
          </ul>
          <a
            href={ARCHIVE_ROOT}
            data-testid="ios-tips-exit"
            className="mt-3 block border-t border-black/15 pt-3 text-ios-subheadline font-semibold underline underline-offset-2"
          >
            Leave the iPhone and view this as a regular website
          </a>
        </div>
      </div>
    </SystemPanel>
  );
}
