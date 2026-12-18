"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { IOSAppNavigation } from "@/types/ios";
import { Nav } from "./nav";
import { Sidebar } from "./sidebar";
import { Content } from "./content";
import { loadSettingsState, saveSettingsState } from "@/lib/sidebar-persistence";

export type SettingsCategory = "general" | "appearance" | "wifi" | "bluetooth" | "focus" | "menu-bar";
export type SettingsPanel = "about" | "personal-info" | "storage" | null;

interface HistoryEntry {
  category: SettingsCategory;
  panel: SettingsPanel;
}

interface SettingsAppProps {
  isMobile?: boolean;
  inShell?: boolean;
  initialPanel?: SettingsPanel; // Allow opening directly to a panel
  initialCategory?: SettingsCategory; // Allow opening directly to a category
  navigationRequestId?: number;
  /** Leave out the window controls a mobile shell cannot act on. */
  hideWindowControls?: boolean;
  /**
   * Inside the iOS shell: each screen below the list is an entry in the
   * shell's history, so the visitor's own Back steps up one screen.
   */
  navigation?: IOSAppNavigation;
}

/** A screen the phone can return to: the list, a category page, or a panel. */
interface MobileScreen extends HistoryEntry {
  showSidebar: boolean;
}

export function SettingsApp({ isMobile = false, inShell = false, initialPanel, initialCategory, navigationRequestId, hideWindowControls = false, navigation }: SettingsAppProps) {
  // Load persisted state (props take precedence if provided)
  const getInitialState = (): HistoryEntry => {
    if (initialCategory || initialPanel) {
      return { category: initialCategory || "general", panel: initialPanel || null };
    }
    const saved = loadSettingsState();
    return { category: saved.category, panel: saved.panel };
  };

  const [history, setHistory] = useState<HistoryEntry[]>(() => [getInitialState()]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [scrollToOSVersion, setScrollToOSVersion] = useState(false);

  // Handle initialPanel/initialCategory changes (e.g., from menu bar)
  useEffect(() => {
    if (initialPanel || initialCategory) {
      setHistory([{ category: initialCategory || "general", panel: initialPanel || null }]);
      setHistoryIndex(0);
    }
  }, [initialPanel, initialCategory, navigationRequestId]);
  const [showSidebar, setShowSidebar] = useState(true);

  // Persist settings state
  useEffect(() => {
    const currentState = history[historyIndex];
    if (currentState) {
      saveSettingsState(currentState.category, currentState.panel);
    }
  }, [history, historyIndex]);

  const currentState = history[historyIndex];
  const selectedCategory = currentState.category;
  const selectedPanel = currentState.panel;

  const navigate = useCallback((category: SettingsCategory, panel: SettingsPanel) => {
    // Remove any forward history and add new entry
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ category, panel });
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  }, [history, historyIndex]);

  // In the shell, the screens under the current one, oldest first.
  const screensBelow = useRef<MobileScreen[]>([]);
  const goDeeper = () => {
    if (!navigation) return;
    screensBelow.current.push({ category: selectedCategory, panel: selectedPanel, showSidebar });
    navigation.push();
  };

  // Back on a phone goes up one screen: a panel inside a category returns to
  // the category, and everything else returns to the list.
  const popMobileScreen = () => {
    const below = screensBelow.current.pop();
    if (below) {
      navigate(below.category, below.panel);
      setShowSidebar(below.showSidebar);
    } else if (selectedPanel !== null && selectedPanel !== "personal-info") {
      navigate(selectedCategory, null);
    } else {
      if (selectedPanel !== null) navigate(selectedCategory, null);
      setShowSidebar(true);
    }
  };
  const popRef = useRef(popMobileScreen);
  useEffect(() => {
    popRef.current = popMobileScreen;
  });
  useEffect(() => navigation?.onBack(() => popRef.current()), [navigation]);

  const handleCategorySelect = (category: SettingsCategory, options?: { scrollToOSVersion?: boolean }) => {
    goDeeper();
    navigate(category, null);
    if (options?.scrollToOSVersion) {
      setScrollToOSVersion(true);
    }
    if (isMobile) {
      setShowSidebar(false);
    }
  };

  const handleScrollComplete = useCallback(() => {
    setScrollToOSVersion(false);
  }, []);

  const handlePanelSelect = (panel: SettingsPanel) => {
    goDeeper();
    navigate(selectedCategory, panel);
  };

  const handleAccountClick = () => {
    goDeeper();
    navigate(selectedCategory, "personal-info");
    if (isMobile) {
      setShowSidebar(false);
    }
  };

  const handleBack = () => {
    if (isMobile) {
      // The shell answers through onBack, so its history and ours stay in step.
      if (navigation) navigation.back();
      else popMobileScreen();
    } else {
      // Desktop uses history navigation
      if (historyIndex > 0) {
        setHistoryIndex(historyIndex - 1);
      }
    }
  };

  const handleForward = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(historyIndex + 1);
    }
  };

  // On mobile, always show back when not on sidebar
  const canGoBack = isMobile ? !showSidebar : historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const getNavTitle = () => {
    // Only show title for sub-panels on mobile, not main categories
    if (selectedPanel === "about") return "About";
    if (selectedPanel === "personal-info") return "Personal Information";
    if (selectedPanel === "storage") return "Storage";
    // Don't show title for primary categories on mobile (it's in the content card)
    if (!isMobile) {
      if (selectedCategory === "general") return "General";
      if (selectedCategory === "appearance") return "Appearance";
      if (selectedCategory === "wifi") return "Wi-Fi";
      if (selectedCategory === "bluetooth") return "Bluetooth";
      if (selectedCategory === "focus") return "Focus";
      if (selectedCategory === "menu-bar") return "Menu Bar";
    }
    return undefined;
  };

  const getBackTitle = () => {
    if (!isMobile) return "";

    // When on a sub-panel, show the parent category name
    if (selectedPanel === "about") return "General";
    if (selectedPanel === "personal-info") return "Settings";
    if (selectedPanel === "storage") return "General";

    // When on a main category page, show "Settings" to go back to sidebar
    return "Settings";
  };

  if (isMobile) {
    return (
      <div
        className="h-full flex flex-col bg-background ios:bg-ios-system-grouped-background"
        data-app="settings"
        data-ios-chrome="grouped"
      >
        {showSidebar ? (
          <Sidebar
            selectedCategory={selectedCategory}
            selectedPanel={selectedPanel}
            onCategorySelect={handleCategorySelect}
            onAccountClick={handleAccountClick}
            isMobile={isMobile}
            isDesktop={inShell}
            hideWindowControls={hideWindowControls}
          />
        ) : (
          <>
            <Nav
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              onBack={handleBack}
              onForward={handleForward}
              isMobile={isMobile}
              isDesktop={inShell}
              title={getNavTitle()}
              backTitle={getBackTitle()}
            />
            <Content
              selectedCategory={selectedCategory}
              selectedPanel={selectedPanel}
              onPanelSelect={handlePanelSelect}
              onCategorySelect={handleCategorySelect}
              onBack={handleBack}
              isMobile={isMobile}
              scrollToOSVersion={scrollToOSVersion}
              onScrollComplete={handleScrollComplete}
            />
          </>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-background" data-app="settings">
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          selectedCategory={selectedCategory}
          selectedPanel={selectedPanel}
          onCategorySelect={handleCategorySelect}
          onAccountClick={handleAccountClick}
          isMobile={isMobile}
          isDesktop={inShell}
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Nav
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            onBack={handleBack}
            onForward={handleForward}
            isMobile={isMobile}
            isDesktop={inShell}
            title={getNavTitle()}
            backTitle={getBackTitle()}
          />
          <Content
            selectedCategory={selectedCategory}
            selectedPanel={selectedPanel}
            onPanelSelect={handlePanelSelect}
            onCategorySelect={handleCategorySelect}
            onBack={handleBack}
            isMobile={isMobile}
            scrollToOSVersion={scrollToOSVersion}
            onScrollComplete={handleScrollComplete}
          />
        </div>
      </div>
    </div>
  );
}
