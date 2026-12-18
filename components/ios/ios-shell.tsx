"use client";

import { useCallback, useRef, useState } from "react";
import type { ArchivePageRequest } from "@/components/apps/safari/use-archive-history";
import type { HomeGestureResult } from "@/lib/ios/gestures";
import type { IOSOverlay } from "@/lib/ios/scene-state";
import { getAppConfigOrNull, getIOSAppName } from "@/lib/app-availability";
import { getActiveAppId } from "@/lib/ios/scene-state";
import { RESUME_FILE } from "@/lib/file-route-utils";
import { clearAppState } from "@/lib/sidebar-persistence";
import { useSystemSettings } from "@/lib/system-settings-context";
import { RecentsProvider } from "@/lib/recents-context";
import { cn } from "@/lib/utils";
import { AppBoundary } from "./app-boundary";
import { type IconOrigin } from "./app-icon";
import { ControlCenter } from "./control-center";
import { NotificationCenter } from "./notification-center";
import { TodayView } from "./today-view";
import { renderIOSApp } from "./app-registry";
import { DeviceFrame } from "./device-frame";
import { EdgeBack } from "./edge-back";
import { HomeIndicator } from "./home-indicator";
import { HomeScreen } from "./home-screen";
import { QuickLookSheet, type QuickLookItem } from "./quick-look-sheet";
import { IOSSceneProvider, useIOSScene } from "./scene-provider";
import { StatusBar } from "./status-bar";
import {
  SWITCHER_CARD_SCALE,
  SwitcherCardChrome,
  SwitcherCardPlaceholder,
} from "./switcher-card";
import { useIOSHistory } from "./use-ios-history";
import { Wallpaper } from "./wallpaper";

const SCREEN_CENTRE: IconOrigin = { x: 50, y: 50 };

/**
 * A card opens on `pointerup`, so the app is full screen before that tap's
 * click arrives, and the click would land on whatever the app has under the
 * finger. A click this soon after a card opened is that click, not a tap.
 */
