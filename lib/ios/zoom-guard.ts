/**
 * Keep the visitor's browser from zooming the page out from under the
 * simulated phone. Findings from real devices are in docs/ios-shell.md:
 *
 * - `touch-action: pan-x pan-y` on the shell root stops pinch and double-tap
 *   zoom on the shell's own content everywhere tested;
 * - WebKit does not carry that into an iframe, so a framed document needs it
 *   set on its own root, its pinch gesture events cancelled, and the second
 *   tap of a double-tap cancelled, since `touch-action` alone still let a
 *   double-tap zoom there.
 */

const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_SLOP_PX = 30;

function prevent(event: Event) {
  event.preventDefault();
}

/** Cancel WebKit's pinch gesture events. Returns an undo. */
export function blockPinchGesture(target: Document): () => void {
  target.addEventListener("gesturestart", prevent, { passive: false });
  target.addEventListener("gesturechange", prevent, { passive: false });
  return () => {
    target.removeEventListener("gesturestart", prevent);
    target.removeEventListener("gesturechange", prevent);
  };
}

/** Everything a same-origin framed document needs to stay at 1×. Returns an undo. */
export function lockFramedZoom(framed: Document): () => void {
  const root = framed.documentElement;
  const previousTouchAction = root.style.touchAction;
  root.style.touchAction = "pan-x pan-y";
  const unblockPinch = blockPinchGesture(framed);

  let last = { time: 0, x: 0, y: 0 };
  const onTouchEnd = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!touch || event.touches.length > 0) return;
    const isSecondTap =
      event.timeStamp - last.time < DOUBLE_TAP_MS &&
      Math.hypot(touch.clientX - last.x, touch.clientY - last.y) < DOUBLE_TAP_SLOP_PX;
    last = { time: event.timeStamp, x: touch.clientX, y: touch.clientY };
    if (isSecondTap && event.cancelable) event.preventDefault();
  };
  framed.addEventListener("touchend", onTouchEnd, { passive: false });

  return () => {
    root.style.touchAction = previousTouchAction;
    unblockPinch();
    framed.removeEventListener("touchend", onTouchEnd);
  };
}
