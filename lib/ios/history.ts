/**
 * The iOS shell's own record of the browser history entries it has created.
 *
 * The visitor's real back gesture is the simulated one (docs/ios-shell.md), so
 * every screen the shell opens is a history entry. Two rules come from real
 * devices:
 *
 * - an entry is pushed only inside the tap that causes it. Safari steps past
 *   entries a page creates on its own;
 * - the shell never goes back past its first entry. The browser cannot tell us
 *   what lies before it, and one step too far leaves the site. So the shell
 *   mirrors what it pushed and only goes back within that.
 *
 * Each entry records how deep every app is, not only the one in front. When
 * the browser moves between entries it also restores whatever a framed page
 * (the Safari app's site) was showing at that entry, whichever app was in
 * front then. Recording all depths lets the shell pop each app to match, where
 * recording one would leave the others out of step.
 *
 * Pure: the browser side lives in components/ios/use-ios-history.ts.
 */

import type { IOSOverlay } from "./scene-state";

/**
 * What is over the entry's app: a Quick Look sheet, a system panel (Control
 * Center, Notification Center, Today View), or the App Switcher, in which case
 * `appId` is the app the switcher was opened from.
 */
export type IOSHistoryOverlay = "quick-look" | "switcher" | IOSOverlay;

const PANELS: readonly string[] = ["notification-center", "control-center", "today", "spotlight"];

/** The system panel an entry shows, if any. */
export function panelOf(entry: { overlay?: IOSHistoryOverlay }): IOSOverlay | null {
  return entry.overlay && PANELS.includes(entry.overlay) ? (entry.overlay as IOSOverlay) : null;
}

export interface IOSHistoryEntry {
  /** Position among the shell's own entries; 0 is where the shell started. */
  iosDepth: number;
  /** The app in front, or null for the Home Screen. */
  appId: string | null;
  /** How many screens deep each app is. An app not listed is at its first screen. */
  depths: Record<string, number>;
  overlay?: IOSHistoryOverlay;
}

export interface IOSHistory {
  entries: IOSHistoryEntry[];
  index: number;
}

export type IOSHistoryTarget = Omit<IOSHistoryEntry, "iosDepth">;

export type IOSPopEffect =
  /** This app should pop `steps` of its own screens. */
  | { type: "app-back"; appId: string; steps: number }
  /** This app should redo `steps` screens it had popped, if it is able to. */
  | { type: "app-forward"; appId: string; steps: number }
  | { type: "close-overlay" }
  /** Show this app, the Home Screen for null, or the App Switcher. */
  | { type: "scene"; appId: string | null; switcher: boolean }
  /** Show this system panel, or none. Comes after any scene change, which closes panels. */
  | { type: "panel"; panel: IOSOverlay | null };

export const IOS_HISTORY_STATE_KEY = "ios";

export function createIOSHistory(start: IOSHistoryTarget = { appId: null, depths: {} }): IOSHistory {
  return { entries: [{ ...start, iosDepth: 0 }], index: 0 };
}

export function currentEntry(history: IOSHistory): IOSHistoryEntry {
  return history.entries[history.index];
}

export function previousEntry(history: IOSHistory): IOSHistoryEntry | null {
  return history.index > 0 ? history.entries[history.index - 1] : null;
}

export function depthOf(entry: IOSHistoryEntry, appId: string): number {
  return entry.depths[appId] ?? 0;
}

/** Whether going back stays within entries the shell made. */
export function canGoBack(history: IOSHistory): boolean {
  return history.index > 0;
}

/** Add an entry after the current one, dropping any forward entries. */
export function pushEntry(history: IOSHistory, target: IOSHistoryTarget): IOSHistory {
  const entries = history.entries.slice(0, history.index + 1);
  entries.push({ ...target, iosDepth: entries.length });
  return { entries, index: entries.length - 1 };
}

/** Change the current entry in place, as when an app pops a screen itself. */
export function replaceEntry(history: IOSHistory, target: IOSHistoryTarget): IOSHistory {
  const entries = history.entries.slice();
  entries[history.index] = { ...target, iosDepth: history.index };
  return { entries, index: history.index };
}

