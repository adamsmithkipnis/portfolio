"use client";

import Image from "next/image";
import { useEffect } from "react";
import { Glass } from "@/system/ios/glass";

export interface IOSBanner {
  id: string;
  /** The app the notification is from, and that a tap on it opens. */
  appId: string;
  appIcon: string;
  title: string;
  body: string;
  /** What inside the app it is about (a conversation's id), for the app to open. */
  target?: string;
  durationMs?: number;
}

interface NotificationBannerProps {
  banner: IOSBanner;
  onOpen: (banner: IOSBanner) => void;
  onDismiss: () => void;
}

const DEFAULT_MS = 5000;

/**
 * A notification as it arrives: a glass card that drops in under the clock
 * and leaves by itself. A tap opens the app it came from.
 */
export function NotificationBanner({ banner, onOpen, onDismiss }: NotificationBannerProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, banner.durationMs ?? DEFAULT_MS);
    return () => window.clearTimeout(timer);
  }, [banner, onDismiss]);

  return (
    <div
      className="absolute inset-x-2 z-[55] font-ios duration-300 ease-out animate-in fade-in slide-in-from-top-8"
      style={{ top: "calc(var(--ios-safe-top) - 0.5rem)" }}
    >
      <Glass className="rounded-[1.5rem]">
        <button
          type="button"
          data-testid="ios-banner"
          aria-label={`${banner.title}: ${banner.body}`}
          className="flex w-full items-center gap-3 px-3.5 py-3 text-left outline-none"
          onClick={() => onOpen(banner)}
        >
          <Image
            src={banner.appIcon}
            alt=""
            width={76}
            height={76}
            draggable={false}
            className="h-[38px] w-[38px] shrink-0 scale-[1.22] rounded-[9px]"
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate text-ios-subheadline font-semibold text-ios-label">{banner.title}</span>
              <span className="shrink-0 text-ios-footnote text-ios-secondary-label">now</span>
            </span>
            <span className="line-clamp-2 break-words text-ios-subheadline text-ios-label">{banner.body}</span>
          </span>
        </button>
      </Glass>
    </div>
  );
}
