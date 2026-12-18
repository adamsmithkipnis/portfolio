/**
 * Gesture recognition for the iOS shell, as pure functions over pointer
 * samples so it runs under `node --test` with no DOM.
 *
 * The shell's gestures start in strips the shell owns *inside* the viewport
 * (the simulated home indicator and status bar), never on the physical screen
 * edge, which belongs to the visitor's real OS and browser. See
 * docs/ios-shell.md.
 *
 * Every threshold here is hand-seeded and tuned by feel against a real iPhone.
 * None of them is a measured or published iOS value.
 */

export interface GestureSample {
  x: number;
  y: number;
  /** Milliseconds, from any monotonic clock (`event.timeStamp`). */
  t: number;
}

export type HomeGestureResult = "home" | "switcher" | "tap" | "cancel";
export type PullDownResult = "open" | "tap" | "cancel";
export type TopEdgeTarget = "notification-center" | "control-center";
export type EdgeBackResult = "back" | "cancel";
export type PageSwipeResult = "previous" | "next" | "cancel";
export type CardGestureResult = "open" | "close" | "cancel";

export const GESTURE_TUNING = {
  /** Movement under this is a tap, not a drag. */
  tapSlopPx: 8,
  tapMaxMs: 300,
  /** Samples older than this are ignored when measuring release velocity. */
  velocityWindowMs: 100,
  /** Upward release speed that counts as a flick. */
  flickVelocityPxPerMs: 0.5,
  /** A flick goes Home only from this far up the screen; a shorter one opens the switcher. */
  homeTravelFraction: 0.35,
  /** Shorter drags than this snap back. */
  minTravelPx: 24,
  /** A finger held this still for this long, mid-drag, has asked for the switcher. */
  pauseMs: 150,
  /** A pull-down opens its panel past this fraction of the viewport. */
  pullOpenFraction: 0.18,
  /** The Control Center corner, as a fraction of the status bar's width. */
  controlCenterFraction: 1 / 3,
  /** A slow drag in from the left edge goes back past this distance. */
  edgeBackTravelPx: 64,
  /** A slow drag up on a switcher card closes the app past this distance. */
  cardCloseTravelPx: 90,
} as const;

/**
 * px/ms along y at release, over the last `velocityWindowMs` of movement;
 * positive is downward.
 *
 * Measured up to when the finger last moved, not to when the lift was
 * reported: on a busy page the lift can arrive tens of milliseconds after the
 * final move, and measuring to it would read a flick as a standstill. A gap of
 * `pauseMs` or more is a real pause, and reads as zero.
 */
function releaseVelocity(samples: readonly GestureSample[], axis: "x" | "y"): number {
  if (samples.length < 2) return 0;
  const final = samples[samples.length - 1];

  // The first sample already at the final position: where movement ended.
  let end = samples.length - 1;
  while (end > 0 && samples[end - 1].x === final.x && samples[end - 1].y === final.y) end--;
  if (end === 0) return 0;
  const last = samples[end];
  if (final.t - last.t >= GESTURE_TUNING.pauseMs) return 0;

  let first = last;
  for (let i = end - 1; i >= 0; i--) {
    if (last.t - samples[i].t > GESTURE_TUNING.velocityWindowMs) break;
    first = samples[i];
  }
  const dt = last.t - first.t;
  return dt > 0 ? (last[axis] - first[axis]) / dt : 0;
}

export function releaseVelocityY(samples: readonly GestureSample[]): number {
  return releaseVelocity(samples, "y");
}

/** As `releaseVelocityY`, along x; positive is rightward. */
export function releaseVelocityX(samples: readonly GestureSample[]): number {
  return releaseVelocity(samples, "x");
}

function isTap(samples: readonly GestureSample[]): boolean {
  const first = samples[0];
  const last = samples[samples.length - 1];
  const moved = samples.some(
    (s) => Math.hypot(s.x - first.x, s.y - first.y) > GESTURE_TUNING.tapSlopPx
  );
  return !moved && last.t - first.t <= GESTURE_TUNING.tapMaxMs;
}

/**
 * What a drag that began on the home indicator means once the finger lifts.
 *
 * A flick that is still moving up at release, from far enough up the screen,
 * goes home. Slowing to a stop first opens the App Switcher, however far the
 * finger travelled, and so does a short swipe let go of early, however fast.
 * Anything under the minimum, or moving back down at release, snaps back to
 * the app.
 */
export function resolveHomeGesture(
  samples: readonly GestureSample[],
  viewportHeight: number
): HomeGestureResult {
  if (samples.length === 0) return "cancel";
  if (isTap(samples)) return "tap";

  const travelUp = samples[0].y - samples[samples.length - 1].y;
  const velocityUp = -releaseVelocityY(samples);

  if (velocityUp <= -GESTURE_TUNING.flickVelocityPxPerMs) return "cancel";
  if (travelUp < GESTURE_TUNING.minTravelPx) return "cancel";
  const farEnough = travelUp >= viewportHeight * GESTURE_TUNING.homeTravelFraction;
  return velocityUp >= GESTURE_TUNING.flickVelocityPxPerMs && farEnough ? "home" : "switcher";
}

