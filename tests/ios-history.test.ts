import assert from "node:assert/strict";
import test from "node:test";

import {
  type IOSHistory,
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
} from "../lib/ios/history";

/** Home → Safari → two pages deep. */
function browsing(): IOSHistory {
  let history = createIOSHistory();
  history = pushEntry(history, { appId: "safari", depths: {} });
  history = pushEntry(history, { appId: "safari", depths: { safari: 1 } });
  return pushEntry(history, { appId: "safari", depths: { safari: 2 } });
}

test("the shell cannot go back from where it started", () => {
  const history = createIOSHistory();
  assert.equal(canGoBack(history), false);
  assert.equal(previousEntry(history), null);
  assert.equal(canGoBack(pushEntry(history, { appId: "safari", depths: {} })), true);
});

test("entries are numbered by depth", () => {
  assert.deepEqual(
    browsing().entries.map((entry) => entry.iosDepth),
    [0, 1, 2, 3]
  );
});

test("back within an app pops that app's screens", () => {
  const history = browsing();
  const { history: after, effects } = resolvePop(history, history.entries[2]);
  assert.deepEqual(effects, [{ type: "app-back", appId: "safari", steps: 1 }]);
  assert.equal(depthOf(currentEntry(after), "safari"), 1);
});

test("a jump back several entries pops that many screens", () => {
  const history = browsing();
  assert.deepEqual(resolvePop(history, history.entries[1]).effects, [
    { type: "app-back", appId: "safari", steps: 2 },
  ]);
});

test("back from an app's first screen shows the Home Screen", () => {
  let history = createIOSHistory();
  history = pushEntry(history, { appId: "safari", depths: {} });
  assert.deepEqual(resolvePop(history, history.entries[0]).effects, [{ type: "scene", appId: null, switcher: false }]);
});

test("back to an entry where a background app was shallower pops that app too", () => {
  // Safari at its first page, then Files, then Files sends Safari to a page.
  let history = createIOSHistory();
  history = pushEntry(history, { appId: "safari", depths: {} });
  history = pushEntry(history, { appId: "finder", depths: {} });
  history = pushEntry(history, { appId: "safari", depths: { safari: 1 } });
  // The browser restores Safari's framed page as it was under the Files entry,
  // so Safari has to pop to match, as well as Files coming to the front.
  assert.deepEqual(resolvePop(history, history.entries[2]).effects, [
    { type: "app-back", appId: "safari", steps: 1 },
    { type: "scene", appId: "finder", switcher: false },
  ]);
});

test("back from an overlay closes it and nothing else", () => {
  let history = createIOSHistory();
  history = pushEntry(history, { appId: "finder", depths: {} });
  history = pushEntry(history, { appId: "finder", depths: {}, overlay: "quick-look" });
  assert.deepEqual(resolvePop(history, history.entries[1]).effects, [{ type: "close-overlay" }]);
});

test("forward into a deeper screen asks the app to redo it", () => {
  const history = resolvePop(browsing(), browsing().entries[2]).history;
  assert.deepEqual(resolvePop(history, history.entries[3]).effects, [
    { type: "app-forward", appId: "safari", steps: 1 },
  ]);
});

test("pushing after going back drops the forward entries", () => {
  let history = resolvePop(browsing(), browsing().entries[1]).history;
  history = pushEntry(history, { appId: null, depths: {} });
  assert.equal(history.entries.length, 3);
  assert.equal(currentEntry(history).appId, null);
});

test("an entry the shell does not know becomes the new start", () => {
  const stale = { iosDepth: 5, appId: "finder", depths: { finder: 2 } };
  const { history, effects } = resolvePop(browsing(), stale);
  assert.deepEqual(effects, [{ type: "close-overlay" }, { type: "scene", appId: "finder", switcher: false }]);
  assert.equal(canGoBack(history), false);

  const foreign = resolvePop(browsing(), null);
  assert.deepEqual(foreign.effects.at(-1), { type: "scene", appId: null, switcher: false });
  assert.equal(canGoBack(foreign.history), false);
});

test("an entry at a known depth with different contents is not trusted", () => {
  const history = browsing();
  const imposter = { ...history.entries[2], depths: { safari: 7 } };
  assert.equal(canGoBack(resolvePop(history, imposter).history), false);
});

test("an app popping a screen itself rewrites the current entry", () => {
  const history = replaceEntry(browsing(), { appId: "safari", depths: { safari: 1 } });
  assert.deepEqual(currentEntry(history), { iosDepth: 3, appId: "safari", depths: { safari: 1 } });
});

