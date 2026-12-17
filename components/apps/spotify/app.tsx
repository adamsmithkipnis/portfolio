"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Home, Library, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { IOSAppNavigation } from "@/types/ios";
import { useWindowFocus } from "@/lib/window-focus-context";
import { loadSpotifyState, saveSpotifyState } from "@/lib/sidebar-persistence";
import { useSpotifyEmbed } from "@/lib/spotify/use-spotify-embed";
import { SPOTIFY_INITIAL_TRACK_URI } from "@/config/spotify";
import { SPOTIFY_AUDIOBOOKS, SPOTIFY_PLAYLISTS } from "@/lib/spotify/data";
import { findAudiobookById, findPlaylistById } from "@/lib/spotify/format";
import type { LibraryFilter, SpotifyView } from "@/lib/spotify/types";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";
import { NowPlayingEmbed } from "./now-playing-embed";
import { AudiobookView, HomeView, PlaylistView, SearchView } from "./content-views";

interface AppProps {
  isDesktop?: boolean;
  hideWindowControls?: boolean;
  reloadInitialTrack?: boolean;
  /**
   * Inside the iOS shell: Spotify's phone layout, a tab bar under the player
   * in place of the desktop top bar and sidebar.
   */
  iosLayout?: boolean;
  /** With it, a playlist is a screen in the shell's history. */
  navigation?: IOSAppNavigation;
}

type IOSTab = "home" | "search" | "library";
type HomeFilter = "all" | "music" | "audiobooks";

const IOS_TABS: { id: IOSTab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "search", label: "Search", icon: Search },
  { id: "library", label: "Your Library", icon: Library },
];

const HOME_FILTERS: { id: HomeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "music", label: "Music" },
  { id: "audiobooks", label: "Audiobooks" },
];

/** One entry in the back/forward stack. */
interface SpotifyLocation {
  view: SpotifyView;
  /** Playlist or audiobook id, depending on `view`. */
  itemId: string | null;
}

// Load once outside the component so the initial render already has the
// restored view rather than flashing the default.
const getInitialLocation = (): SpotifyLocation => {
  const saved = loadSpotifyState();
  return { view: saved.view, itemId: saved.playlistId };
};

