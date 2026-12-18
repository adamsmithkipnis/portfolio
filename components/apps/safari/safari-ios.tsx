"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Compass } from "lucide-react";
import { SITE_PAGES } from "@/config/bookmarks";
import { addressFor } from "@/lib/archive-site";
import { ARCHIVE_SNAPSHOT_PX_PER_VH, archiveSnapshotFor } from "@/lib/archive-snapshots";
import { Glass } from "@/system/ios/glass";
import { Sheet } from "@/system/ios/sheet";
import { GlassButton } from "@/system/ios/glass-button";
import type { IOSAppNavigation } from "@/types/ios";
import { BrowserFrame } from "./browser-frame";
import { useArchiveHistory, type ArchivePageRequest } from "./use-archive-history";

interface SafariIOSProps {
  /** A page another app asked for, such as a case study opened from Files. */
  page?: ArchivePageRequest;
  navigation: IOSAppNavigation;
  /** Shows the resume. It is a document, not a page, so the shell presents it. */
  onOpenResume?: () => void;
}

/**
 * Safari as it is on iOS: the page, with the address and controls in a bar at
 * the bottom. The same browser as the desktop app underneath (`BrowserFrame`,
 * `useArchiveHistory`); only the chrome differs.
 *
 * Every page it moves to is reported to the shell, so the visitor's own back
 * gesture walks the same history the back button does.
 */
export function SafariIOS({ page, navigation, onOpenResume }: SafariIOSProps) {
  const history = useArchiveHistory(page);
  const [showFavorites, setShowFavorites] = useState(false);

  const latest = useRef(history);
  useEffect(() => {
    latest.current = history;
  }, [history]);

  useEffect(() => {
    const offBack = navigation.onBack(() => latest.current.back());
    const offForward = navigation.onForward(() => latest.current.forward());
    return () => {
      offBack();
      offForward();
    };
  }, [navigation]);

  // Pages can also arrive unasked: when the visitor's browser moves between
  // history entries it restores the page the frame showed at that entry. The
  // shell's entries already account for those, so an arrival is only followed
  // here, never recorded as a new screen.
  const visited = useCallback((path: string) => latest.current.visited(path), []);

  // Favourites and links inside the page both come through here, inside the
  // tap, so the shell's history entry is made by the tap itself.
  const go = useCallback(
    (path: string) => {
      setShowFavorites(false);
      if (path === latest.current.current) return;
      navigation.push();
      latest.current.go(path);
    },
    [navigation]
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-ios-system-background font-ios text-ios-label">
      <BrowserFrame src={history.current} onNavigate={visited} onLinkClick={go} lockZoom still={archiveSnapshotFor} stillPxPerVh={ARCHIVE_SNAPSHOT_PX_PER_VH} />

      {/*
        iOS 27 Safari floats its controls over the page: back on the left, the
        address in a capsule, and a round button on the right. The real right
        button opens the tabs; there are none here, so it opens Favorites.
      */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--ios-safe-bottom)+0.25rem)] flex select-none items-center gap-2 px-4">
        <GlassButton label="Back" className="pointer-events-auto" disabled={!history.canGoBack} onClick={navigation.back}>
          <ChevronLeft size={24} />
        </GlassButton>
        {history.canGoForward ? (
          <GlassButton
            label="Forward"
            className="pointer-events-auto"
            onClick={() => {
              navigation.push();
              history.forward();
            }}
          >
            <ChevronRight size={24} />
          </GlassButton>
        ) : null}
        <Glass className="pointer-events-auto flex h-11 min-w-0 flex-1 items-center rounded-full">
          <button
            type="button"
            aria-label="Address"
            data-testid="safari-address"
            className="h-full min-w-0 flex-1 truncate px-4 text-center text-ios-body text-ios-label"
            onClick={() => setShowFavorites(true)}
          >
            {addressFor(history.current)}
          </button>
        </Glass>
        <GlassButton
          label="Favorites"
          className="pointer-events-auto"
          data-testid="safari-favorites"
          onClick={() => setShowFavorites(true)}
        >
          <BookOpen size={20} />
        </GlassButton>
      </div>

      {showFavorites ? (
        <Sheet title="Favorites" onDismiss={() => setShowFavorites(false)}>
          <ul className="h-full overflow-y-auto p-4">
            {SITE_PAGES.map((sitePage) => (
              <li key={sitePage.path} className={onOpenResume ? "border-b border-ios-separator" : "border-b border-ios-separator last:border-b-0"}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-ios-body"
                  onClick={() => go(sitePage.path)}
                >
                  <span>{sitePage.title}</span>
                  <span className="truncate text-ios-subheadline text-ios-secondary-label">{addressFor(sitePage.path)}</span>
                </button>
              </li>
            ))}
            {onOpenResume ? (
              <li>
                <button
                  type="button"
                  data-testid="safari-favorite-resume"
                  className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-ios-body"
                  onClick={() => {
                    setShowFavorites(false);
                    onOpenResume();
                  }}
                >
                  <span>Resume</span>
                  <span className="truncate text-ios-subheadline text-ios-secondary-label">PDF</span>
                </button>
              </li>
            ) : null}
            {/* What iOS calls leaving an in-app browser: the page, on its own. */}
            <li className="mt-6 border-t border-ios-separator">
              <a
                href={history.current}
                data-testid="safari-open-in-browser"
                className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-ios-body text-ios-system-blue"
              >
                <span>Open in Browser</span>
                <Compass size={20} aria-hidden />
              </a>
              <p className="pb-2 text-ios-footnote text-ios-secondary-label">
                Leaves the iPhone and shows this page as a regular website.
              </p>
            </li>
          </ul>
        </Sheet>
      ) : null}
    </div>
  );
}
