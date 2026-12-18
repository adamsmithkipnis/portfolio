"use client";

import { FileText } from "lucide-react";
import { getIOSDockApps, getIOSHomeApps } from "@/lib/app-availability";
import { Glass } from "@/system/ios/glass";
import { RESUME_FILE } from "@/lib/file-route-utils";
import { AppIcon, HomeIcon, type IconOrigin } from "./app-icon";
import { PageDots } from "./page-dots";
import { usePageSwipe } from "./use-page-swipe";

interface HomeScreenProps {
  onOpen: (appId: string, origin: IconOrigin) => void;
  /** Today View is the page before this one: a swipe right, or its page dot. */
  onOpenToday: () => void;
  /** The Resume icon: a shortcut to the document, not an app. */
  onOpenResume: () => void;
  /** Counts waiting per app id. */
  badges: Record<string, number>;
}

/**
 * iOS puts apps, widgets, web pages and shortcuts on the Home Screen, never a
 * document itself. A shortcut that opens a file is how a document gets there,
 * and it looks like this: a coloured tile with a white glyph.
 */
const RESUME_ICON = (
  <span className="flex h-full w-full items-center justify-center bg-ios-system-blue text-white">
    <FileText size={30} strokeWidth={1.75} aria-hidden />
  </span>
);

/** The Home Screen: the registry's apps in a four-column grid, and the dock. */
export function HomeScreen({ onOpen, onOpenToday, onOpenResume, badges }: HomeScreenProps) {
  const swipe = usePageSwipe((result) => {
    if (result === "previous") onOpenToday();
  });

  return (
    <div
      className="absolute inset-0 flex flex-col font-ios duration-300 animate-in fade-in zoom-in-95"
      // The page does not scroll, so every drag on it is the shell's to read.
      style={{ paddingTop: "calc(var(--ios-safe-top) + var(--ios-home-top, 1.75rem))", touchAction: "none" }}
      data-testid="ios-home"
      {...swipe}
    >
      <div
        // On its side the one page of apps is one row.
        className="grid flex-1 grid-cols-4 justify-items-center px-[19px] ios-wide:grid-cols-8 ios-wide:px-10"
        // Rows a fixed distance apart, as on the real Home Screen.
        style={{ gridAutoRows: "var(--ios-home-row-pitch)" }}
      >
        {getIOSHomeApps().map((app) => (
          <AppIcon key={app.id} app={app} badge={badges[app.id]} onOpen={onOpen} />
        ))}
        <HomeIcon id="resume" name={RESUME_FILE.title} icon={RESUME_ICON} onOpen={onOpenResume} />
      </div>
      <PageDots onOpenToday={onOpenToday} />
      <Glass
        variant="clear"
        className="flex items-center justify-evenly px-2 py-4 ios-wide:w-[420px] ios-wide:self-center ios-wide:py-1.5"
        style={{
          marginInline: "var(--ios-dock-inset)",
          marginBottom: "var(--ios-safe-bottom)",
          borderRadius: "var(--ios-dock-radius)",
        }}
      >
        {getIOSDockApps().map((app) => (
          <AppIcon key={app.id} app={app} showLabel={false} badge={badges[app.id]} onOpen={onOpen} />
        ))}
      </Glass>
    </div>
  );
}
