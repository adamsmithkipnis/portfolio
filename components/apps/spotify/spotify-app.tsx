"use client";

import App from "./app";

interface SpotifyAppProps {
  /** Leave out the window controls a mobile shell cannot act on. */
  hideWindowControls?: boolean;
  /** See `reloadInitialTrack` in lib/spotify/use-spotify-embed.ts. */
  reloadInitialTrack?: boolean;
  isMobile?: boolean;
}

export function SpotifyApp({
  isMobile = false,
  hideWindowControls = false,
  reloadInitialTrack = false,
}: SpotifyAppProps) {
  return (
    <div className="h-full w-full overflow-hidden">
      <App isDesktop={!isMobile} hideWindowControls={hideWindowControls} reloadInitialTrack={reloadInitialTrack} />
    </div>
  );
}
