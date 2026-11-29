/**
 * What the iOS shell gives an app so that the app's own screens take part in
 * browser history without the app touching `history` (docs/ios-shell.md).
 */
export interface IOSAppNavigation {
  /**
   * Record that the app moved one screen deeper. Call it inside the tap that
   * caused the move: Safari ignores history entries made any other way.
   */
  push: () => void;
  /**
   * Go back one screen. The shell decides whether that is a browser back or a
   * direct pop, and answers through `onBack` either way.
   */
  back: () => void;
  /** Register the app's "pop one screen" handler. Returns an unsubscribe. */
  onBack: (handler: () => void) => () => void;
  /**
   * Register a "redo the screen just popped" handler, for an app that can.
   * Called when the visitor's browser goes forward again. Returns an unsubscribe.
   */
  onForward: (handler: () => void) => () => void;
}
