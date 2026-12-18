"use client";

import Image from "next/image";
import { getIOSWallpaper } from "@/lib/ios/wallpapers";
import { useSystemSettings } from "@/lib/system-settings-context";

/**
 * The chosen wallpaper, filling its positioned parent. Both renderings are in
 * the page and the theme class shows one, so the first paint is already right.
 */
export function Wallpaper({ priority = false }: { priority?: boolean }) {
  const { iosWallpaperId } = useSystemSettings();
  const wallpaper = getIOSWallpaper(iosWallpaperId);

  return (
    <>
      <Image
        src={wallpaper.light}
        alt=""
        fill
        sizes="430px"
        className="select-none object-cover dark:hidden"
        draggable={false}
      />
      <Image
        src={wallpaper.dark}
        alt=""
        fill
        priority={priority}
        sizes="430px"
        className="hidden select-none object-cover dark:block"
        draggable={false}
      />
    </>
  );
}
