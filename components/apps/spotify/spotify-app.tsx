"use client";

import type { IOSAppNavigation } from "@/types/ios";
import App from "./app";

interface SpotifyAppProps {
  /** Leave out the window controls a mobile shell cannot act on. */
  hideWindowControls?: boolean;
  /** See `reloadInitialTrack` in lib/spotify/use-spotify-embed.ts. */
  reloadInitialTrack?: boolean;
  isMobile?: boolean;
  /** Spotify's phone layout, for the iOS shell. */
  iosLayout?: boolean;
  navigation?: IOSAppNavigation;
}

export function SpotifyApp({
  isMobile = false,
  hideWindowControls = false,
  reloadInitialTrack = false,
  iosLayout = false,
  navigation,
}: SpotifyAppProps) {
  return (
    <div className="h-full w-full overflow-hidden">
      <App isDesktop={!isMobile} hideWindowControls={hideWindowControls} reloadInitialTrack={reloadInitialTrack} iosLayout={iosLayout} navigation={navigation} />
    </div>
  );
}
