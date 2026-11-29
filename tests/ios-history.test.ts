import assert from "node:assert/strict";
import test from "node:test";

import {
  type IOSHistory,
  canGoBack,
  createIOSHistory,
  currentEntry,
  depthOf,
  previousEntry,
  pushEntry,
  readEntry,
  replaceEntry,
  resolvePop,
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
  assert.deepEqual(resolvePop(history, history.entries[0]).effects, [{ type: "scene", appId: null }]);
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
    { type: "scene", appId: "finder" },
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
  assert.deepEqual(effects, [{ type: "close-overlay" }, { type: "scene", appId: "finder" }]);
  assert.equal(canGoBack(history), false);

  const foreign = resolvePop(browsing(), null);
  assert.deepEqual(foreign.effects.at(-1), { type: "scene", appId: null });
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
