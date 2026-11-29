"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import type { ArchivePageRequest } from "@/components/apps/safari/use-archive-history";
import type { HomeGestureResult } from "@/lib/ios/gestures";
import { getActiveAppId } from "@/lib/ios/scene-state";
import { RecentsProvider } from "@/lib/recents-context";
import { cn } from "@/lib/utils";
import { type IconOrigin } from "./app-icon";
import { renderIOSApp } from "./app-registry";
import { DeviceFrame } from "./device-frame";
import { EdgeBack } from "./edge-back";
import { HomeIndicator } from "./home-indicator";
import { HomeScreen } from "./home-screen";
import { QuickLookSheet, type QuickLookItem } from "./quick-look-sheet";
import { IOSSceneProvider, useIOSScene } from "./scene-provider";
import { StatusBar } from "./status-bar";
import { useIOSHistory } from "./use-ios-history";

const WALLPAPER = "/wallpapers/tahoe-day-web.jpg";
const SCREEN_CENTRE: IconOrigin = { x: 50, y: 50 };

/**
 * The iOS shell: what a phone shows in place of the macOS desktop. See
 * docs/ios-shell.md for the gesture model it is built on.
 */
export function IOSShell() {
  return (
    <RecentsProvider>
      <IOSSceneProvider>
        <Shell />
      </IOSSceneProvider>
    </RecentsProvider>
  );
}

function Shell() {
  const { state, dispatch } = useIOSScene();
  const activeAppId = getActiveAppId(state);

  const [hasGutter, setHasGutter] = useState(false);
  const [quickLook, setQuickLook] = useState<QuickLookItem | null>(null);
  const [safariPage, setSafariPage] = useState<ArchivePageRequest | undefined>(undefined);
  // Where the app in front opened from, and whether it should animate in.
  // An app arrived at through the browser's own back has already been
  // animated by the browser, so it appears at once.
  const [launch, setLaunch] = useState<{ origin: IconOrigin; animate: boolean }>({
    origin: SCREEN_CENTRE,
    animate: false,
  });
  const [dragProgress, setDragProgress] = useState(0);

  const history = useIOSHistory({
    // Read once, on mount: the scene the tab was restored to.
    initialAppId: activeAppId,
    onScene: useCallback(
      (appId: string | null) => {
        setLaunch({ origin: SCREEN_CENTRE, animate: false });
        dispatch(appId ? { type: "OPEN_APP", appId } : { type: "GO_HOME" });
      },
      [dispatch]
    ),
    onCloseOverlay: useCallback(() => setQuickLook(null), []),
  });

  // Everything below that calls `history` runs inside the visitor's tap.

  const openFromIcon = (appId: string, origin: IconOrigin) => {
    setLaunch({ origin, animate: true });
    dispatch({ type: "OPEN_APP", appId });
    history.openApp(appId);
  };

  const openFromApp = (appId: string, target?: string) => {
    const isRunning = state.stack.includes(appId);
    if (appId === "safari" && target) setSafariPage({ path: target, id: Date.now() });
    setLaunch({ origin: SCREEN_CENTRE, animate: true });
    dispatch({ type: "OPEN_APP", appId });
    // A running Safari sent to a page moves one screen deeper in this same tap.
    history.openApp(appId, { deeper: appId === "safari" && Boolean(target) && isRunning });
  };

  const presentQuickLook = (item: QuickLookItem) => {
    setQuickLook(item);
    history.openOverlay();
  };

  const onHomeGesture = (result: HomeGestureResult) => {
    // The App Switcher is not built yet, so a pause goes Home as a flick does.
    if (result !== "home" && result !== "switcher") return;
    setQuickLook(null);
    dispatch({ type: "GO_HOME" });
    history.goHome();
  };

  const atHome = state.mode !== "app";

  return (
    <DeviceFrame onGutterChange={setHasGutter}>
      <Image src={WALLPAPER} alt="" fill priority sizes="430px" className="select-none object-cover" draggable={false} />

      {atHome ? <HomeScreen onOpen={openFromIcon} /> : null}

      {/* Every open app stays mounted, so returning to one finds it as it was. */}
      {state.stack.map((appId) => {
        const isActive = appId === activeAppId;
        return (
          <div
            key={appId}
            data-testid={`ios-app-${appId}`}
            className={cn(
              "absolute inset-0 bg-background",
              !isActive && "hidden",
              isActive && launch.animate && dragProgress === 0 && "duration-300 animate-in fade-in zoom-in-50"
            )}
            // Once it has played, the launch animation must not replay when a
            // cancelled drag hands the class back.
            onAnimationEnd={() => setLaunch((current) => (current.animate ? { ...current, animate: false } : current))}
            style={{
              paddingTop: "var(--ios-safe-top)",
              paddingBottom: "var(--ios-safe-bottom)",
              transformOrigin: isActive && dragProgress > 0 ? "50% 100%" : `${launch.origin.x}% ${launch.origin.y}%`,
              transform: isActive && dragProgress > 0 ? `scale(${1 - dragProgress * 0.5})` : undefined,
              borderRadius: isActive && dragProgress > 0 ? "2.5rem" : undefined,
            }}
          >
            {renderIOSApp(appId, {
              navigation: history.navigationFor(appId),
              safariPage,
              onOpenApp: openFromApp,
              onOpenPreviewFile: (path, url, fileType) => presentQuickLook({ kind: "preview", path, url, fileType }),
              onOpenTextFile: (path, content) => presentQuickLook({ kind: "text", path, content }),
            })}
          </div>
        );
      })}

      {quickLook ? <QuickLookSheet item={quickLook} onDismiss={history.closeOverlay} /> : null}

      <StatusBar overWallpaper={atHome} />
      {hasGutter && history.backAvailable ? <EdgeBack onBack={history.back} /> : null}
      <HomeIndicator
        active={!atHome}
        overWallpaper={atHome}
        onProgress={setDragProgress}
        onResult={onHomeGesture}
      />
    </DeviceFrame>
  );
}
