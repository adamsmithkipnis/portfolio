"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { WindowControls } from "@/components/window-controls";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WindowNavShell } from "@/components/window-nav-shell";
import { useWindowNavBehavior } from "@/lib/use-window-nav-behavior";
import { GlassButton } from "@/system/ios/glass-button";
import { Glass } from "@/system/ios/glass";
import { format } from "./utils";
import { ViewType } from "./types";

interface NavProps {
  view: ViewType;
  onViewChange: (view: ViewType) => void;
  onNavigate: (direction: "prev" | "next") => void;
  onToday: () => void;
  onNewEvent: () => void;
  inShell?: boolean;
  isMobile?: boolean;
}

const VIEW_OPTIONS: { value: ViewType; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

export function Nav({
  view,
  onViewChange,
  onNavigate,
  onToday,
  onNewEvent,
  inShell = false,
  isMobile = false,
}: NavProps) {
  const nav = useWindowNavBehavior({ isDesktop: inShell, isMobile });

  if (isMobile) {
    return (
      <WindowNavShell
        isMobile={true}
        onMouseDown={nav.onDragStart}
        left={
          <WindowControls
            inShell={nav.inShell}
            className="p-2"
            onClose={nav.onClose}
            onMinimize={nav.onMinimize}
            onToggleMaximize={nav.onToggleMaximize}
            isMaximized={nav.isMaximized}
            closeLabel={nav.closeLabel}
          />
        }
        right={
          <button
            type="button"
            onClick={onNewEvent}
            aria-label="New Event"
            title="New Event"
            className="-m-1.5 grid h-11 w-11 place-items-center rounded-lg text-[#FF3B30] active:bg-muted/60"
          >
            <Plus className="h-5 w-5" />
          </button>
        }
      />
    );
  }

  return (
    <div
      className={cn(
        "px-4 py-2 flex items-center gap-2 sticky top-0 z-[1] select-none bg-muted"
      )}
      onMouseDown={nav.onDragStart}
    >
      {/* Left section - window controls and add button */}
      <div className="flex items-center gap-1 desktop:gap-2 shrink-0" onMouseDown={(e) => e.stopPropagation()}>
        <WindowControls
          inShell={nav.inShell}
          className="p-2"
          onClose={nav.onClose}
          onMinimize={nav.onMinimize}
          onToggleMaximize={nav.onToggleMaximize}
          isMaximized={nav.isMaximized}
          closeLabel={nav.closeLabel}
        />

        <Button
          variant="ghost"
          size="icon"
          onClick={onNewEvent}
          className="h-8 w-8"
          title="New Event"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      {/* Center section - view switcher (hidden on mobile) */}
      <div className="flex items-center bg-background/50 rounded-lg p-0.5 border border-border/50 shrink-0" onMouseDown={(e) => e.stopPropagation()}>
        {VIEW_OPTIONS.map((option) => (
          <button
            key={option.value}
            onClick={() => onViewChange(option.value)}
            className={cn(
              "px-2 desktop:px-3 py-1 text-xs desktop:text-sm font-medium rounded-md transition-colors",
              view === option.value
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground can-hover:hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Right section - navigation (hidden on mobile, shown in view header instead) */}
      <div className="flex items-center gap-0.5 desktop:gap-1 shrink-0" onMouseDown={(e) => e.stopPropagation()}>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onNavigate("prev")}
          className="h-8 w-8"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onToday}
          className="h-8 px-2 desktop:px-3 text-xs desktop:text-sm"
        >
          Today
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => onNavigate("next")}
          className="h-8 w-8"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

interface IOSNavProps {
  view: ViewType;
  /** The date the title names: the visible month or year while one scrolls. */
  titleDate: Date;
  onViewChange: (view: ViewType) => void;
  onNavigate: (direction: "prev" | "next") => void;
  onToday: () => void;
  onNewEvent: () => void;
}

/**
 * Calendar's header inside the iOS shell, after Calendar on iPadOS 27: a glass
 * add button and view capsule, then a large month title with a red Today.
 * The real app pages by swiping; the two chevrons are that swipe's tap.
 */
export function IOSNav({
  view,
  titleDate,
  onViewChange,
  onNavigate,
  onToday,
  onNewEvent,
}: IOSNavProps) {
  const pages = view === "day" || view === "week";
  const title =
    view === "year" ? "" : format(titleDate, view === "day" ? "MMM d" : "MMMM");

  return (
    <div className="shrink-0 select-none px-[var(--ios-screen-inset)] pb-2 pt-1 font-ios">
      <div className="flex items-center gap-2">
        <GlassButton label="New Event" onClick={onNewEvent}>
          <Plus className="h-5 w-5" />
        </GlassButton>
        <Glass role="tablist" aria-label="View" className="flex h-11 min-w-0 flex-1 items-stretch rounded-full p-1">
          {VIEW_OPTIONS.map((option) => {
            const isSelected = view === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onViewChange(option.value)}
                className={cn(
                  "min-w-0 flex-1 rounded-full text-ios-subheadline",
                  isSelected
                    ? "bg-ios-tertiary-system-fill font-semibold text-ios-label"
                    : "text-ios-label"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </Glass>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <h1 className="min-w-0 truncate text-ios-title1 font-bold text-ios-label">
          {title}
          {title ? " " : null}
          <span className={title ? "text-ios-tertiary-label" : undefined}>
            {format(titleDate, "yyyy")}
          </span>
        </h1>
        <div className="flex shrink-0 items-center pb-1 text-ios-system-red">
          {pages && (
            <>
              <button
                type="button"
                aria-label={view === "day" ? "Previous Day" : "Previous Week"}
                onClick={() => onNavigate("prev")}
                className="grid h-11 w-9 place-items-center"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label={view === "day" ? "Next Day" : "Next Week"}
                onClick={() => onNavigate("next")}
                className="grid h-11 w-9 place-items-center"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          <button type="button" onClick={onToday} className="h-11 pl-2 text-ios-body">
            Today
          </button>
        </div>
      </div>
    </div>
  );
}