function isDepth(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0;
}

/** Read an entry back out of `history.state`. */
export function readEntry(state: unknown): IOSHistoryEntry | null {
  if (typeof state !== "object" || state === null) return null;
  const value = (state as Record<string, unknown>)[IOS_HISTORY_STATE_KEY];
  if (typeof value !== "object" || value === null) return null;
  const { iosDepth, appId, depths, overlay } = value as Record<string, unknown>;
  if (!isDepth(iosDepth)) return null;
  if (appId !== null && typeof appId !== "string") return null;
  if (typeof depths !== "object" || depths === null || Array.isArray(depths)) return null;
  if (!Object.values(depths).every(isDepth)) return null;
  return {
    iosDepth,
    appId,
    depths: { ...(depths as Record<string, number>) },
    ...(overlay === "quick-look" || overlay === "switcher" || PANELS.includes(overlay as string)
      ? { overlay: overlay as IOSHistoryOverlay }
      : {}),
  };
}

/** Forget an app that was closed: it starts again from its first screen. */
export function withoutApp(target: IOSHistoryTarget, appId: string): IOSHistoryTarget {
  const depths = { ...target.depths };
  delete depths[appId];
  return { ...target, appId: target.appId === appId ? null : target.appId, depths };
}

/** What an entry puts on screen: the switcher, an app, or the Home Screen. */
function sceneOf(entry: { appId: string | null; overlay?: IOSHistoryOverlay }): string {
  if (entry.overlay === "switcher") return "switcher";
  return entry.appId === null ? "home" : `app:${entry.appId}`;
}

function sameEntry(a: IOSHistoryEntry | undefined, b: IOSHistoryEntry): boolean {
  if (!a || a.iosDepth !== b.iosDepth || a.appId !== b.appId || a.overlay !== b.overlay) return false;
  const apps = new Set([...Object.keys(a.depths), ...Object.keys(b.depths)]);
  return [...apps].every((appId) => depthOf(a, appId) === depthOf(b, appId));
}

/**
 * Follow the browser to the entry it has just moved to (back or forward) and
 * say what the shell should do about it, in order.
 *
 * An entry the mirror does not know (left over from before a reload, or not
 * the shell's at all) becomes the new start: the shell shows what it describes
 * and will not go back from it.
 */
export function resolvePop(
  history: IOSHistory,
  arrived: IOSHistoryEntry | null
): { history: IOSHistory; effects: IOSPopEffect[] } {
  const from = currentEntry(history);

  if (!arrived || !sameEntry(history.entries[arrived.iosDepth], arrived)) {
    const start: IOSHistoryTarget = arrived
      ? { appId: arrived.appId, depths: arrived.depths }
      : { appId: null, depths: {} };
    return {
      history: createIOSHistory(start),
      // The scene change closes any panel with it.
      effects: [{ type: "close-overlay" }, { type: "scene", appId: start.appId, switcher: false }],
    };
  }

  const effects: IOSPopEffect[] = [];
  // Every app moves to the depth this entry has it at: back if it was deeper,
  // forward if the entry is (the visitor went back and then forward again).
  for (const appId of new Set([...Object.keys(from.depths), ...Object.keys(arrived.depths)])) {
    const steps = depthOf(from, appId) - depthOf(arrived, appId);
    if (steps > 0) effects.push({ type: "app-back", appId, steps });
    if (steps < 0) effects.push({ type: "app-forward", appId, steps: -steps });
  }
  if (from.overlay === "quick-look" && arrived.overlay !== "quick-look") effects.push({ type: "close-overlay" });
  if (sceneOf(arrived) !== sceneOf(from)) {
    effects.push({ type: "scene", appId: arrived.appId, switcher: arrived.overlay === "switcher" });
  }
  if (panelOf(arrived) !== panelOf(from)) effects.push({ type: "panel", panel: panelOf(arrived) });

  return { history: { entries: history.entries, index: arrived.iosDepth }, effects };
}
