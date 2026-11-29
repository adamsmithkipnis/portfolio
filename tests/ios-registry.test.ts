import assert from "node:assert/strict";
import test from "node:test";

import { APPS } from "../lib/app-config";
import {
  getIOSAppIds,
  getIOSAppName,
  getIOSDockApps,
  getIOSHomeApps,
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

test("every app the iOS shell offers is supported on mobile", () => {
  for (const id of getIOSAppIds()) assert.ok(isAppSupportedOnMobile(id), id);
});

test("an app unsupported on mobile is never placed, whatever its iOS policy says", () => {
  const placed = new Set(getIOSAppIds());
  for (const app of APPS) {
    if (!isAppSupportedOnMobile(app.id)) assert.ok(!placed.has(app.id), app.id);
  }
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
