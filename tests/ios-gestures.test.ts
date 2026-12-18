import assert from "node:assert/strict";
import test from "node:test";

import {
  type GestureSample,
  homeGestureProgress,
  isHomeGesturePaused,
  releaseVelocityY,
  resolveCardGesture,
  resolveEdgeBack,
  resolveHomeGesture,
  resolvePageSwipe,
  resolvePullDown,
  topEdgeTarget,
} from "../lib/ios/gestures";

const VIEWPORT = 800;

/** A straight vertical drag from `fromY` to `toY` over `ms`, sampled every 10ms. */
function drag(fromY: number, toY: number, ms: number): GestureSample[] {
  const steps = Math.max(1, Math.round(ms / 10));
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: 200,
    y: fromY + ((toY - fromY) * i) / steps,
    t: (ms * i) / steps,
  }));
}

/** Hold still at the end of a drag, as a finger pausing before it lifts. */
function thenHold(samples: GestureSample[], ms: number): GestureSample[] {
  const last = samples[samples.length - 1];
  return [...samples, { ...last, t: last.t + ms / 2 }, { ...last, t: last.t + ms }];
}

test("a touch that does not move is a tap", () => {
  assert.equal(resolveHomeGesture([{ x: 200, y: 790, t: 0 }, { x: 201, y: 789, t: 80 }], VIEWPORT), "tap");
  assert.equal(resolvePullDown([{ x: 20, y: 10, t: 0 }, { x: 20, y: 12, t: 90 }], VIEWPORT), "tap");
});

test("a long press without movement is not a tap", () => {
  assert.equal(resolveHomeGesture([{ x: 200, y: 790, t: 0 }, { x: 200, y: 790, t: 900 }], VIEWPORT), "cancel");
});

test("a fast upward flick from far enough up goes home", () => {
  assert.equal(resolveHomeGesture(drag(790, 450, 150), VIEWPORT), "home");
});

test("a short swipe let go of early opens the switcher, however fast", () => {
  assert.equal(resolveHomeGesture(drag(790, 690, 100), VIEWPORT), "switcher");
  // A quarter of the screen went Home once; it was too easy to do by accident.
  assert.equal(resolveHomeGesture(drag(790, 590, 100), VIEWPORT), "switcher");
  assert.equal(resolveHomeGesture(drag(790, 740, 40), VIEWPORT), "switcher");
});

test("a slow short drag that pauses opens the switcher", () => {
  assert.equal(resolveHomeGesture(thenHold(drag(790, 600, 600), 200), VIEWPORT), "switcher");
});

test("a slow drag most of the way up still opens the switcher", () => {
  assert.equal(resolveHomeGesture(thenHold(drag(790, 150, 1500), 200), VIEWPORT), "switcher");
});

test("lifting without a pause while still moving up goes home", () => {
  assert.equal(resolveHomeGesture(drag(790, 400, 500), VIEWPORT), "home");
});

test("a pause registers mid-drag once the finger has been still long enough", () => {
  const moving = drag(790, 500, 400);
  const end = moving[moving.length - 1].t;
  assert.equal(isHomeGesturePaused(moving, end), false);
  assert.equal(isHomeGesturePaused(moving, end + 100), false);
  assert.equal(isHomeGesturePaused(moving, end + 200), true);
});

test("a finger resting on the indicator without dragging up has not paused", () => {
  assert.equal(isHomeGesturePaused([{ x: 200, y: 790, t: 0 }], 2000), false);
  assert.equal(isHomeGesturePaused([], 2000), false);
});

test("jitter within the slop does not reset a pause", () => {
  const moving = drag(790, 500, 400);
  const end = moving[moving.length - 1];
  const jitter = [...moving, { x: end.x + 2, y: end.y - 3, t: end.t + 120 }];
  assert.equal(isHomeGesturePaused(jitter, end.t + 200), true);
});

test("a lift reported late does not turn a flick into a pause", () => {
  const flick = drag(790, 450, 110);
  const end = flick[flick.length - 1];
  assert.equal(resolveHomeGesture([...flick, { ...end, t: end.t + 80 }], VIEWPORT), "home");
  assert.equal(resolveHomeGesture([...flick, { ...end, t: end.t + 200 }], VIEWPORT), "switcher");
});

test("a drag too short to mean anything snaps back", () => {
  assert.equal(resolveHomeGesture(thenHold(drag(790, 775, 400), 200), VIEWPORT), "cancel");
});