export default function App({
  isDesktop = false,
  hideWindowControls = false,
  reloadInitialTrack = false,
  iosLayout = false,
  navigation,
}: AppProps) {
  // The phone layout always opens on its Home tab: a restored playlist would
  // be a screen with no history entry behind it.
  const [initialLocation] = useState<SpotifyLocation>(() =>
    iosLayout ? { view: "home", itemId: null } : getInitialLocation()
  );
  const [iosTab, setIosTab] = useState<IOSTab>("home");
  const [homeFilter, setHomeFilter] = useState<HomeFilter>("all");
  const [history, setHistory] = useState<SpotifyLocation[]>([initialLocation]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilter>("all");

  const [isMobileView, setIsMobileView] = useState(false);
  const [isLayoutInitialized, setIsLayoutInitialized] = useState(false);
  const [showContent, setShowContent] = useState(
    initialLocation.view !== "home"
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const windowFocus = useWindowFocus();
  const inShell = !!(isDesktop && windowFocus);

  const { hostRef, state, requestedUri, isReady, failed, playTrack, togglePlay } =
    useSpotifyEmbed({ initialUri: SPOTIFY_INITIAL_TRACK_URI, reloadInitialTrack });
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);

  const location = history[historyIndex] ?? initialLocation;
  const { view: activeView, itemId: selectedItemId } = location;

  const handleTrackPlay = useCallback(
    (uri: string, index: number) => {
      setPlayingIndex(index);
      playTrack(uri);
    },
    [playTrack]
  );

  /** Starts a playlist from its first track, without navigating to it. */
  const handlePlaylistPlay = useCallback(
    (playlistId: string) => {
      const playlist = findPlaylistById(SPOTIFY_PLAYLISTS, playlistId);
      const firstUri = playlist?.tracks[0]?.uri;
      if (!firstUri) return;
      setPlayingIndex(0);
      playTrack(firstUri);
    },
    [playTrack]
  );

  // Mobile layout is determined by shell context, not viewport width
  useEffect(() => {
    setIsMobileView(!isDesktop);
    setIsLayoutInitialized(true);
  }, [isDesktop]);

  useEffect(() => {
    saveSpotifyState(activeView, selectedItemId);
  }, [activeView, selectedItemId]);

  /** Pushes a location, discarding anything ahead of the current entry. */
  const navigate = useCallback(
    (next: SpotifyLocation) => {
      setHistory((current) => {
        const trimmed = current.slice(0, historyIndex + 1);
        const last = trimmed[trimmed.length - 1];
        if (last && last.view === next.view && last.itemId === next.itemId) {
          return trimmed;
        }
        return [...trimmed, next];
      });
      setHistoryIndex((current) => {
        const last = history[current];
        if (last && last.view === next.view && last.itemId === next.itemId) {
          return current;
        }
        return current + 1;
      });
      setShowContent(true);
    },
    [history, historyIndex]
  );

  const handleViewSelect = useCallback(
    (view: SpotifyView, itemId?: string) => {
      setQuery("");
      navigate({ view, itemId: view === "home" ? null : (itemId ?? null) });
    },
    [navigate]
  );

  // The phone layout: an item opens over the current tab, and Back returns to
  // it with the tab and any search left as they were.
  const openItem = useCallback(
    (view: SpotifyView, itemId: string) => {
      navigation?.push();
      navigate({ view, itemId });
    },
    [navigate, navigation]
  );
  const closeItem = useCallback(() => {
    navigate({ view: "home", itemId: null });
  }, [navigate]);
  useEffect(() => navigation?.onBack(closeItem), [navigation, closeItem]);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const goBack = useCallback(() => {
    setQuery("");
    setHistoryIndex((i) => Math.max(0, i - 1));
  }, []);
  const goForward = useCallback(() => {
    setQuery("");
    setHistoryIndex((i) => Math.min(history.length - 1, i + 1));
  }, [history.length]);

  // Space toggles playback, matching the real client.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (inShell && windowFocus && !windowFocus.isFocused) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inShell, windowFocus, togglePlay]);

  const selectedPlaylist = useMemo(
    () => findPlaylistById(SPOTIFY_PLAYLISTS, selectedItemId),
    [selectedItemId]
  );
  const selectedAudiobook = useMemo(
    () => findAudiobookById(SPOTIFY_AUDIOBOOKS, selectedItemId),
    [selectedItemId]
  );

  const isSearching = query.trim().length > 0;

  if (!isLayoutInitialized) {
    return <div className="spotify-app h-full bg-[var(--spotify-base)]" />;
  }

  const showSidebar = !isMobileView || !showContent;
  const showMainContent = !isMobileView || showContent;

  const renderContent = () => {
    if (isSearching) {
      return (
        <SearchView
          playlists={SPOTIFY_PLAYLISTS}
          audiobooks={SPOTIFY_AUDIOBOOKS}
          query={query}
          playingUri={state.playingUri}
          isPaused={state.isPaused}
          onTrackPlay={handleTrackPlay}
          onPlaylistSelect={(id) => handleViewSelect("playlist", id)}
          onAudiobookSelect={(id) => handleViewSelect("audiobook", id)}
          isMobileView={isMobileView}
        />
      );
    }

    if (activeView === "audiobook" && selectedAudiobook) {
      return (
        <AudiobookView
          audiobook={selectedAudiobook}
          playingUri={requestedUri}
          isPaused={state.isPaused}
          onPlay={(uri) => handleTrackPlay(uri, -1)}
          isMobileView={isMobileView}
        />
      );
    }

    if (activeView === "playlist" && selectedPlaylist) {
      return (
        <PlaylistView
          playlist={selectedPlaylist}
          playingUri={state.playingUri}
          playingIndex={playingIndex}
          isPaused={state.isPaused}
          onTrackPlay={handleTrackPlay}
          isMobileView={isMobileView}
        />
      );
    }

    return (
      <HomeView
        playlists={SPOTIFY_PLAYLISTS}
        audiobooks={SPOTIFY_AUDIOBOOKS}
        onPlaylistSelect={(id) => handleViewSelect("playlist", id)}
        onPlaylistPlay={handlePlaylistPlay}
        onAudiobookSelect={(id) => handleViewSelect("audiobook", id)}
        isMobileView={isMobileView}
      />
    );
  };

  if (iosLayout) {
    const detail =
      activeView === "audiobook" && selectedAudiobook ? (
        <AudiobookView
          audiobook={selectedAudiobook}
          playingUri={requestedUri}
          isPaused={state.isPaused}
          onPlay={(uri) => handleTrackPlay(uri, -1)}
          isMobileView
        />
      ) : activeView === "playlist" && selectedPlaylist ? (
        <PlaylistView
          playlist={selectedPlaylist}
          playingUri={state.playingUri}
          playingIndex={playingIndex}
          isPaused={state.isPaused}
          onTrackPlay={handleTrackPlay}
          isMobileView
        />
      ) : null;

    return (
      <div
        ref={containerRef}
        data-app="spotify"
        className="spotify-app flex h-full flex-col overflow-hidden bg-[var(--spotify-base)] font-ios text-[var(--spotify-text)] outline-none"
      >
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[var(--spotify-surface)]">
          {detail ? (
            <>
              {detail}
              <button
                type="button"
                aria-label="Back"
                onClick={navigation ? navigation.back : closeItem}
                className="absolute left-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-[color-mix(in_srgb,var(--spotify-base)_55%,transparent)] text-[var(--spotify-text)] backdrop-blur-md"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            </>
          ) : iosTab === "home" ? (
            <div className="flex h-full flex-col">
              <div className="flex shrink-0 items-center gap-2 px-4 pb-1 pt-3" role="tablist" aria-label="Filter">
                {HOME_FILTERS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={homeFilter === id}
                    onClick={() => setHomeFilter(id)}
                    className={cn(
                      "h-8 rounded-full px-4 text-[13px]",
                      homeFilter === id
                        ? "bg-[var(--spotify-green)] font-medium text-black"
                        : "bg-[var(--spotify-surface-hover)] text-[var(--spotify-text)]"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="min-h-0 flex-1">
                <HomeView
                  playlists={SPOTIFY_PLAYLISTS}
                  audiobooks={SPOTIFY_AUDIOBOOKS}
                  onPlaylistSelect={(id) => openItem("playlist", id)}
                  onPlaylistPlay={handlePlaylistPlay}
                  onAudiobookSelect={(id) => openItem("audiobook", id)}
                  isMobileView
                  show={homeFilter}
                />
              </div>
            </div>
          ) : iosTab === "search" ? (
            <div className="flex h-full flex-col">
              <div className="shrink-0 px-4 pb-2 pt-4">
                <h1 className="mb-3 text-2xl font-extrabold tracking-tight">Search</h1>
                <div className="flex h-11 items-center gap-2 rounded-lg bg-[var(--spotify-text)] px-3 text-black">
                  <Search className="h-5 w-5 shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="What do you want to listen to?"
                    aria-label="Search your playlists"
                    className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-black/60"
                  />
                  {query && (
                    <button type="button" aria-label="Clear search" onClick={() => setQuery("")}>
                      <X className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="min-h-0 flex-1">
                {isSearching ? (
                  <SearchView
                    playlists={SPOTIFY_PLAYLISTS}
                    audiobooks={SPOTIFY_AUDIOBOOKS}
                    query={query}
                    playingUri={state.playingUri}
                    isPaused={state.isPaused}
                    onTrackPlay={handleTrackPlay}
                    onPlaylistSelect={(id) => openItem("playlist", id)}
                    onAudiobookSelect={(id) => openItem("audiobook", id)}
                    isMobileView
                  />
                ) : (
                  <p className="px-4 pt-6 text-center text-sm text-[var(--spotify-text-subdued)]">
                    Search these playlists and audiobooks by song, artist or name.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <Sidebar
              playlists={SPOTIFY_PLAYLISTS}
              audiobooks={SPOTIFY_AUDIOBOOKS}
              activeView="home"
              selectedItemId={null}
              filter={filter}
              onFilterChange={setFilter}
              onViewSelect={(view, itemId) => {
                if (itemId && view !== "home") openItem(view, itemId);
              }}
              isMobileView
            />
          )}
        </div>

        <NowPlayingEmbed
          hostRef={hostRef}
          hasPlayed={isReady || state.playingUri !== null}
          failed={failed}
        />

        <div role="tablist" aria-label="Spotify" className="flex shrink-0 items-stretch justify-around px-2 pb-1 pt-1">
          {IOS_TABS.map(({ id, label, icon: Icon }) => {
            const isSelected = !detail && iosTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setIosTab(id);
                  if (detail) (navigation ? navigation.back : closeItem)();
                }}
                className={cn(
                  "flex h-[50px] min-w-[86px] flex-col items-center justify-center gap-1 text-[10px] font-medium",
                  isSelected ? "text-[var(--spotify-text)]" : "text-[var(--spotify-text-subdued)]"
                )}
              >
                <Icon className="h-6 w-6" strokeWidth={isSelected ? 2.5 : 2} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-app="spotify"
      tabIndex={-1}
      onMouseDown={() => containerRef.current?.focus()}
      className="spotify-app h-full flex flex-col bg-[var(--spotify-base)] text-[var(--spotify-text)] outline-none overflow-hidden"
    >
      <TopBar
        isMobileView={isMobileView}
        isDesktop={isDesktop}
        hideWindowControls={hideWindowControls}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onBack={goBack}
        onForward={goForward}
        onHome={() => handleViewSelect("home")}
        isHome={activeView === "home" && !isSearching}
        query={query}
        onQueryChange={setQuery}
      />

      {/* Sidebar and content are separate rounded cards floating on the black
          base, with a gutter between them — Spotify's structural signature. */}
      <div
        className={cn(
          "flex-1 flex min-h-0 overflow-hidden px-2 pb-2",
          !isMobileView && "gap-2"
        )}
      >
        <div
          className={cn(
            "h-full flex-shrink-0 overflow-hidden rounded-lg",
            showSidebar
              ? isMobileView
                ? "block w-full"
                : "block w-[264px]"
              : "hidden"
          )}
        >
          <Sidebar
            playlists={SPOTIFY_PLAYLISTS}
            audiobooks={SPOTIFY_AUDIOBOOKS}
            activeView={isSearching ? "home" : activeView}
            selectedItemId={isSearching ? null : selectedItemId}
            filter={filter}
            onFilterChange={setFilter}
            onViewSelect={handleViewSelect}
            isMobileView={isMobileView}
          />
        </div>

        <div
          className={cn(
            "flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden relative rounded-lg bg-[var(--spotify-surface)]",
            showMainContent ? "block" : "hidden"
          )}
        >
          {renderContent()}
        </div>
      </div>

      <NowPlayingEmbed
        hostRef={hostRef}
        hasPlayed={isReady || state.playingUri !== null}
        failed={failed}
      />
    </div>
  );
}