const CARD_OPEN_CLICK_MS = 400;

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
  const { focusMode, brightness } = useSystemSettings();
  const activeAppId = getActiveAppId(state);
  const inSwitcher = state.mode === "switcher";
  const atHome = state.mode === "home";

  const [hasGutter, setHasGutter] = useState(false);
  const [quickLook, setQuickLook] = useState<QuickLookItem | null>(null);
  const [safariPage, setSafariPage] = useState<ArchivePageRequest | undefined>(
    undefined,
  );
  // Where the app in front opened from, and whether it should animate in.
  // An app arrived at through the browser's own back has already been
  // animated by the browser, so it appears at once.
  const [launch, setLaunch] = useState<{
    origin: IconOrigin;
    animate: boolean;
  }>({
    origin: SCREEN_CENTRE,
    animate: false,
  });
  const [dragProgress, setDragProgress] = useState(0);
  const [cardDrag, setCardDrag] = useState<{
    appId: string;
    offsetY: number;
  } | null>(null);
  // The app that opened the one in front (Files opening a page in Safari).
  // iOS names it under the clock as a way back.
  const [cameFrom, setCameFrom] = useState<{ from: string; to: string } | null>(null);

  // An app is mounted the first time it comes to the front, not before. One
  // restored into the stack by a reload would otherwise mount hidden, where it
  // cannot measure or scroll itself, and every restored app would load at once.
  // A first visit starts in the switcher, and its cards show the apps rather
  // than their icons: the landing's few apps are mounted as cards. A card is
  // laid out at full size and scaled, so an app can measure itself in one.
  const [mounted, setMounted] = useState<string[]>(() => (state.mode === "switcher" ? [...state.stack] : []));
  // The line that says how to leave the landing switcher, until it is left.
  const [showHint, setShowHint] = useState(state.mode === "switcher");
  if (showHint && !inSwitcher) setShowHint(false);
  const [startedInSwitcher] = useState(state.mode === "switcher");
  if (activeAppId && !mounted.includes(activeAppId)) {
    setMounted([...mounted, activeAppId]);
  }

  const history = useIOSHistory({
    // Read once, on mount: the scene the tab was restored to.
    initialAppId: activeAppId,
    initialSwitcher: startedInSwitcher,
    onScene: useCallback(
      (appId: string | null, switcher: boolean) => {
        setLaunch({ origin: SCREEN_CENTRE, animate: false });
        setCameFrom(null);
        if (switcher) dispatch({ type: "OPEN_SWITCHER" });
        else
          dispatch(appId ? { type: "OPEN_APP", appId } : { type: "GO_HOME" });
      },
      [dispatch],
    ),
    onCloseOverlay: useCallback(() => setQuickLook(null), []),
    onPanel: useCallback(
      (panel: IOSOverlay | null) =>
        dispatch(panel ? { type: "OPEN_OVERLAY", overlay: panel } : { type: "CLOSE_OVERLAY" }),
      [dispatch],
    ),
  });

  // Everything below that calls `history` runs inside the visitor's tap.

  const openFromIcon = (appId: string, origin: IconOrigin) => {
    setCameFrom(null);
    setLaunch({ origin, animate: true });
    dispatch({ type: "OPEN_APP", appId });
    history.openApp(appId);
  };

  const openFromApp = (appId: string, target?: string) => {
    const isRunning = state.stack.includes(appId);
    if (appId === "safari" && target)
      setSafariPage({ path: target, id: Date.now() });
    setCameFrom(activeAppId && activeAppId !== appId ? { from: activeAppId, to: appId } : null);
    setLaunch({ origin: SCREEN_CENTRE, animate: true });
    dispatch({ type: "OPEN_APP", appId });
    // A running Safari sent to a page moves one screen deeper in this same tap.
    history.openApp(appId, {
      deeper: appId === "safari" && Boolean(target) && isRunning,
    });
  };

  const cardOpenedAt = useRef(Number.NEGATIVE_INFINITY);

  const openFromCard = (appId: string) => {
    cardOpenedAt.current = performance.now();
    setCameFrom(null);
    setLaunch({ origin: SCREEN_CENTRE, animate: false });
    dispatch({ type: "OPEN_APP", appId });
    history.openApp(appId);
  };

  const closeFromCard = (appId: string) => {
    const wasLast = state.stack.length === 1;
    dispatch({ type: "CLOSE_APP", appId });
    setMounted((current) => current.filter((id) => id !== appId));
    setCardDrag(null);
    clearAppState(appId);
    history.forgetApp(appId);
    // The reducer leaves an emptied switcher for Home; history follows.
    if (wasLast) history.goHome();
  };

  const goHome = () => {
    setCameFrom(null);
    setQuickLook(null);
    dispatch({ type: "GO_HOME" });
    history.goHome();
  };

  const openSwitcher = () => {
    if (state.stack.length === 0) return;
    setCameFrom(null);
    setQuickLook(null);
    dispatch({ type: "OPEN_SWITCHER" });
    history.openSwitcher();
  };

  // Over Home or an app only; Today View is a page of the Home Screen.
  const panelsAvailable = (state.mode === "home" || state.mode === "app") && !quickLook && !state.overlay;

  const openPanel = (panel: IOSOverlay) => {
    if (!panelsAvailable || (panel === "today" && !atHome)) return;
    dispatch({ type: "OPEN_OVERLAY", overlay: panel });
    history.openPanel(panel);
  };

  const presentQuickLook = (item: QuickLookItem) => {
    setQuickLook(item);
    history.openOverlay();
  };

  const openResume = () =>
    presentQuickLook({ kind: "preview", path: RESUME_FILE.path, url: RESUME_FILE.url, fileType: "pdf" });

  const onHomeGesture = (result: HomeGestureResult) => {
    if (result === "cancel") return;
    // A document opened from the Home Screen has no app under it to leave.
    if (atHome && quickLook) {
      history.closeOverlay();
      return;
    }
    // A panel is over everything: the swipe up, or the tap, puts it away.
    if (state.overlay) {
      history.closeOverlay();
      return;
    }
    if (state.mode === "app") {
      // A flick goes Home; a pause, or a tap on the indicator, opens the switcher.
      if (result === "home") goHome();
      else openSwitcher();
    } else if (inSwitcher) {
      goHome();
    } else if (result !== "home") {
      openSwitcher();
    }
  };

  const dragging = state.mode === "app" && !state.overlay && dragProgress > 0;
  // An app that is dark in both appearances takes white status bar glyphs.
  const activeIsDark = Boolean(
    activeAppId && getAppConfigOrNull(activeAppId)?.ios?.darkChrome
  );
  const returnApp =
    cameFrom && cameFrom.to === activeAppId && !quickLook ? getAppConfigOrNull(cameFrom.from) : null;

  return (
    <DeviceFrame onGutterChange={setHasGutter}>
      <Wallpaper priority />

      {atHome ? <HomeScreen onOpen={openFromIcon} onOpenToday={() => openPanel("today")} onOpenResume={openResume} /> : null}

      {/*
        Every open app stays mounted, so returning to one finds it as it was.
        The same elements serve as full screens and as switcher cards: only
        their classes change, so an app is never remounted by the switcher.
      */}
      <div
        data-testid={inSwitcher ? "ios-switcher" : undefined}
        className={cn(
          "absolute inset-0",
          inSwitcher
            ? "z-10 flex snap-x snap-mandatory items-center gap-5 overflow-x-auto overflow-y-hidden bg-black/30 backdrop-blur-sm"
            : // Its own stacking context: an app's sheet or sticky header is
              // over the app, never over the status bar or home indicator.
              "pointer-events-none isolate",
        )}
        style={
          inSwitcher
            ? { paddingInline: `${((1 - SWITCHER_CARD_SCALE) / 2) * 100}%` }
            : undefined
        }
        // A tap on the wallpaper between the cards.
        onClick={inSwitcher ? goHome : undefined}
        onClickCapture={(event) => {
          if (event.timeStamp - cardOpenedAt.current < CARD_OPEN_CLICK_MS) {
            event.stopPropagation();
            event.preventDefault();
          }
        }}
      >
        {state.stack.map((appId) => {
          const app = getAppConfigOrNull(appId);
          if (!app) return null;
          const isActive = appId === activeAppId;
          const isMounted = mounted.includes(appId);
          const cardOffset = cardDrag?.appId === appId ? cardDrag.offsetY : 0;
          return (
            <div
              key={appId}
              data-testid={`ios-app-${appId}`}
              className={cn(
                inSwitcher
                  ? "relative shrink-0 snap-center"
                  : cn(
                      "pointer-events-auto absolute inset-0",
                      !isActive && "hidden",
                    ),
              )}
              style={
                inSwitcher
                  ? {
                      // Of the row inside its padding, which is already the
                      // card's share of the screen: the card keeps the
                      // screen's proportions.
                      width: "100%",
                      height: `${SWITCHER_CARD_SCALE * 100}%`,
                      transform: cardOffset
                        ? `translateY(${cardOffset}px)`
                        : undefined,
                      opacity: cardOffset
                        ? Math.max(0.3, 1 + cardOffset / 300)
                        : undefined,
                    }
                  : undefined
              }
            >
              <div
                key="scene"
                className={cn(
                  app?.ios?.darkChrome ? "bg-black" : "bg-ios-system-background",
                  // A screen on the grouped background says so, and the band
                  // behind the status bar and home indicator follows it.
                  "has-[[data-ios-chrome=grouped]]:bg-ios-system-grouped-background",
                  inSwitcher
                    ? "pointer-events-none absolute left-0 top-0 origin-top-left overflow-hidden rounded-[2.5rem] shadow-2xl"
                    : "h-full w-full",
                  !inSwitcher &&
                    isActive &&
                    launch.animate &&
                    !dragging &&
                    "duration-300 animate-in fade-in zoom-in-50",
                  dragging && isActive && "overflow-hidden",
                )}
                // Once it has played, the launch animation must not replay when
                // a cancelled drag hands the class back.
                onAnimationEnd={() =>
                  setLaunch((current) =>
                    current.animate ? { ...current, animate: false } : current,
                  )
                }
                style={{
                  paddingTop:
                    app.ios?.edgeToEdge === true ? undefined : "var(--ios-safe-top)",
                  paddingBottom: app.ios?.edgeToEdge ? undefined : "var(--ios-safe-bottom)",
                  ...(inSwitcher
                    ? {
                        width: `${100 / SWITCHER_CARD_SCALE}%`,
                        height: `${100 / SWITCHER_CARD_SCALE}%`,
                        transform: `scale(${SWITCHER_CARD_SCALE})`,
                      }
                    : {
                        transformOrigin: dragging
                          ? "50% 100%"
                          : `${launch.origin.x}% ${launch.origin.y}%`,
                        transform:
                          dragging && isActive
                            ? `scale(${1 - dragProgress * 0.5})`
                            : undefined,
                        borderRadius:
                          dragging && isActive ? "2.5rem" : undefined,
                      }),
                }}
              >
                {isMounted ? (
                  <AppBoundary appName={getIOSAppName(app)}>
                    {renderIOSApp(appId, {
                      navigation: history.navigationFor(appId),
                      focusModeActive: focusMode !== "off",
                      safariPage,
                      onOpenApp: openFromApp,
                      onOpenPreviewFile: (path, url, fileType) =>
                        presentQuickLook({
                          kind: "preview",
                          path,
                          url,
                          fileType,
                        }),
                      onOpenTextFile: (path, content) =>
                        presentQuickLook({ kind: "text", path, content }),
                    })}
                  </AppBoundary>
                ) : (
                  <SwitcherCardPlaceholder app={app} />
                )}
              </div>
              {inSwitcher ? (
                <SwitcherCardChrome
                  key="chrome"
                  app={app}
                  onOpen={() => openFromCard(appId)}
                  onClose={() => closeFromCard(appId)}
                  onDrag={(offsetY) =>
                    setCardDrag(offsetY ? { appId, offsetY } : null)
                  }
                />
              ) : null}
            </div>
          );
        })}
      </div>

      {showHint && inSwitcher ? (
        <p
          data-testid="ios-landing-hint"
          className="pointer-events-none absolute inset-x-0 z-20 px-8 text-center font-ios text-ios-footnote text-white drop-shadow"
          style={{ bottom: "calc(var(--ios-safe-bottom) + 1.25rem)" }}
        >
          Tap an app to open it. Swipe up for the Home Screen.
        </p>
      ) : null}

      {quickLook ? (
        <QuickLookSheet item={quickLook} onDismiss={history.closeOverlay} />
      ) : null}

      {state.overlay === "control-center" ? (
        <ControlCenter onDismiss={history.closeOverlay} onOpenApp={openFromApp} />
      ) : null}
      {state.overlay === "notification-center" ? (
        <NotificationCenter onDismiss={history.closeOverlay} onOpenApp={openFromApp} />
      ) : null}
      {state.overlay === "today" ? <TodayView onDismiss={history.closeOverlay} onOpenApp={openFromApp} /> : null}

      <StatusBar
        overWallpaper={state.mode !== "app" || activeIsDark || state.overlay !== null}
        onOpenPanel={panelsAvailable ? openPanel : null}
        returnTo={
          returnApp && history.backAvailable
            ? { name: getIOSAppName(returnApp), onReturn: history.back }
            : null
        }
      />
      {hasGutter && history.backAvailable ? (
        <EdgeBack onBack={history.back} />
      ) : null}
      <HomeIndicator
        active={state.overlay !== null || quickLook !== null || state.mode === "app" || inSwitcher || state.stack.length > 0}
        overWallpaper={state.mode !== "app" || activeIsDark || state.overlay !== null}
        onProgress={state.mode === "app" && !state.overlay ? setDragProgress : noProgress}
        onResult={onHomeGesture}
      />
      {/* Brightness dims the simulated screen, status bar and all. */}
      {brightness < 100 ? (
        <div
          aria-hidden
          data-testid="ios-dim"
          className="pointer-events-none absolute inset-0 z-50 bg-black"
          style={{ opacity: ((100 - brightness) / 100) * 0.75 }}
        />
      ) : null}
    </DeviceFrame>
  );
}

function noProgress() {}
