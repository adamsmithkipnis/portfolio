"use client";

import { type CSSProperties, useCallback, useEffect, startTransition, useLayoutEffect, useRef, useState } from "react";
import type { ArchivePageRequest } from "@/components/apps/safari/use-archive-history";
import type { HomeGestureResult } from "@/lib/ios/gestures";
import type { IOSOverlay } from "@/lib/ios/scene-state";
import { getAppConfigOrNull, getIOSAppName } from "@/lib/app-availability";
import { getActiveAppId } from "@/lib/ios/scene-state";
import { ARCHIVE_ROOT } from "@/lib/archive-site";
import { RESUME_FILE } from "@/lib/file-route-utils";
import {
  FIRST_VISIT_DELAY_MS,
  buildFirstVisitNotification,
  markFirstVisitNudgeShown,
  shouldShowFirstVisitNudge,
} from "@/lib/messages/first-visit";
import { getStoredUnreadCount } from "@/lib/messages/unread-count";
import type { MessagesNotificationPayload } from "@/types/messages/notification";
import type { MessagesConversationSelectRequest } from "@/types/messages/selection";
import { clearAppState } from "@/lib/sidebar-persistence";
import { useSystemSettings } from "@/lib/system-settings-context";
import { RecentsProvider } from "@/lib/recents-context";
import { cn } from "@/lib/utils";
import { AppBoundary } from "./app-boundary";
import { type IconOrigin } from "./app-icon";
import { ControlCenter } from "./control-center";
import { type IOSBanner, NotificationBanner } from "./notification-banner";
import { NotificationCenter } from "./notification-center";
import { TodayView } from "./today-view";
import { renderIOSApp } from "./app-registry";
import { DeviceFrame } from "./device-frame";
import { EdgeBack } from "./edge-back";
import { type HomeDrag, HomeIndicator } from "./home-indicator";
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

