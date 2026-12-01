"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  IOS_HISTORY_STATE_KEY,
  type IOSHistoryTarget,
  canGoBack,
  createIOSHistory,
  currentEntry,
  depthOf,
  previousEntry,
  pushEntry,
  readEntry,
  replaceEntry,
  resolvePop,
  withoutApp,
} from "@/lib/ios/history";
import { pushUrl, setUrl } from "@/lib/set-url";
import type { IOSAppNavigation } from "@/types/ios";

interface UseIOSHistoryOptions {
  /** The app in front when the shell starts, or null for the Home Screen. */
  initialAppId: string | null;
  /** The browser moved to an entry for this app (null: the Home Screen), or for the App Switcher. */
  onScene: (appId: string | null, switcher: boolean) => void;
  onCloseOverlay: () => void;
}

/**
 * The browser side of lib/ios/history.ts: writes the shell's entries into
 * `history`, follows `popstate`, and hands each app its navigation.
 *
 * Every function here that pushes must be called from inside the visitor's
 * tap, never from an effect or a timer.
 */
export function useIOSHistory({ initialAppId, onScene, onCloseOverlay }: UseIOSHistoryOptions) {
  const mirror = useRef(createIOSHistory({ appId: initialAppId, depths: {} }));
  const backHandlers = useRef<Record<string, () => void>>({});
  const forwardHandlers = useRef<Record<string, () => void>>({});
  const callbacks = useRef({ onScene, onCloseOverlay });
  const [backAvailable, setBackAvailable] = useState(false);

  useEffect(() => {
    callbacks.current = { onScene, onCloseOverlay };
  }, [onScene, onCloseOverlay]);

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
      const current = currentEntry(mirror.current);
      const depths = deeper ? { ...current.depths, [appId]: depthOf(current, appId) + 1 } : current.depths;
      push({ appId, depths });
    },
    [push]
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
    if (current.overlay !== "quick-look") return;
    if (canGoBack(mirror.current)) {
      window.history.back();
      return;
    }
    mirror.current = replaceEntry(mirror.current, { appId: current.appId, depths: current.depths });
    write("replace");
    callbacks.current.onCloseOverlay();
  }, [write]);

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
      closeOverlay,
      openSwitcher,
      forgetApp,
      back,
      backAvailable,
      navigationFor,
    }),
    [openApp, goHome, openOverlay, closeOverlay, openSwitcher, forgetApp, back, backAvailable, navigationFor]
  );
}
