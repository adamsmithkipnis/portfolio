/**
 * Update the browser URL bar without triggering Next.js App Router re-renders.
 *
 * Next.js 16 patches pushState/replaceState — unless the state includes
 * `__NA: true`, every call dispatches ACTION_RESTORE which invalidates the
 * router cache and causes a full re-render cascade (visible as a white flash).
 */
export const APP_SHELL_URL_CHANGE_EVENT = "app-shell-url-change";

function dispatchUrlChangeEvent() {
  window.dispatchEvent(new Event(APP_SHELL_URL_CHANGE_EVENT));
}

/** `state` rides along with `__NA`, for callers that keep their own data on the entry. */
export function setUrl(url: string, state?: Record<string, unknown>) {
  window.history.replaceState({ ...state, __NA: true }, "", url);
  dispatchUrlChangeEvent();
}

export function pushUrl(url: string, state?: Record<string, unknown>) {
  window.history.pushState({ ...state, __NA: true }, "", url);
  dispatchUrlChangeEvent();
}
