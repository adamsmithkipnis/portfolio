import { APPS } from "@/lib/app-config";
import type { AppConfig } from "@/types/apps";

/** `ios` is the iOS shell, which can open only the apps it has a place for. */
export type AvailabilityContext = "desktop" | "mobile" | "ios";

const DEFAULT_MOBILE_FALLBACK_APP_ID = "notes";
const DEFAULT_MOBILE_ROUTE_REDIRECT = "/";

export function getAppConfigOrNull(appId: string): AppConfig | null {
  return APPS.find((app) => app.id === appId) ?? null;
}

export function isAppSupportedOnMobile(appId: string): boolean {
  const app = getAppConfigOrNull(appId);
  return app?.mobile?.supported !== false;
}

export function getMobileShellFallbackAppId(appId: string): string {
  const app = getAppConfigOrNull(appId);
  if (!app) return appId;
  if (app.mobile?.supported !== false) return appId;
  return app.mobile.shellFallbackAppId ?? DEFAULT_MOBILE_FALLBACK_APP_ID;
}

export function getMobileDirectRouteRedirect(appId: string): string {
  const app = getAppConfigOrNull(appId);
  return app?.mobile?.directRouteRedirectTo ?? DEFAULT_MOBILE_ROUTE_REDIRECT;
}

export function isAppVisibleInFinderApplications(app: AppConfig, context: AvailabilityContext): boolean {
  if (app.id === "finder") return false;
  if (app.showInFinderApplications === false) return false;
  if (context === "mobile" && app.mobile?.showInFinderApplications === false) return false;
  if (context === "ios") return app.ios !== undefined && app.ios.placement !== "hidden";
  return true;
}

export function getFinderVisibleApps(context: AvailabilityContext): AppConfig[] {
  return APPS.filter((app) => isAppVisibleInFinderApplications(app, context));
}

function byIOSOrder(a: AppConfig, b: AppConfig): number {
  return (a.ios?.order ?? Number.MAX_SAFE_INTEGER) - (b.ios?.order ?? Number.MAX_SAFE_INTEGER);
}

function getIOSApps(placement: "dock" | "home"): AppConfig[] {
  // `ios` alone decides. `mobile.supported` belongs to the old mobile shell,
  // which leaves out apps (Weather) that the iOS shell shows.
  return APPS.filter((app) => app.ios?.placement === placement).sort(byIOSOrder);
}

/** Apps in the iOS shell's dock, in order. */
export function getIOSDockApps(): AppConfig[] {
  return getIOSApps("dock");
}

/** Apps on the iOS shell's Home Screen, in order. */
export function getIOSHomeApps(): AppConfig[] {
  return getIOSApps("home");
}

/** Every app the iOS shell can open. */
export function getIOSAppIds(): string[] {
  return [...getIOSDockApps(), ...getIOSHomeApps()].map((app) => app.id);
}

export function getIOSAppName(app: AppConfig): string {
  return app.ios?.name ?? app.name;
}