/** The element that is an app's card in the switcher and its screen out of it. */
function sceneOf(appId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-testid="ios-app-${appId}"] > div`);
}

/**
 * A card opens on `pointerup`, so the app is full screen before that tap's
 * click arrives, and the click would land on whatever the app has under the
 * finger. A click this soon after a card opened is that click, not a tap.
 */
const CARD_OPEN_CLICK_MS = 400;

/** How long the app takes to settle after the home gesture lets go of it. */
const SETTLE_MS = 300;

/**
 * Where the app in front sits while the home gesture drags it: its bottom edge
 * rises with the finger and it shrinks towards a card. Hand-tuned by feel.
 */
function dragScale(drag: HomeDrag): number {
  return Math.max(0.5, 1 - (drag.up / drag.height) * 0.9);
}
// Close to the finger: at 0.6 the app's bottom edge fell well behind it, which
// read as the screen being slow to answer. Under 0.9 (the rate it shrinks at),
// so its top never leaves the screen.
const DRAG_RISE = 0.85;
/**
 * While the app is moving under the finger it is one compositor layer, and its
 * glass stops blurring what is behind it: a backdrop blur over a framed page,
 * recomputed at every step of a scale, is what a phone cannot keep up with.
 */
const MOVING_SCENE = "will-change-transform [&_*]:![-webkit-backdrop-filter:none] [&_*]:![backdrop-filter:none] [&_iframe]:pointer-events-none";
function dragTransform(drag: HomeDrag): string {
  return `translate(${drag.across * 0.3}px, ${-drag.up * DRAG_RISE}px) scale(${dragScale(drag)})`;
}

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
    /** Opened from its switcher card: it grows from the card, already drawn. */
    fromCard?: boolean;
  }>({
    origin: SCREEN_CENTRE,
    animate: false,
  });
  // Where on the screen the card being opened sat, so the app can grow out of
  // exactly that place.
  const cardFlip = useRef<{ appId: string; x: number; y: number } | null>(null);
  /** Notes where an app's switcher card is; false when it is not showing as one. */
  const rememberCard = useCallback((appId: string) => {
    const scene = sceneOf(appId);
    const screen = scene?.closest('[role="main"]');
    if (!scene || !screen || !scene.closest('[data-testid="ios-switcher"]')) return false;
    const card = scene.getBoundingClientRect();
    const whole = screen.getBoundingClientRect();
    cardFlip.current = { appId, x: card.left - whole.left, y: card.top - whole.top };
    return true;
  }, []);
  const [drag, setDrag] = useState<HomeDrag | null>(null);
  // The scene the finger is moving, which follows it through `--ios-drag`
  // (globals.css) with no render in between.
  const movingScene = useRef<HTMLElement | null>(null);
  const dragKnown = useRef(false);
  const [dragEnds, setDragEnds] = useState(0);
  // Let go of only once what follows the lift has been rendered, so a snap
  // back starts from where the finger left the app.
  useLayoutEffect(() => {
    const scene = movingScene.current;
    if (!scene) return;
    movingScene.current = null;
    delete scene.dataset.iosMoving;
    scene.style.removeProperty("--ios-drag");
  }, [dragEnds]);
  // The last place the finger was, kept past the lift for what follows it.
  const lastDrag = useRef<HomeDrag | null>(null);
  // What the app in front does once the gesture lets go: slide back into
  // place, shrink away to Home, or settle into its switcher card.
  const [settle, setSettle] = useState<
    | { kind: "back" }
    | { kind: "home"; appId: string; transform: string | undefined }
    | { kind: "card"; appId: string; scale: number; offsetY: number }
    | null
  >(null);
  useEffect(() => {
    if (!settle) return;
    const timer = window.setTimeout(() => setSettle(null), SETTLE_MS + 50);
    return () => window.clearTimeout(timer);
  }, [settle]);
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

  // What is waiting in each app, shown on its icon. Messages counts for itself
  // once it is running; until then the count is read from what it has stored.
  const [badges, setBadges] = useState<Record<string, number>>({});
  useEffect(() => {
    const count = getStoredUnreadCount();
    setBadges((current) => (current.messages === undefined ? { ...current, messages: count } : current));
  }, []);
  const onBadge = useCallback((appId: string, count: number) => {
    const safe = Math.max(0, Math.floor(count));
    setBadges((current) => (current[appId] === safe ? current : { ...current, [appId]: safe }));
  }, []);

  const [banner, setBanner] = useState<IOSBanner | null>(null);
  const [messagesSelect, setMessagesSelect] = useState<MessagesConversationSelectRequest | null>(null);
  const dismissBanner = useCallback(() => setBanner(null), []);
  const focusOn = focusMode !== "off";
  // As in Notification Center, a banner says that there is a message and
  // from which thread, never what it says: the threads are AI personas, and
  // their words stay beside the disclosure Messages shows.
  const showMessagesBanner = useCallback(
    (notification: MessagesNotificationPayload, body = "New message") => {
      const messages = getAppConfigOrNull("messages");
      if (!messages || focusOn) return;
      setBanner({
        id: notification.id,
        appId: "messages",
        appIcon: messages.icon,
        title: notification.title,
        body,
        target: notification.conversationId,
        durationMs: notification.durationMs,
      });
    },
    [focusOn],
  );
  // The first visit's nudge, as on the desktop: a while in, a notification
  // says what is in Messages. Once per browser, and not to someone already there.
  const nudge = useRef({ show: showMessagesBanner, messagesInFront: false });
  nudge.current = { show: showMessagesBanner, messagesInFront: state.mode === "app" && activeAppId === "messages" };
  useEffect(() => {
    if (!shouldShowFirstVisitNudge(window.localStorage)) return;
    const notification = buildFirstVisitNotification();
    if (!notification) return;
    const timer = window.setTimeout(() => {
      markFirstVisitNudgeShown(window.localStorage);
      if (nudge.current.messagesInFront) return;
      const unread = getStoredUnreadCount();
      if (unread > 0) nudge.current.show(notification, unread === 1 ? "1 unread message" : `${unread} unread messages`);
    }, FIRST_VISIT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const history = useIOSHistory({
    // Read once, on mount: the scene the tab was restored to.
    initialAppId: activeAppId,
    initialSwitcher: startedInSwitcher,
    onScene: useCallback(
      (appId: string | null, switcher: boolean) => {
        // Back out of the switcher into an app: it grows from its card, as
        // it does when the card is tapped.
        const fromCard = Boolean(appId && !switcher && rememberCard(appId));
        setLaunch({ origin: SCREEN_CENTRE, animate: false, fromCard });
        setCameFrom(null);
        if (switcher) dispatch({ type: "OPEN_SWITCHER" });
        else
          dispatch(appId ? { type: "OPEN_APP", appId } : { type: "GO_HOME" });
      },
      [dispatch, rememberCard],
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
    // An icon opens on `pointerup` too, and its click lands where the app's
    // own controls now are: Safari's dock icon sits over its address capsule.
    setCardShield(true);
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

  // The same click, for what React cannot see it reach: a framed page takes
  // its own clicks, and Safari followed the link under the finger. A sheet of
  // nothing over the app until that click has been and gone.
  const [cardShield, setCardShield] = useState(false);
  useEffect(() => {
    if (!cardShield) return;
    const timer = window.setTimeout(() => setCardShield(false), CARD_OPEN_CLICK_MS);
    return () => window.clearTimeout(timer);
  }, [cardShield]);


  const openFromCard = (appId: string) => {
    cardOpenedAt.current = performance.now();
    setCardShield(true);
    setCameFrom(null);
    rememberCard(appId);
    setLaunch({ origin: SCREEN_CENTRE, animate: false, fromCard: true });
    dispatch({ type: "OPEN_APP", appId });
    history.openApp(appId);
  };

  // The card and the full screen are the same element, laid out at the same
  // size, so opening it is one transform: from where the card was to nothing.
  // Done here, before the browser paints the app at full size, and by hand: a
  // class-driven animation drew one frame in the screen's corner first.
  useLayoutEffect(() => {
    const flip = cardFlip.current;
    if (!flip || inSwitcher || activeAppId !== flip.appId) return;
    cardFlip.current = null;
    const done = () => setLaunch((current) => (current.fromCard ? { ...current, fromCard: false } : current));
    const scene = sceneOf(flip.appId);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!scene || typeof scene.animate !== "function" || still) return done();
    const animation = scene.animate(
      [
        { transformOrigin: "0 0", transform: `translate(${flip.x}px, ${flip.y}px) scale(${SWITCHER_CARD_SCALE})` },
        { transformOrigin: "0 0", transform: "none" },
      ],
      { duration: SETTLE_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    animation.onfinish = done;
    animation.oncancel = done;
  }, [inSwitcher, activeAppId]);

  // The cards are in order of use, so the app just left is the first one, and
  // the switcher opens on it. Without this it kept the place it was last
  // scrolled to, where a different app now sat.
  useLayoutEffect(() => {
    if (!inSwitcher) return;
    document.querySelector('[data-testid="ios-switcher"]')?.scrollTo({ left: 0, behavior: "instant" });
  }, [inSwitcher]);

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
    const from = lastDrag.current;
    lastDrag.current = null;
    const fromApp = state.mode === "app" && !state.overlay && !quickLook ? activeAppId : null;
    if (result === "cancel") {
      if (from && fromApp) setSettle({ kind: "back" });
      return;
    }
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
      if (result === "home") {
        if (fromApp) setSettle({ kind: "home", appId: fromApp, transform: from ? dragTransform(from) : undefined });
        goHome();
      } else {
        if (fromApp) {
          const scale = from ? dragScale(from) : 1;
          setSettle({
            kind: "card",
            appId: fromApp,
            scale: scale / SWITCHER_CARD_SCALE,
            // From where the dragged app's centre was to where the card's is.
            offsetY: from ? (from.height * (1 - scale)) / 2 - from.up * DRAG_RISE : 0,
          });
        }
        openSwitcher();
      }
    } else if (inSwitcher) {
      goHome();
    } else if (result !== "home") {
      openSwitcher();
    }
  };

  const dragging = state.mode === "app" && !state.overlay && drag !== null && drag.up > 0;
  const leavingId = settle?.kind === "home" && atHome ? settle.appId : null;
  // An app that is dark in both appearances takes white status bar glyphs.
  const activeIsDark = Boolean(
    activeAppId && getAppConfigOrNull(activeAppId)?.ios?.darkChrome
  );
  const activeIsLight = Boolean(activeAppId && getAppConfigOrNull(activeAppId)?.ios?.lightChrome);
  const returnApp =
    cameFrom && cameFrom.to === activeAppId && !quickLook ? getAppConfigOrNull(cameFrom.from) : null;

  return (
    <DeviceFrame onGutterChange={setHasGutter}>
      <Wallpaper priority />

      {atHome ? <HomeScreen onOpen={openFromIcon} onOpenToday={() => openPanel("today")} onOpenResume={openResume} badges={badges} /> : null}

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
          const isLeaving = appId === leavingId;
          const settlesIntoCard = inSwitcher && settle?.kind === "card";
          const isMounted = mounted.includes(appId);
          const cardOffset = cardDrag?.appId === appId ? cardDrag.offsetY : 0;
          return (
            <div
              key={appId}
              data-testid={`ios-app-${appId}`}
              className={cn(
                inSwitcher
                  ? cn(
                      "relative shrink-0 snap-center",
                      // The app the gesture let go of settles from where the
                      // finger left it; the others arrive around it.
                      settlesIntoCard && "ease-out animate-in",
                      settlesIntoCard && settle.appId !== appId && "fade-in",
                    )
                  : cn(
                      "absolute inset-0",
                      isLeaving ? "pointer-events-none" : "pointer-events-auto",
                      !isActive && !isLeaving && "hidden",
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
                      animationDuration: `${SETTLE_MS}ms`,
                      ...(settlesIntoCard && settle.appId === appId
                        ? ({
                            "--tw-enter-scale": settle.scale,
                            "--tw-enter-translate-y": `${settle.offsetY}px`,
                          } as CSSProperties)
                        : null),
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
                  app?.ios?.darkChrome ? "bg-black" : app?.ios?.lightChrome ? "bg-white" : "bg-ios-system-background",
                  // A screen on the grouped background says so, and the band
                  // behind the status bar and home indicator follows it.
                  "has-[[data-ios-chrome=grouped]]:bg-ios-system-grouped-background",
                  "dark:has-[[data-ios-chrome=elevated]]:bg-ios-secondary-system-background",
                  inSwitcher
                    ? "pointer-events-none absolute left-0 top-0 origin-top-left overflow-hidden rounded-[2.5rem] shadow-2xl"
                    : "h-full w-full",
                  !inSwitcher &&
                    isActive &&
                    launch.animate &&
                    !dragging &&
                    "duration-300 animate-in fade-in zoom-in-50",
                  !inSwitcher && isActive && launch.fromCard && "overflow-hidden rounded-[2.5rem]",
                  settle?.kind === "back" && isActive && cn("overflow-hidden", MOVING_SCENE),
                  !inSwitcher && isActive && settle?.kind === "back" && "transition-[transform,border-radius] ease-out",
                  isLeaving && MOVING_SCENE,
                  isLeaving && "overflow-hidden ease-in animate-out fade-out fill-mode-forwards",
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
                        // The screen's own size (DeviceFrame), so the app is
                        // laid out in its card exactly as it is full screen.
                        width: `var(--ios-screen-width, ${100 / SWITCHER_CARD_SCALE}%)`,
                        height: `var(--ios-screen-height, ${100 / SWITCHER_CARD_SCALE}%)`,
                        transform: `scale(${SWITCHER_CARD_SCALE})`,
                      }
                    : isLeaving
                      ? ({
                          transformOrigin: "50% 100%",
                          transform: settle?.kind === "home" ? settle.transform : undefined,
                          borderRadius: "2.5rem",
                          animationDuration: `${SETTLE_MS}ms`,
                          "--tw-exit-scale": 0.2,
                          "--tw-exit-translate-y": "-40%",
                        } as CSSProperties)
                      : {
                          transformOrigin:
                            dragging || settle?.kind === "back"
                              ? "50% 100%"
                              : `${launch.origin.x}% ${launch.origin.y}%`,
                          // The drag itself is `[data-ios-moving]` in globals.css.
                          transitionDuration: `${SETTLE_MS}ms`,
                        }),
                }}
              >
                {isMounted ? (
                  <AppBoundary appName={getIOSAppName(app)}>
                    {renderIOSApp(appId, {
                      navigation: history.navigationFor(appId),
                      focusModeActive: focusOn,
                      inFront: isActive && state.mode === "app",
                      onBadge,
                      onMessagesNotification: (notification) => showMessagesBanner(notification),
                      safariPage,
                      messagesSelect,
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
          // No room for it beside the cards on a phone on its side; the chin keeps the way out.
          className="pointer-events-none absolute inset-x-0 z-20 px-8 text-center font-ios text-ios-footnote text-white drop-shadow ios-wide:hidden"
          style={{ bottom: "calc(var(--ios-safe-bottom) + 1.25rem)" }}
        >
          Tap an app to open it. Swipe up for the Home Screen.
          <a href={ARCHIVE_ROOT} data-testid="ios-hint-exit" className="pointer-events-auto mt-1 block underline underline-offset-2">
            Or view as a regular website
          </a>
        </p>
      ) : null}

      {cardShield ? <div aria-hidden data-testid="ios-card-shield" className="absolute inset-0 z-40" /> : null}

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

      {banner ? (
        <NotificationBanner
          banner={banner}
          onDismiss={dismissBanner}
          onOpen={(opened) => {
            setBanner(null);
            setQuickLook(null);
            if (!(state.mode === "app" && activeAppId === opened.appId)) openFromApp(opened.appId);
            // A message's banner opens its conversation. The list stays one
            // Back behind it, so this same tap makes that entry too.
            if (opened.appId === "messages" && opened.target) {
              setMessagesSelect({ conversationId: opened.target, requestId: Date.now() });
              if (history.depthIn("messages") === 0) history.navigationFor("messages").push();
            }
          }}
        />
      ) : null}

      <StatusBar
        overWallpaper={state.mode !== "app" || activeIsDark || state.overlay !== null}
        overLight={activeIsLight && !quickLook && !dragging}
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
        onDrag={(next) => {
          if (!next) {
            dragKnown.current = false;
            setDrag(null);
            setDragEnds((count) => count + 1);
            return;
          }
          lastDrag.current = next;
          // The finger is followed by hand, straight onto the element: a
          // render of the shell and every open app per pointer event made
          // the app trail the finger. React hears of the drag once, when it
          // starts, and again when it ends.
          const scene = state.mode === "app" && !state.overlay && activeAppId ? sceneOf(activeAppId) : null;
          if (scene) {
            // From the touch itself, before the finger moves: the cost of
            // making the layer is paid then, not in the drag's first frames.
            scene.style.setProperty("--ios-drag", dragTransform(next));
            scene.dataset.iosMoving = "";
            movingScene.current = scene;
          }
          // Told as a transition: the render it causes (the shell and every
          // open app) gives way to the finger instead of holding it up.
          if (next.up > 0 && !dragKnown.current) {
            dragKnown.current = true;
            startTransition(() => setDrag(next));
          }
        }}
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
