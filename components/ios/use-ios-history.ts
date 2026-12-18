"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  IOS_HISTORY_STATE_KEY,
  type IOSHistoryTarget,
  canGoBack,
  createIOSHistory,
  currentEntry,
  depthOf,
  panelOf,
  previousEntry,
  pushEntry,
  readEntry,
  replaceEntry,
  resolvePop,
  withoutApp,
} from "@/lib/ios/history";
import type { IOSOverlay } from "@/lib/ios/scene-state";
import { pushUrl, setUrl } from "@/lib/set-url";
import type { IOSAppNavigation } from "@/types/ios";

interface UseIOSHistoryOptions {
  /** The app in front when the shell starts, or null for the Home Screen. */
  initialAppId: string | null;
  /** The shell starts in the App Switcher (a first visit), so the first entry is the switcher's. */
  initialSwitcher?: boolean;
  /** The browser moved to an entry for this app (null: the Home Screen), or for the App Switcher. */
  onScene: (appId: string | null, switcher: boolean) => void;
  onCloseOverlay: () => void;
  /** The browser moved to an entry with this system panel over it, or with none. */
  onPanel: (panel: IOSOverlay | null) => void;
}

/**
 * The browser side of lib/ios/history.ts: writes the shell's entries into
 * `history`, follows `popstate`, and hands each app its navigation.
 *
 * Every function here that pushes must be called from inside the visitor's
 * tap, never from an effect or a timer.
 */
