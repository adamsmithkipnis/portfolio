"use client";

import { createContext, useContext, useEffect, useReducer, useState, type Dispatch, type ReactNode } from "react";
import { getIOSAppIds } from "@/lib/app-availability";
import {
  IOS_SCENE_STORAGE_KEY,
  type IOSSceneAction,
  type IOSSceneState,
  createInitialSceneState,
  iosSceneReducer,
  parseSceneState,
  serializeSceneState,
} from "@/lib/ios/scene-state";

interface SceneContextValue {
  state: IOSSceneState;
  dispatch: Dispatch<IOSSceneAction>;
}

const SceneContext = createContext<SceneContextValue | null>(null);

type ProviderAction = IOSSceneAction | { type: "RESTORE"; state: IOSSceneState };

/**
 * What a first visit finds open, most recent first: the site in Safari, with
 * Messages and Files behind it, shown in the App Switcher.
 */
const LANDING_STACK = ["safari", "messages", "finder"] as const;

function createLandingScene(): IOSSceneState {
  const offered = getIOSAppIds();
  return createInitialSceneState({ seedStack: LANDING_STACK.filter((id) => offered.includes(id)) });
}

function reducer(state: IOSSceneState, action: ProviderAction): IOSSceneState {
  return action.type === "RESTORE" ? action.state : iosSceneReducer(state, action);
}

/**
 * Scene state for the iOS shell, kept for the tab in sessionStorage like the
 * desktop's window layout. A tab with nothing saved starts in the App Switcher
 * (`LANDING_STACK`); a reload comes back to the app in front or to Home, never
 * to the switcher. Children render only once the saved scene has been
 * read, so nothing flashes from a default scene to the restored one.
 */
export function IOSSceneProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createLandingScene);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = parseSceneState(window.sessionStorage.getItem(IOS_SCENE_STORAGE_KEY), getIOSAppIds());
      // A reload should not come back locked or mid-switch.
      if (saved) dispatch({ type: "RESTORE", state: { ...saved, mode: saved.mode === "app" ? "app" : "home" } });
    } catch {
      // No storage: the scene just does not survive a reload.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.sessionStorage.setItem(IOS_SCENE_STORAGE_KEY, serializeSceneState(state));
    } catch {
      // See above.
    }
  }, [ready, state]);

  if (!ready) return null;
  return <SceneContext.Provider value={{ state, dispatch }}>{children}</SceneContext.Provider>;
}

export function useIOSScene(): SceneContextValue {
  const value = useContext(SceneContext);
  if (!value) throw new Error("useIOSScene must be used inside IOSSceneProvider");
  return value;
}
