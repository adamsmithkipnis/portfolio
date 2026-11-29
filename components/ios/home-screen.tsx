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
      className="absolute inset-0 flex flex-col duration-300 animate-in fade-in zoom-in-95"
      style={{ paddingTop: "calc(var(--ios-safe-top) + 1.5rem)" }}
      data-testid="ios-home"
    >
      <div className="grid flex-1 auto-rows-min grid-cols-4 justify-items-center gap-y-6 px-4">
        {getIOSHomeApps().map((app) => (
          <AppIcon key={app.id} app={app} onOpen={onOpen} />
        ))}
      </div>
      <Glass
        className="mx-3 flex items-center justify-around rounded-[2rem] px-2 py-3.5"
        style={{ marginBottom: "calc(var(--ios-safe-bottom) + 0.5rem)" }}
      >
        {getIOSDockApps().map((app) => (
          <AppIcon key={app.id} app={app} showLabel={false} onOpen={onOpen} />
        ))}
      </Glass>
    </div>
  );
}
