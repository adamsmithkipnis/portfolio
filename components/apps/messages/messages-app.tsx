"use client";

import App from "./app";
import type { MessagesNotificationPayload } from "@/types/messages/notification";
import type { MessagesConversationSelectRequest } from "@/types/messages/selection";
import type { IOSAppNavigation } from "@/types/ios";

interface MessagesAppProps {
  isMobile?: boolean;
  inShell?: boolean; // When true, prevent URL updates
  focusModeActive?: boolean; // When true, mute all notifications and sounds
  onUnreadBadgeCountChange?: (count: number) => void;
  onNotification?: (notification: MessagesNotificationPayload) => void;
  externalSelectConversationRequest?: MessagesConversationSelectRequest | null;
  onExternalSelectRequestHandled?: (requestId: number) => void;
  /**
   * Given by the iOS shell. With it the app never touches the URL: it tells
   * the shell when it opens a conversation and pops back when the shell says so.
   */
  navigation?: IOSAppNavigation;
  /**
   * Under the iOS shell, whether Messages is the app on screen. Stands in for
   * the desktop's window focus: a message that arrives behind another app is
   * unread and is announced.
   */
  inFront?: boolean;
}

// Wrapper for Messages app in the desktop/mobile environment
export function MessagesApp({
  isMobile = false,
  inShell = false,
  focusModeActive = false,
  onUnreadBadgeCountChange,
  onNotification,
  externalSelectConversationRequest,
  onExternalSelectRequestHandled,
  navigation,
  inFront,
}: MessagesAppProps) {
  return (
    // data-ph-mask keeps visitor-typed chat out of posthog session replay.
    <div className="h-full w-full overflow-hidden" data-ph-mask>
      <App
        isDesktop={!isMobile}
        inShell={inShell}
        focusModeActive={focusModeActive}
        onUnreadBadgeCountChange={onUnreadBadgeCountChange}
        onNotification={onNotification}
        externalSelectConversationRequest={externalSelectConversationRequest}
        onExternalSelectRequestHandled={onExternalSelectRequestHandled}
        navigation={navigation}
        inFront={inFront}
      />
    </div>
  );
}