export function useIOSHistory({ initialAppId, initialSwitcher = false, onScene, onCloseOverlay, onPanel }: UseIOSHistoryOptions) {
  const mirror = useRef(createIOSHistory({ appId: initialAppId, depths: {}, ...(initialSwitcher ? { overlay: "switcher" as const } : {}) }));
  const backHandlers = useRef<Record<string, () => void>>({});
  const forwardHandlers = useRef<Record<string, () => void>>({});
  const callbacks = useRef({ onScene, onCloseOverlay, onPanel });
  const [backAvailable, setBackAvailable] = useState(false);
  // A dismissal asked for twice before the browser has moved (a swipe and the
  // click after it) must go back once, not twice.
  const closing = useRef(false);

  useEffect(() => {
    callbacks.current = { onScene, onCloseOverlay, onPanel };
  }, [onScene, onCloseOverlay, onPanel]);

  const write = useCallback((mode: "push" | "replace") => {
    const url = `${window.location.pathname}${window.location.search}`;
    const state = { [IOS_HISTORY_STATE_KEY]: currentEntry(mirror.current) };
    if (mode === "push") pushUrl(url, state);
    else setUrl(url, state);
    setBackAvailable(canGoBack(mirror.current));
  }, []);

  const push = useCallback(
    (target: IOSHistoryTarget) => {
      mirror.current = pushEntry(mirror.current, target);
      write("push");
    },
    [write]
  );

  useEffect(() => {
    write("replace");

    const onPopState = (event: PopStateEvent) => {
      closing.current = false;
      const arrived = readEntry(event.state);
      const { history, effects } = resolvePop(mirror.current, arrived);
      mirror.current = history;
      // An entry the mirror did not know became the new start; label it so.
      if (!arrived || arrived.iosDepth !== history.index) write("replace");
      else setBackAvailable(canGoBack(history));

      for (const effect of effects) {
        if (effect.type === "app-back") {
          for (let step = 0; step < effect.steps; step++) backHandlers.current[effect.appId]?.();
        } else if (effect.type === "app-forward") {
          for (let step = 0; step < effect.steps; step++) forwardHandlers.current[effect.appId]?.();
        } else if (effect.type === "close-overlay") {
          callbacks.current.onCloseOverlay();
        } else if (effect.type === "panel") {
          callbacks.current.onPanel(effect.panel);
        } else {
          callbacks.current.onScene(effect.appId, effect.switcher);
        }
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [write]);

  /**
   * `deeper`: the app is already running and is being sent to a new screen by
   * this same tap (Files opening a page in Safari), so it is one screen deeper.
   */
  const openApp = useCallback(
    (appId: string, { deeper = false }: { deeper?: boolean } = {}) => {
      let current = currentEntry(mirror.current);
      // Opened from a system panel (a widget, a notification): the panel is
      // gone for good, so Back from the app must not land on its entry.
      if (panelOf(current)) {
        mirror.current = replaceEntry(mirror.current, { appId: current.appId, depths: current.depths });
        write("replace");
        current = currentEntry(mirror.current);
        // The panel was over this very app: it is already the entry we are on.
        if (current.appId === appId && !deeper) return;
      }
      const depths = deeper ? { ...current.depths, [appId]: depthOf(current, appId) + 1 } : current.depths;
      push({ appId, depths });
    },
    [push, write]
  );

  const goHome = useCallback(() => {
    const current = currentEntry(mirror.current);
    if (current.appId === null && !current.overlay) return;
    push({ appId: null, depths: current.depths });
  }, [push]);

  const openOverlay = useCallback(() => {
    const { appId, depths } = currentEntry(mirror.current);
    push({ appId, depths, overlay: "quick-look" });
  }, [push]);

  const openPanel = useCallback(
    (panel: IOSOverlay) => {
      const { appId, depths, overlay } = currentEntry(mirror.current);
      if (overlay === "switcher") return;
      if (overlay) {
        // The entry says something is open that is not (the visitor came
        // forward to it): it becomes the panel's entry.
        mirror.current = replaceEntry(mirror.current, { appId, depths, overlay: panel });
        write("replace");
        return;
      }
      push({ appId, depths, overlay: panel });
    },
    [push, write]
  );

  const openSwitcher = useCallback(() => {
    const { appId, depths, overlay } = currentEntry(mirror.current);
    if (overlay === "switcher") return;
    push({ appId, depths, overlay: "switcher" });
  }, [push]);

  /** An app was closed from the switcher: the entry we are on forgets it. */
  const forgetApp = useCallback(
    (appId: string) => {
      const { appId: front, depths, overlay } = currentEntry(mirror.current);
      mirror.current = replaceEntry(
        mirror.current,
        withoutApp({ appId: front, depths, ...(overlay ? { overlay } : {}) }, appId)
      );
      write("replace");
    },
    [write]
  );

  const closeOverlay = useCallback(() => {
    const current = currentEntry(mirror.current);
    const panel = panelOf(current);
    if (current.overlay !== "quick-look" && !panel) return;
    if (canGoBack(mirror.current)) {
      if (closing.current) return;
      closing.current = true;
      window.history.back();
      return;
    }
    mirror.current = replaceEntry(mirror.current, { appId: current.appId, depths: current.depths });
    write("replace");
    if (panel) callbacks.current.onPanel(null);
    else callbacks.current.onCloseOverlay();
  }, [write]);

  /** How many screens deep the entry we are on has this app. */
  const depthIn = useCallback((appId: string) => depthOf(currentEntry(mirror.current), appId), []);

  /** Browser back, but never past the shell's own first entry. */
  const back = useCallback(() => {
    if (canGoBack(mirror.current)) window.history.back();
  }, []);

  const navigations = useRef<Record<string, IOSAppNavigation>>({});
  const navigationFor = useCallback(
    (appId: string): IOSAppNavigation => {
      navigations.current[appId] ??= {
        push: () => {
          const current = currentEntry(mirror.current);
          push({ appId, depths: { ...current.depths, [appId]: depthOf(current, appId) + 1 } });
        },
        back: () => {
          const current = currentEntry(mirror.current);
          const previous = previousEntry(mirror.current);
          const depth = depthOf(current, appId);
          if (depth === 0) return;
          // The entry behind is exactly this screen's predecessor: let the
          // browser go there, and the pop arrives through `popstate`.
          const onlyThisAppDiffers =
            previous !== null &&
            !previous.overlay &&
            previous.appId === current.appId &&
            depthOf(previous, appId) === depth - 1 &&
            Object.keys({ ...previous.depths, ...current.depths }).every(
              (id) => id === appId || depthOf(previous, id) === depthOf(current, id)
            );
          if (onlyThisAppDiffers) {
            window.history.back();
            return;
          }
          // Otherwise (the visitor went Home and came back, say) pop the
          // screen without moving the browser, and correct the entry we are on.
          backHandlers.current[appId]?.();
          mirror.current = replaceEntry(mirror.current, {
            appId: current.appId,
            depths: { ...current.depths, [appId]: depth - 1 },
            ...(current.overlay ? { overlay: current.overlay } : {}),
          });
          write("replace");
        },
        onBack: (handler) => {
          backHandlers.current[appId] = handler;
          return () => {
            if (backHandlers.current[appId] === handler) delete backHandlers.current[appId];
          };
        },
        onForward: (handler) => {
          forwardHandlers.current[appId] = handler;
          return () => {
            if (forwardHandlers.current[appId] === handler) delete forwardHandlers.current[appId];
          };
        },
      };
      return navigations.current[appId];
    },
    [push, write]
  );

  return useMemo(
    () => ({
      openApp,
      goHome,
      openOverlay,
      openPanel,
      closeOverlay,
      openSwitcher,
      forgetApp,
      back,
      backAvailable,
      navigationFor,
      depthIn,
    }),
    [depthIn, openApp, goHome, openOverlay, openPanel, closeOverlay, openSwitcher, forgetApp, back, backAvailable, navigationFor]
  );
}
