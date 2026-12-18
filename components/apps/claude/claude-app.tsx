"use client";

import type { IOSAppNavigation } from "@/types/ios";
import App from "./app";

interface ClaudeAppProps {
  isMobile?: boolean;
  inShell?: boolean;
  /**
   * Supplied by the shell. Claude asks the desktop to open other apps through
   * this, never by importing them (see layer discipline in AGENTS.md).
   */
  onOpenApp?: (appId: string, target?: string) => void;
  /** From the iOS shell: the chat list becomes a screen in its history. */
  navigation?: IOSAppNavigation;
}

export function ClaudeApp({ isMobile = false, inShell = false, onOpenApp, navigation }: ClaudeAppProps) {
  return (
    // data-ph-mask keeps visitor-typed chat out of posthog session replay.
    <div className="claude-app h-full w-full overflow-hidden" data-ph-mask>
      <App isDesktop={!isMobile} inShell={inShell} onOpenApp={onOpenApp} navigation={navigation} />
    </div>
  );
}