test("history.state is read back strictly", () => {
  const entry = { iosDepth: 2, appId: "safari", depths: { safari: 1 } };
  assert.deepEqual(readEntry({ __NA: true, ios: entry }), entry);
  assert.deepEqual(readEntry({ ios: { ...entry, appId: null, overlay: "quick-look" } }), {
    ...entry,
    appId: null,
    overlay: "quick-look",
  });
  const bad = [
    null,
    undefined,
    "x",
    {},
    { ios: null },
    { ios: { ...entry, iosDepth: -1 } },
    { ios: { ...entry, depths: { safari: 1.5 } } },
    { ios: { ...entry, depths: [1] } },
    { ios: { ...entry, depths: undefined } },
    { ios: { ...entry, appId: 7 } },
  ];
  for (const state of bad) assert.equal(readEntry(state), null);
});

test("the switcher is an entry: Back leaves it, and Back from a card returns to it", () => {
  let history = createIOSHistory();
  history = pushEntry(history, { appId: "safari", depths: {} });
  history = pushEntry(history, { appId: "safari", depths: {}, overlay: "switcher" });
  // Back out of the switcher lands on the app it was opened from.
  assert.deepEqual(resolvePop(history, history.entries[1]).effects, [
    { type: "scene", appId: "safari", switcher: false },
  ]);
  // A card opened from the switcher, then Back: the switcher again.
  history = pushEntry(history, { appId: "finder", depths: {} });
  assert.deepEqual(resolvePop(history, history.entries[2]).effects, [
    { type: "scene", appId: "safari", switcher: true },
  ]);
});

test("leaving the switcher for the app it came from still changes the scene", () => {
  let history = createIOSHistory();
  history = pushEntry(history, { appId: "safari", depths: {}, overlay: "switcher" });
  history = pushEntry(history, { appId: "safari", depths: {} });
  assert.deepEqual(resolvePop(history, history.entries[1]).effects, [
    { type: "scene", appId: "safari", switcher: true },
  ]);
});

test("a closed app is forgotten: no depth, and not the app in front", () => {
  assert.deepEqual(
    withoutApp({ appId: "safari", depths: { safari: 2, finder: 1 }, overlay: "switcher" }, "safari"),
    { appId: null, depths: { finder: 1 }, overlay: "switcher" }
  );
  assert.deepEqual(withoutApp({ appId: "finder", depths: { safari: 2 } }, "safari"), {
    appId: "finder",
    depths: {},
  });
});

test("the switcher overlay survives a round trip through history.state", () => {
  const entry = { iosDepth: 1, appId: "safari", depths: {}, overlay: "switcher" as const };
  assert.deepEqual(readEntry({ ios: entry }), entry);
});

test("a system panel is an entry: Back closes it and Forward shows it again", () => {
  let history = createIOSHistory();
  history = pushEntry(history, { appId: null, depths: {}, overlay: "control-center" });
  const back = resolvePop(history, history.entries[0]);
  assert.deepEqual(back.effects, [{ type: "panel", panel: null }]);
  assert.deepEqual(resolvePop(back.history, history.entries[1]).effects, [
    { type: "panel", panel: "control-center" },
  ]);
});

test("Back to an app's entry from a panel over another scene changes the scene first", () => {
  let history = createIOSHistory();
  history = pushEntry(history, { appId: "notes", depths: {} });
  history = pushEntry(history, { appId: null, depths: {} });
  history = pushEntry(history, { appId: null, depths: {}, overlay: "today" });
  assert.deepEqual(resolvePop(history, history.entries[1]).effects, [
    { type: "scene", appId: "notes", switcher: false },
    { type: "panel", panel: null },
  ]);
});

test("a panel survives a round trip through history.state, and names itself", () => {
  const entry = { iosDepth: 2, appId: "safari", depths: {}, overlay: "notification-center" as const };
  assert.deepEqual(readEntry({ ios: entry }), entry);
  assert.equal(panelOf(entry), "notification-center");
  assert.equal(panelOf({ overlay: "quick-look" }), null);
  assert.equal(panelOf({ overlay: "switcher" }), null);
  assert.equal(panelOf({}), null);
});

test("a shell that starts in the switcher goes back to it from the first app opened", () => {
  let history = createIOSHistory({ appId: null, depths: {}, overlay: "switcher" });
  assert.equal(canGoBack(history), false);
  history = pushEntry(history, { appId: "safari", depths: {} });
  const { effects } = resolvePop(history, history.entries[0]);
  assert.deepEqual(effects, [{ type: "scene", appId: null, switcher: true }]);
});
