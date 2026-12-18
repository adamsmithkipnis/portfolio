import assert from "node:assert/strict";
import test from "node:test";

import { APPS } from "../lib/app-config";
import {
  getIOSAppIds,
  getIOSAppName,
  getIOSDockApps,
  getIOSHomeApps,
  isAppVisibleInFinderApplications,
  isAppSupportedOnMobile,
} from "../lib/app-availability";

test("the iOS dock holds at most four apps, in order", () => {
  const dock = getIOSDockApps();
  assert.ok(dock.length >= 1 && dock.length <= 4);
  assert.deepEqual(
    dock.map((app) => app.ios?.order),
    dock.map((app) => app.ios?.order).sort((a, b) => (a ?? 0) - (b ?? 0))
  );
});

test("no app is both in the dock and on the Home Screen", () => {
  const ids = getIOSAppIds();
  assert.equal(new Set(ids).size, ids.length);
});

test("the iOS policy alone places an app; the old mobile shell's support flag does not", () => {
  const placed = new Set(getIOSAppIds());
  for (const app of APPS) {
    const wanted = app.ios?.placement === "dock" || app.ios?.placement === "home";
    assert.equal(placed.has(app.id), wanted, app.id);
  }
});

test("Weather is on the iOS Home Screen though the old mobile shell leaves it out", () => {
  assert.ok(getIOSHomeApps().some((app) => app.id === "weather"));
  assert.equal(isAppSupportedOnMobile("weather"), false);
});

test("Finder is Files on iOS; other apps keep their names", () => {
  const finder = APPS.find((app) => app.id === "finder");
  const safari = APPS.find((app) => app.id === "safari");
  assert.ok(finder && safari);
  assert.equal(getIOSAppName(finder), "Files");
  assert.equal(getIOSAppName(safari), "Safari");
});

test("dock and Home Screen positions are unique", () => {
  for (const apps of [getIOSDockApps(), getIOSHomeApps()]) {
    const orders = apps.map((app) => app.ios?.order);
    assert.equal(new Set(orders).size, orders.length);
  }
});

test("inside the iOS shell, Files lists only apps the shell can open", () => {
  const placed = new Set(getIOSAppIds());
  for (const app of APPS) {
    if (isAppVisibleInFinderApplications(app, "ios")) assert.ok(placed.has(app.id), app.id);
  }
  const terminal = APPS.find((app) => app.id === "iterm");
  assert.ok(terminal);
  assert.equal(isAppVisibleInFinderApplications(terminal, "ios"), false);
});
