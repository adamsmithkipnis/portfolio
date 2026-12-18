"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { ArchivePageRequest } from "@/components/apps/safari/use-archive-history";
import type { PreviewFileType } from "@/components/apps/preview/preview-window";
import { RESUME_FILE } from "@/lib/file-route-utils";
import type { MessagesNotificationPayload } from "@/types/messages/notification";
import type { MessagesConversationSelectRequest } from "@/types/messages/selection";
import type { IOSAppNavigation } from "@/types/ios";

const SafariIOS = dynamic(() => import("@/components/apps/safari/safari-ios").then((mod) => mod.SafariIOS), {
  ssr: false,
});
const FinderApp = dynamic(() => import("@/components/apps/finder/finder-app").then((mod) => mod.FinderApp), {
  ssr: false,
});
const NotesApp = dynamic(() => import("@/components/apps/notes/notes-app").then((mod) => mod.NotesApp), {
  ssr: false,
});
const MessagesApp = dynamic(
  () => import("@/components/apps/messages/messages-app").then((mod) => mod.MessagesApp),
  { ssr: false }
);
const ClaudeApp = dynamic(() => import("@/components/apps/claude/claude-app").then((mod) => mod.ClaudeApp), {
  ssr: false,
});
const SettingsApp = dynamic(
  () => import("@/components/apps/settings/settings-app").then((mod) => mod.SettingsApp),
  { ssr: false }
);
const CalendarApp = dynamic(
  () => import("@/components/apps/calendar/calendar-app").then((mod) => mod.CalendarApp),
  { ssr: false }
);
const SpotifyApp = dynamic(() => import("@/components/apps/spotify/spotify-app").then((mod) => mod.SpotifyApp), {
  ssr: false,
});

const WeatherApp = dynamic(() => import("@/components/apps/weather/weather-app").then((mod) => mod.WeatherApp), {
  ssr: false,
});

const FigmaApp = dynamic(() => import("@/components/apps/figma/figma-app").then((mod) => mod.FigmaApp), {
  ssr: false,
});

export interface IOSAppContext {
  navigation: IOSAppNavigation;
  /** A Focus is on, which silences Messages. */
  focusModeActive: boolean;
  /** Whether this app is the one on screen, rather than running behind another. */
  inFront: boolean;
  /** An app reporting how many things are waiting in it, for its icon. */
  onBadge: (appId: string, count: number) => void;
  /** A message that arrived while Messages was not in front. */
  onMessagesNotification: (notification: MessagesNotificationPayload) => void;
  /** A conversation Messages was asked to show: a notification about it was tapped. */
  messagesSelect?: MessagesConversationSelectRequest | null;
  /** A page Safari was asked to show by another app. */
  safariPage?: ArchivePageRequest;
  onOpenApp: (appId: string, target?: string) => void;
  onOpenPreviewFile: (filePath: string, fileUrl: string, fileType: PreviewFileType) => void;
  onOpenTextFile: (filePath: string, content: string) => void;
}

/**
 * The component the iOS shell shows for each app. Which apps appear at all is
 * the registry's decision (`ios` in lib/app-config.ts); an app listed there
 * needs an entry here.
 *
 * Safari has an iOS variant. The rest still show their existing mobile layout
 * and are converted one at a time (docs/ios-shell.md). An app that has screens
 * of its own takes `navigation`, and with it leaves the URL to the shell.
 */
export function renderIOSApp(appId: string, context: IOSAppContext): ReactNode {
  switch (appId) {
    case "safari":
      return (
        <SafariIOS
          page={context.safariPage}
          navigation={context.navigation}
          onOpenResume={() => context.onOpenPreviewFile(RESUME_FILE.path, RESUME_FILE.url, "pdf")}
        />
      );
    case "finder":
      return (
        <FinderApp
          isMobile
          inShell={false}
          hideWindowControls
          navigation={context.navigation}
          onOpenApp={context.onOpenApp}
          onOpenPreviewFile={context.onOpenPreviewFile}
          onOpenTextFile={context.onOpenTextFile}
        />
      );
    case "notes":
      return <NotesApp isMobile inShell={false} navigation={context.navigation} />;
    case "messages":
      return (
        <MessagesApp
          isMobile
          inShell={false}
          focusModeActive={context.focusModeActive}
          inFront={context.inFront}
          onUnreadBadgeCountChange={(count) => context.onBadge("messages", count)}
          onNotification={context.onMessagesNotification}
          externalSelectConversationRequest={context.messagesSelect}
          navigation={context.navigation}
        />
      );
    case "claude":
      return <ClaudeApp isMobile inShell={false} onOpenApp={context.onOpenApp} navigation={context.navigation} />;
    case "settings":
      return <SettingsApp isMobile inShell={false} hideWindowControls navigation={context.navigation} />;
    case "calendar":
      return <CalendarApp isMobile inShell={false} iosLayout />;
    case "spotify":
      return <SpotifyApp isMobile hideWindowControls reloadInitialTrack iosLayout navigation={context.navigation} />;
    case "weather":
      return <WeatherApp isMobile inShell={false} />;
    case "figma":
      return <FigmaApp isMobile inShell={false} onOpenApp={context.onOpenApp} navigation={context.navigation} />;
    default:
      return null;
  }
}
