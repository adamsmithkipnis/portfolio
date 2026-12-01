"use client";

import { useEffect, useRef, useState } from "react";
import { Note as NoteType, NotesViewMode } from "@/lib/notes/types";
import { SessionNotesProvider } from "@/app/(desktop)/notes/session-notes";
import { useWindowFocus } from "@/lib/window-focus-context";
import type { IOSAppNavigation } from "@/types/ios";
import { useNotesData } from "./hooks/use-notes-data";
import { useNotesSelection } from "./hooks/use-notes-selection";
import { NotesMobilePresenter } from "./presenters/notes-mobile-presenter";
import { NotesDesktopPresenter } from "./presenters/notes-desktop-presenter";
import {
  loadNotesDisplayPreferences,
  saveNotesViewMode,
} from "@/lib/notes/display-preferences";

interface NotesAppProps {
  isMobile?: boolean;
  inShell?: boolean;
  initialSlug?: string;
  initialNote?: NoteType;
  /**
   * Given by the iOS shell. With it the app never touches the URL: the note
   * showing is plain state, opening one is reported to the shell, and back
   * comes from the shell.
   */
  navigation?: IOSAppNavigation;
}

export function NotesApp({
  isMobile = false,
  inShell = false,
  initialSlug,
  initialNote,
  navigation,
}: NotesAppProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<NotesViewMode>("list");
  const [viewModeLoaded, setViewModeLoaded] = useState(false);
  const windowFocus = useWindowFocus();
  const {
    loading,
    notes,
    notesForFallback,
    sessionIdForSidebar,
    sessionNotesForSidebar,
    supabase,
  } = useNotesData();
  const {
    goBack,
    handleNoteCreated,
    handleNoteSelect,
    selectedNote,
    selectedSlugForSidebar,
  } = useNotesSelection({
    initialNote,
    isMobile,
    isWindowFocused: windowFocus?.isFocused ?? false,
    navigation,
    loading,
    notes,
    notesForFallback,
    supabase,
  });

  // On a phone the list and a note are one screen each. Which is showing comes
  // from the URL under the old mobile shell, and from state under the iOS one.
  const showSidebar = navigation ? !selectedNote : isMobile && !initialSlug;

  useEffect(() => {
    try {
      const preferences = loadNotesDisplayPreferences(
        sessionStorage,
        localStorage,
      );
      setViewMode(preferences.viewMode);
    } catch {
      // Keep list view when storage is unavailable.
    } finally {
      setViewModeLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!viewModeLoaded) return;

    saveNotesViewMode(sessionStorage, viewMode);
  }, [viewMode, viewModeLoaded]);

  if (!viewModeLoaded) {
    return <div className="h-full bg-background" />;
  }

  if (isMobile) {
    return (
      <SessionNotesProvider
        initialSessionId={sessionIdForSidebar}
        initialNotes={sessionNotesForSidebar}
      >
        <NotesMobilePresenter
          containerRef={containerRef}
          handleBackToSidebar={goBack}
          handleNoteCreated={handleNoteCreated}
          handleNoteSelect={handleNoteSelect}
          loading={loading}
          notes={notes}
          selectedNote={selectedNote}
          selectedSlugForSidebar={selectedSlugForSidebar}
          showSidebar={showSidebar}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          hideWindowControls={Boolean(navigation)}
        />
      </SessionNotesProvider>
    );
  }

  if (loading) {
    return <div className="h-full bg-background" />;
  }

  return (
    <SessionNotesProvider
      initialSessionId={sessionIdForSidebar}
      initialNotes={sessionNotesForSidebar}
    >
      <NotesDesktopPresenter
        containerRef={containerRef}
        handleNoteCreated={handleNoteCreated}
        handleNoteSelect={handleNoteSelect}
        initialSlug={initialSlug}
        inShell={inShell}
        notes={notes}
        selectedNote={selectedNote}
        selectedSlugForSidebar={selectedSlugForSidebar}
        windowFocus={windowFocus}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />
    </SessionNotesProvider>
  );
}
