"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useState } from "react";
import { getAppConfigOrNull, getIOSAppName } from "@/lib/app-availability";
import { getStoredUnreadCount } from "@/lib/messages/unread-count";
import { GLASS_STYLE } from "@/system/ios/glass";
import { SystemPanel } from "./system-panel";
import { formatClockTime, useClock } from "./use-clock";

interface NotificationCenterProps {
  wallpaper: string;
  onDismiss: () => void;
  onOpenApp: (appId: string) => void;
}

/** Kept for the tab: clearing a notification should outlast closing the panel. */
const CLEARED_KEY = "ios-notifications-cleared";

function readCleared(): number {
  try {
    return Number(window.sessionStorage.getItem(CLEARED_KEY)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Notification Center, pulled down from the clock: the Lock Screen's face
 * (date, large clock) over the wallpaper, with what is waiting below it.
 *
 * The one real thing waiting on this site is unread Messages, so that is the
 * one notification. It carries a count and no message text: the threads are
 * AI personas, and their words belong beside the disclosure Messages shows.
 */
export function NotificationCenter({ wallpaper, onDismiss, onOpenApp }: NotificationCenterProps) {
  const now = useClock();
  const [unread] = useState(getStoredUnreadCount);
  // Cleared at a count: new messages after that bring the notification back.
  const [cleared, setCleared] = useState(readCleared);
  const messages = getAppConfigOrNull("messages");
  const showMessages = messages !== null && unread > 0 && unread !== cleared;

  const clear = () => {
    setCleared(unread);
    try {
      window.sessionStorage.setItem(CLEARED_KEY, String(unread));
    } catch {
      // No storage: it is cleared until the panel is next opened.
    }
  };

  const date = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" })
    .format(now)
    .replace(",", "");

  return (
    <SystemPanel
      name="Notification Center"
      testId="ios-notification-center"
      onDismiss={onDismiss}
      className="slide-in-from-top-10"
      backdrop={
        <div className="absolute inset-0 duration-300 animate-in fade-in slide-in-from-top-full">
          <Image src={wallpaper} alt="" fill sizes="430px" className="select-none object-cover" draggable={false} />
          <div className="absolute inset-0 bg-black/20" />
        </div>
      }
    >
      <div
        className="flex flex-col items-center px-[var(--ios-screen-inset)]"
        style={{ paddingTop: "calc(var(--ios-safe-top) + 1rem)" }}
      >
        <p className="text-ios-title3 font-semibold text-white/80">{date}</p>
        <p
          className="font-semibold leading-none tracking-tight text-white/75"
          // The Lock Screen clock is far larger than any text style.
          style={{ fontSize: "6.5rem" }}
          data-testid="ios-nc-clock"
        >
          {formatClockTime(now)}
        </p>

        <div className="mt-8 flex w-full items-center justify-between">
          <h2 className="text-ios-title2 font-bold">Notification Center</h2>
          {showMessages ? (
            <button
              type="button"
              aria-label="Clear notifications"
              data-testid="ios-nc-clear"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25 backdrop-blur-xl"
              onClick={clear}
            >
              <X className="h-4 w-4" strokeWidth={3} aria-hidden />
            </button>
          ) : null}
        </div>

        {showMessages && messages ? (
          <button
            type="button"
            data-testid="ios-nc-messages"
            className="mt-3 flex w-full items-center gap-3 rounded-[1.5rem] border border-ios-separator p-3.5 text-left text-ios-label"
            // Thinner than a bar's glass: a notification lets the wallpaper through.
            style={{
              ...GLASS_STYLE,
              backgroundColor: "color-mix(in srgb, var(--color-system-background) 55%, transparent)",
            }}
            onClick={() => onOpenApp("messages")}
          >
            <span className="block h-10 w-10 shrink-0 overflow-hidden" style={{ borderRadius: "var(--ios-icon-radius)" }}>
              <Image src={messages.icon} alt="" width={80} height={80} className="h-full w-full scale-[1.22]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-ios-subheadline font-semibold">{getIOSAppName(messages)}</span>
              <span className="block text-ios-subheadline text-ios-secondary-label">
                {unread === 1 ? "1 unread message" : `${unread} unread messages`}
              </span>
            </span>
          </button>
        ) : (
          <p className="mt-6 text-ios-subheadline text-white/70" data-testid="ios-nc-empty">
            No Notifications
          </p>
        )}
      </div>
    </SystemPanel>
  );
}
