"use client";

import { getIOSDockApps, getIOSHomeApps } from "@/lib/app-availability";
import { Glass } from "@/system/ios/glass";
import { AppIcon, type IconOrigin } from "./app-icon";

interface HomeScreenProps {
  onOpen: (appId: string, origin: IconOrigin) => void;
}

/** The Home Screen: the registry's apps in a four-column grid, and the dock. */
export function HomeScreen({ onOpen }: HomeScreenProps) {
  return (
    <div
      className="absolute inset-0 flex flex-col font-ios duration-300 animate-in fade-in zoom-in-95"
      style={{ paddingTop: "calc(var(--ios-safe-top) + 1.75rem)" }}
      data-testid="ios-home"
    >
      <div
        className="grid flex-1 grid-cols-4 justify-items-center px-[19px]"
        // Rows a fixed distance apart, as on the real Home Screen.
        style={{ gridAutoRows: "var(--ios-home-row-pitch)" }}
      >
        {getIOSHomeApps().map((app) => (
          <AppIcon key={app.id} app={app} onOpen={onOpen} />
        ))}
      </div>
      <Glass
        className="flex items-center justify-evenly px-2 py-4"
        style={{
          marginInline: "var(--ios-dock-inset)",
          marginBottom: "var(--ios-safe-bottom)",
          borderRadius: "var(--ios-dock-radius)",
        }}
      >
        {getIOSDockApps().map((app) => (
          <AppIcon key={app.id} app={app} showLabel={false} onOpen={onOpen} />
        ))}
      </Glass>
    </div>
  );
}
