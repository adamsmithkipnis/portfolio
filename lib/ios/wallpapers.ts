/**
 * The wallpapers the iOS shell offers. Each has a light and a dark rendering,
 * and the shell shows the one that matches the appearance, as iOS does.
 * The images were supplied by the site's owner (public/wallpapers/ios).
 */
export interface IOSWallpaper {
  id: string;
  name: string;
  light: string;
  dark: string;
}

export const IOS_WALLPAPERS: IOSWallpaper[] = [
  { id: "blue", name: "Blue", light: "/wallpapers/ios/blue-light.webp", dark: "/wallpapers/ios/blue-dark.webp" },
  { id: "sand", name: "Sand", light: "/wallpapers/ios/sand-light.webp", dark: "/wallpapers/ios/sand-dark.webp" },
];

export const DEFAULT_IOS_WALLPAPER_ID = IOS_WALLPAPERS[0].id;

/** The wallpaper with this id, or the default for an id that is not offered. */
export function getIOSWallpaper(id: string | null | undefined): IOSWallpaper {
  return IOS_WALLPAPERS.find((wallpaper) => wallpaper.id === id) ?? IOS_WALLPAPERS[0];
}