/**
 * Whether a drag in progress has paused long enough to mean "switcher", so the
 * shell can show the card settle before the finger lifts. A still finger sends
 * no pointer events, so the caller polls this with the current time.
 */
export function isHomeGesturePaused(samples: readonly GestureSample[], now: number): boolean {
  if (samples.length === 0) return false;
  const last = samples[samples.length - 1];
  if (samples[0].y - last.y < GESTURE_TUNING.minTravelPx) return false;

  // When the finger last moved beyond the slop from where it is now.
  let stillSince = samples[0].t;
  for (let i = samples.length - 1; i >= 0; i--) {
    if (Math.hypot(samples[i].x - last.x, samples[i].y - last.y) > GESTURE_TUNING.tapSlopPx) {
      stillSince = samples[i + 1].t;
      break;
    }
  }
  return now - stillSince >= GESTURE_TUNING.pauseMs;
}

/** How far up the home gesture has dragged, 0 at rest to 1 at the top. */
export function homeGestureProgress(
  samples: readonly GestureSample[],
  viewportHeight: number
): number {
  if (samples.length === 0 || viewportHeight <= 0) return 0;
  const travelUp = samples[0].y - samples[samples.length - 1].y;
  return Math.min(1, Math.max(0, travelUp / viewportHeight));
}

/** Which panel a drag from the status bar opens: the right corner is Control Center. */
export function topEdgeTarget(startX: number, width: number): TopEdgeTarget {
  return startX >= width * (1 - GESTURE_TUNING.controlCenterFraction)
    ? "control-center"
    : "notification-center";
}

/** What a downward drag (status bar panels, Spotlight) means once the finger lifts. */
export function resolvePullDown(
  samples: readonly GestureSample[],
  viewportHeight: number
): PullDownResult {
  if (samples.length === 0) return "cancel";
  if (isTap(samples)) return "tap";

  const travelDown = samples[samples.length - 1].y - samples[0].y;
  const velocityDown = releaseVelocityY(samples);

  if (velocityDown <= -GESTURE_TUNING.flickVelocityPxPerMs) return "cancel";
  if (travelDown < GESTURE_TUNING.minTravelPx) return "cancel";
  if (velocityDown >= GESTURE_TUNING.flickVelocityPxPerMs) return "open";
  return travelDown >= viewportHeight * GESTURE_TUNING.pullOpenFraction ? "open" : "cancel";
}

/**
 * What a drag in from the simulated screen's left edge means once the finger
 * lifts. Only used where that edge is well clear of the real screen's edge (a
 * phone-sized frame on a tablet); on a phone the visitor's own back swipe does
 * this job, and answering it twice would go back twice.
 */
export function resolveEdgeBack(samples: readonly GestureSample[]): EdgeBackResult {
  if (samples.length < 2) return "cancel";
  const first = samples[0];
  const last = samples[samples.length - 1];
  const travelRight = last.x - first.x;
  const drift = Math.abs(last.y - first.y);
  const velocityRight = releaseVelocityX(samples);

  if (travelRight < GESTURE_TUNING.minTravelPx || drift > travelRight) return "cancel";
  if (velocityRight <= -GESTURE_TUNING.flickVelocityPxPerMs) return "cancel";
  if (velocityRight >= GESTURE_TUNING.flickVelocityPxPerMs) return "back";
  return travelRight >= GESTURE_TUNING.edgeBackTravelPx ? "back" : "cancel";
}

/**
 * A sideways swipe between Home Screen pages: rightward goes to the page
 * before (Today View sits before the first page), leftward to the one after.
 * It starts on the page itself, well inside the frame, never at a screen edge.
 */
export function resolvePageSwipe(samples: readonly GestureSample[]): PageSwipeResult {
  if (resolveEdgeBack(samples) === "back") return "previous";
  const mirrored = samples.map((sample) => ({ ...sample, x: -sample.x }));
  return resolveEdgeBack(mirrored) === "back" ? "next" : "cancel";
}

/**
 * What a touch on an App Switcher card means once the finger lifts: a tap
 * opens the app, a drag or flick upward closes it. Sideways movement never
 * gets here; the row of cards scrolls natively.
 */
export function resolveCardGesture(samples: readonly GestureSample[]): CardGestureResult {
  if (samples.length === 0) return "cancel";
  if (isTap(samples)) return "open";

  const travelUp = samples[0].y - samples[samples.length - 1].y;
  const velocityUp = -releaseVelocityY(samples);

  if (velocityUp <= -GESTURE_TUNING.flickVelocityPxPerMs) return "cancel";
  if (travelUp < GESTURE_TUNING.minTravelPx) return "cancel";
  if (velocityUp >= GESTURE_TUNING.flickVelocityPxPerMs) return "close";
  return travelUp >= GESTURE_TUNING.cardCloseTravelPx ? "close" : "cancel";
}
