"use client";

import Image from "next/image";
import { useRef, type ReactNode } from "react";
import { getIOSAppName } from "@/lib/app-availability";
import type { AppConfig } from "@/types/apps";

/** The size to request the image at; what is drawn follows `--ios-icon-size`. */
const ICON_SIZE_PX = 64;
/**
 * The app images are macOS icons: the artwork fills about 82% of the canvas,
 * with a margin and a baked shadow. Scaling by the inverse and clipping to the
 * iOS shape leaves the artwork edge to edge.
 */
const MAC_ICON_SCALE = 1.22;
const TAP_SLOP_PX = 10;
const DUPLICATE_OPEN_MS = 700;

export interface IconOrigin {
  /** Centre of the icon, as a percentage of the simulated screen. */
  x: number;
  y: number;
}

interface AppIconProps {
  app: AppConfig;
  showLabel?: boolean;
  /** What is waiting in the app: the red count on its corner. */
  badge?: number;
  onOpen: (appId: string, origin: IconOrigin) => void;
}

export function AppIcon({ app, showLabel = true, badge, onOpen }: AppIconProps) {
  return (
    <HomeIcon
      id={app.id}
      name={getIOSAppName(app)}
      icon={app.icon}
      showLabel={showLabel}
      badge={badge}
      onOpen={(origin) => onOpen(app.id, origin)}
    />
  );
}

interface HomeIconProps {
  /** Names the icon for tests: `ios-icon-<id>`. */
  id: string;
  name: string;
  /**
   * A macOS icon image, scaled and clipped to the iOS shape; or the artwork
   * itself, for an icon that is not an app's (a shortcut's coloured tile).
   */
  icon: string | ReactNode;
  showLabel?: boolean;
  badge?: number;
  onOpen: (origin: IconOrigin) => void;
}

/** One Home Screen icon. Most are apps (`AppIcon`); a shortcut can be anything. */
export function HomeIcon({ id, name, icon, showLabel = true, badge = 0, onOpen }: HomeIconProps) {
  const down = useRef<{ x: number; y: number } | null>(null);
  // Event time stamps count from page load, so "never" has to be before that:
  // starting at 0 would swallow a tap in the first moments of the page.
  const openedAt = useRef(Number.NEGATIVE_INFINITY);

  // A tap can arrive as a pointerup, a click, or both. Either opens the app;
  // the second of a pair is ignored.
  const open = (element: HTMLElement, timeStamp: number) => {
    if (timeStamp - openedAt.current < DUPLICATE_OPEN_MS) return;
    openedAt.current = timeStamp;
    const icon = element.getBoundingClientRect();
    const screen = element.closest("[role='main']")?.getBoundingClientRect();
    onOpen({
      x: screen ? ((icon.left + icon.width / 2 - screen.left) / screen.width) * 100 : 50,
      y: screen ? ((icon.top + icon.height / 2 - screen.top) / screen.height) * 100 : 50,
    });
  };

  return (
    <button
      type="button"
      aria-label={badge > 0 ? `Open ${name}, ${badge} unread` : `Open ${name}`}
      data-testid={`ios-icon-${id}`}
      className="flex select-none flex-col items-center gap-1.5 outline-none"
      // Without this a finger that drifts a little turns the tap into a
      // browser pan, and the browser cancels the touch.
      style={{ touchAction: "none" }}
      onPointerDown={(event) => {
        down.current = { x: event.clientX, y: event.clientY };
      }}
      // pointerup, not click: a tap that lands just after a flick gets its
      // pointer events but loses its click (docs/ios-shell.md).
      onPointerUp={(event) => {
        const start = down.current;
        down.current = null;
        if (!start) return;
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP_PX) return;
        open(event.currentTarget, event.timeStamp);
      }}
      onPointerCancel={() => {
        down.current = null;
      }}
      // A click with no pointerup before it: keyboard and assistive activation,
      // or a browser that delivered the tap this way only.
      onClick={(event) => open(event.currentTarget, event.timeStamp)}
    >
      <span className="relative block transition-transform active:scale-90">
      <span
        className="block overflow-hidden"
        // Hand-seeded in build-tokens.mjs (`IOS_SEED`): UIKit does not report them.
        style={{ width: "var(--ios-icon-size)", height: "var(--ios-icon-size)", borderRadius: "var(--ios-icon-radius)" }}
      >
        {typeof icon === "string" ? (
          <Image
            src={icon}
            alt=""
            width={ICON_SIZE_PX * 2}
            height={ICON_SIZE_PX * 2}
            draggable={false}
            className="h-full w-full"
            style={{ transform: `scale(${MAC_ICON_SCALE})` }}
          />
        ) : (
          icon
        )}
      </span>
        {badge > 0 ? (
          <span
            data-testid={`ios-badge-${id}`}
            className="absolute -right-2 -top-2 flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-ios-system-red px-1.5 text-ios-footnote font-medium text-white"
          >
            {badge > 99 ? "99+" : badge}
          </span>
        ) : null}
      </span>
      {showLabel ? (
        <span className="max-w-[5rem] truncate text-ios-caption1 font-medium text-white drop-shadow">{name}</span>
      ) : null}
    </button>
  );
}