test("dragging up then flicking back down cancels", () => {
  const up = drag(790, 500, 400);
  const down = drag(500, 620, 100).map((s) => ({ ...s, t: s.t + 400 }));
  assert.equal(resolveHomeGesture([...up, ...down.slice(1)], VIEWPORT), "cancel");
});

test("release velocity only looks at the end of the drag", () => {
  const samples = thenHold(drag(790, 400, 200), 300);
  assert.equal(releaseVelocityY(samples), 0);
  assert.ok(releaseVelocityY(drag(790, 690, 100)) < -0.5);
});

test("progress follows the finger and is clamped", () => {
  assert.equal(homeGestureProgress(drag(800, 400, 300), VIEWPORT), 0.5);
  assert.equal(homeGestureProgress(drag(700, 780, 300), VIEWPORT), 0);
  assert.equal(homeGestureProgress([], VIEWPORT), 0);
});

test("the right corner of the status bar is Control Center", () => {
  assert.equal(topEdgeTarget(20, 390), "notification-center");
  assert.equal(topEdgeTarget(195, 390), "notification-center");
  assert.equal(topEdgeTarget(300, 390), "control-center");
});

test("a pull-down opens past its threshold or on a flick, and cancels otherwise", () => {
  assert.equal(resolvePullDown(thenHold(drag(10, 200, 500), 200), VIEWPORT), "open");
  assert.equal(resolvePullDown(drag(10, 90, 100), VIEWPORT), "open");
  assert.equal(resolvePullDown(thenHold(drag(10, 80, 500), 200), VIEWPORT), "cancel");
  assert.equal(resolvePullDown(drag(200, 100, 100), VIEWPORT), "cancel");
});

/** A straight horizontal drag from `fromX` to `toX` over `ms`, drifting `dy` vertically. */
function swipe(fromX: number, toX: number, ms: number, dy = 0): GestureSample[] {
  const steps = Math.max(1, Math.round(ms / 10));
  return Array.from({ length: steps + 1 }, (_, i) => ({
    x: fromX + ((toX - fromX) * i) / steps,
    y: 400 + (dy * i) / steps,
    t: (ms * i) / steps,
  }));
}

test("an edge swipe goes back on a quick flick or a long enough drag", () => {
  assert.equal(resolveEdgeBack(swipe(5, 60, 60)), "back");
  assert.equal(resolveEdgeBack(thenHold(swipe(5, 120, 600), 200)), "back");
});

test("an edge swipe that is short, vertical, or reversed does nothing", () => {
  assert.equal(resolveEdgeBack(thenHold(swipe(5, 45, 500), 200)), "cancel");
  assert.equal(resolveEdgeBack(swipe(5, 15, 30)), "cancel");
  assert.equal(resolveEdgeBack(swipe(5, 80, 300, 200)), "cancel");
  const out = swipe(5, 150, 300);
  const backIn = swipe(150, 60, 100).map((s) => ({ ...s, t: s.t + 300 }));
  assert.equal(resolveEdgeBack([...out, ...backIn.slice(1)]), "cancel");
  assert.equal(resolveEdgeBack([{ x: 5, y: 400, t: 0 }]), "cancel");
});

test("a switcher card opens on a tap and closes on a drag or flick upward", () => {
  assert.equal(resolveCardGesture([{ x: 200, y: 400, t: 0 }, { x: 201, y: 399, t: 90 }]), "open");
  assert.equal(resolveCardGesture(thenHold(drag(500, 380, 500), 200)), "close");
  assert.equal(resolveCardGesture(drag(500, 440, 70)), "close");
});

test("a short or downward drag on a switcher card leaves it open", () => {
  assert.equal(resolveCardGesture(thenHold(drag(500, 450, 400), 200)), "cancel");
  assert.equal(resolveCardGesture(drag(400, 520, 100)), "cancel");
  assert.equal(resolveCardGesture([{ x: 200, y: 400, t: 0 }, { x: 200, y: 400, t: 900 }]), "cancel");
  assert.equal(resolveCardGesture([]), "cancel");
});

test("a sideways swipe on a Home Screen page turns it, either way", () => {
  assert.equal(resolvePageSwipe(swipe(100, 300, 200)), "previous");
  assert.equal(resolvePageSwipe(swipe(300, 100, 200)), "next");
  // Too short and slow, or more vertical than sideways, turns nothing.
  assert.equal(resolvePageSwipe(swipe(100, 130, 400)), "cancel");
  assert.equal(resolvePageSwipe(swipe(100, 180, 200, 200)), "cancel");
  assert.equal(resolvePageSwipe([{ x: 100, y: 100, t: 0 }]), "cancel");
});
