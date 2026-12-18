import { Position, Size } from "./window";

export interface AppMobilePolicy {
  supported?: boolean; // defaults to true
  shellFallbackAppId?: string; // fallback app when unsupported on mobile
  directRouteRedirectTo?: string; // defaults to "/"
  showInFinderApplications?: boolean; // defaults to true
}

/**
 * Where an app sits in the iOS shell (docs/ios-shell.md). Apps without a
 * policy are hidden there.
 */
export interface AppIOSPolicy {
  /** The app's name on iOS when it differs, as Finder is Files. */
  name?: string;
  placement: "dock" | "home" | "hidden";
  /** Position within the dock or the Home Screen grid; lower comes first. */
  order?: number;
  /**
   * The app is dark in both appearances (Spotify): the shell paints black
   * behind the status bar and draws the bar's glyphs in white.
   */
  darkChrome?: boolean;
  /**
   * The app's content is light in both appearances (Safari's framed site):
   * the shell paints white behind the status bar and draws its glyphs in
   * black, as Safari takes its bars' colour from the page.
   */
  lightChrome?: boolean;
  /**
   * The app draws to the screen's edges and pads itself by `--ios-safe-top`
   * and `--ios-safe-bottom` (Claude's cream, Weather's sky). Without it the
   * shell pads the app and paints the band behind the status bar. `"bottom"`
   * keeps the top padding and lets content run under the home indicator
   * (a Safari page, a Figma canvas, Calendar's grid).
   */
  edgeToEdge?: boolean | "bottom";
}

export interface AppConfig {
  id: string;
  name: string;
  icon: string;
  description: string;
  provenance: {
    agent: string;
    circa: string;
  };
  accentColor: string;
  defaultPosition: Position;
  defaultSize: Size;
  minSize: Size;
  menuBarTitle: string;
  showOnDockByDefault?: boolean; // defaults to true if not specified
  /**
   * The dock draws this app with a live component rather than its `icon`, the
   * way macOS Calendar shows the current date. The icon file is still used
   * everywhere else — Finder, the About dialog — so it stays in the registry.
   * This only tells the dock not to draw it, and tells the preloads in
   * app/page.tsx not to fetch an image the dock will never render.
   */
  drawsOwnDockIcon?: boolean; // defaults to false
  showInFinderApplications?: boolean; // defaults to true if not specified
  mobile?: AppMobilePolicy;
  ios?: AppIOSPolicy;
  fillDesktop?: boolean; // default window is sized relative to the viewport, centered
  multiWindow?: boolean; // defaults to false - allows multiple windows per app
  cascadeOffset?: number; // offset for cascading new windows (default 30)
}
