"use client";

import { useState } from "react";
import Image from "next/image";
import { Settings, Paintbrush, Search, X, ChevronRight, Plane, Wifi, Bluetooth, Radio, Link2, Battery, Moon, PanelTop } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSystemSettings } from "@/lib/system-settings-context";
import { SettingsSwitch } from "./settings-switch";
import { SettingsCategory, SettingsPanel } from "./settings-app";
import { SidebarNav } from "./sidebar-nav";
import { LargeTitle } from "@/system/ios/large-title";
import { SearchField } from "@/system/ios/search-field";
import {
  IOS_LIST_CARD,
  IOS_LIST_CHEVRON,
  IOS_LIST_ICON,
  IOS_LIST_ROW,
  IOS_LIST_SEPARATOR,
} from "@/system/ios/list-classes";
import { ScrollArea } from "@/components/ui/scroll-area";

interface SidebarProps {
  selectedCategory: SettingsCategory;
  selectedPanel: SettingsPanel;
  onCategorySelect: (category: SettingsCategory) => void;
  onAccountClick: () => void;
  isMobile: boolean;
  isDesktop?: boolean;
  hideWindowControls?: boolean;
}

const categories: { id: SettingsCategory; name: string; icon: React.ReactNode; iconBg: string; keywords: string[]; desktopOnly?: boolean }[] = [
  {
    id: "wifi",
    name: "Wi-Fi",
    icon: <Wifi className="w-5 h-5 text-white" />,
    iconBg: "bg-blue-500",
    keywords: ["wifi", "wireless", "network", "internet", "connect"],
    desktopOnly: true,
  },
  {
    id: "bluetooth",
    name: "Bluetooth",
    icon: <Bluetooth className="w-5 h-5 text-white" />,
    iconBg: "bg-blue-500",
    keywords: ["bluetooth", "wireless", "devices", "airpods", "keyboard", "trackpad"],
    desktopOnly: true,
  },
  {
    id: "general",
    name: "General",
    icon: <Settings className="w-5 h-5 text-white" />,
    iconBg: "bg-gray-500",
    keywords: ["about", "macbook", "software update", "storage", "chip", "memory", "serial", "macos", "sonoma"],
  },
  {
    id: "appearance",
    name: "Appearance",
    icon: <Paintbrush className="w-5 h-5 text-white" />,
    iconBg: "bg-blue-500",
    keywords: ["light", "dark", "auto", "theme", "mode"],
  },
  {
    id: "menu-bar",
    name: "Menu Bar",
    icon: <PanelTop className="w-5 h-5 text-white" />,
    iconBg: "bg-gray-500",
    keywords: ["menu bar", "clock", "time", "date", "seconds"],
    desktopOnly: true,
  },
  {
    id: "focus",
    name: "Focus",
    icon: <Moon className="w-5 h-5 fill-current text-white" />,
    iconBg: "bg-gradient-to-b from-violet-400 to-indigo-600",
    keywords: ["focus", "do not disturb", "sleep", "reduce interruptions", "notifications"],
  },
];

const connectivityItems = [
  { id: "airplane", name: "Airplane Mode", icon: <Plane className="w-5 h-5 text-white" />, iconBg: "bg-orange-500", type: "toggle" as const, value: false },
  { id: "wifi", name: "Wi-Fi", icon: <Wifi className="w-5 h-5 text-white" />, iconBg: "bg-blue-500", type: "value" as const, value: "Kippy" },
  { id: "bluetooth", name: "Bluetooth", icon: <Bluetooth className="w-5 h-5 text-white" />, iconBg: "bg-blue-500", type: "nav" as const, value: "On" },
  { id: "cellular", name: "Cellular", icon: <Radio className="w-5 h-5 text-white" />, iconBg: "bg-green-500", type: "static" as const },
  { id: "hotspot", name: "Personal Hotspot", icon: <Link2 className="w-5 h-5 text-white" />, iconBg: "bg-green-500", type: "value" as const, value: "Off" },
  { id: "battery", name: "Battery", icon: <Battery className="w-5 h-5 text-white" />, iconBg: "bg-green-500", type: "static" as const },
];

const appleAccountKeywords = ["adam", "smith-kipnis", "apple", "account", "personal", "information", "name", "birthday"];

export function Sidebar({
  selectedCategory,
  selectedPanel,
  onCategorySelect,
  onAccountClick,
  isMobile,
  isDesktop = false,
  hideWindowControls = false,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isScrolled, setIsScrolled] = useState(false);
  const { airplaneMode, setAirplaneMode } = useSystemSettings();

  const query = searchQuery.toLowerCase();

  // Filter categories based on search (name or keywords) and platform
  const filteredCategories = categories.filter((category) => {
    // Exclude desktop-only categories on mobile
    if (isMobile && category.desktopOnly) return false;
    return category.name.toLowerCase().includes(query) ||
      category.keywords.some((keyword) => keyword.includes(query));
  });

  // Check if Apple Account matches search
  const showAppleAccount =
    searchQuery === "" ||
    appleAccountKeywords.some((keyword) => keyword.includes(query));

  // Mobile layout - iOS style
  if (isMobile) {
    return (
      <div className="relative flex flex-col h-full select-none w-full bg-background ios:bg-ios-system-grouped-background ios:font-ios">
        {/* Nav with window controls. Without them it is an empty strip. */}
        {hideWindowControls ? null : (
          <SidebarNav isMobile={isMobile} isScrolled={isScrolled} isDesktop={isDesktop} />
        )}

        {/* Scrollable content */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <ScrollArea
            className="h-full"
            viewportClassName="bg-background ios:bg-transparent"
            onScrollCapture={(e: React.UIEvent<HTMLDivElement>) => {
              const viewport = e.currentTarget.querySelector(
                "[data-radix-scroll-area-viewport]"
              );
              if (viewport) {
                setIsScrolled(viewport.scrollTop > 0);
              }
            }}
            isMobile={isMobile}
          >
            <div className="px-4 pt-2 pb-8 min-h-full ios:pb-28">
              <LargeTitle className="hidden px-0 ios:block">Settings</LargeTitle>
              {/* Search bar. On iOS it floats at the bottom of the screen. */}
              <div className="px-0 pb-4 ios:hidden">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search"
                    className="w-full pl-8 pr-8 py-0.5 rounded-lg text-base desktop:text-sm placeholder:text-sm placeholder:text-muted-foreground focus:outline-none bg-[#E8E8E7] dark:bg-[#353533] ios:rounded-xl ios:bg-ios-tertiary-system-fill ios:py-1.5 ios:text-ios-body ios:placeholder:text-[length:var(--text-body-size)]"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                {/* Apple Account card */}
                {showAppleAccount && (
                  <button
                    onClick={onAccountClick}
                    className="w-full flex items-center gap-3 p-3 rounded-xl bg-background mb-4 ios:rounded-[var(--ios-list-radius)] ios:bg-ios-secondary-system-grouped-background ios:p-4"
                  >
                    <Image
                      src="/headshot.jpg"
                      alt="Adam Smith-Kipnis"
                      width={56}
                      height={56}
                      className="rounded-full"
                    />
                    <div className="text-left flex-1">
                      <div className="font-semibold text-lg ios:text-ios-title3 ios:font-semibold">Adam Smith-Kipnis</div>
                      <div className="text-sm text-muted-foreground ios:text-ios-subheadline ios:text-ios-secondary-label">
                        Apple Account, iCloud+, and more
                      </div>
                    </div>
                    <ChevronRight className={cn("w-5 h-5 text-muted-foreground", IOS_LIST_CHEVRON)} />
                  </button>
                )}

                {/* Connectivity section */}
                <div className={cn("rounded-xl bg-background overflow-hidden mb-4 ios:mb-6", IOS_LIST_CARD)}>
                  {connectivityItems.map((item, index) => {
                    const isNav = item.type === "nav";
                    const Wrapper = isNav ? "button" : "div";
                    return (
                      <Wrapper
                        key={item.id}
                        onClick={isNav ? () => onCategorySelect("bluetooth") : undefined}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-3",
                          IOS_LIST_ROW,
                          index < connectivityItems.length - 1 && cn("border-b border-border/50", IOS_LIST_SEPARATOR),
                          isNav && "can-hover:hover:bg-muted/50"
                        )}
                      >
                        <span
                          className={cn(
                            "flex items-center justify-center w-8 h-8 rounded-lg",
                            IOS_LIST_ICON,
                            item.iconBg
                          )}
                        >
                          {item.icon}
                        </span>
                        <span className="flex-1 text-left text-base ios:text-ios-body">{item.name}</span>
                        {item.type === "toggle" && (
                          <SettingsSwitch
                            aria-label="Airplane Mode"
                            checked={airplaneMode}
                            onCheckedChange={setAirplaneMode}
                            isMobile
                          />
                        )}
                        {item.type === "value" && (
                          <span className="text-muted-foreground text-base ios:text-ios-body ios:text-ios-secondary-label">{item.value}</span>
                        )}
                        {item.type === "nav" && (
                          <div className="flex items-center gap-1">
                            <span className="text-muted-foreground text-base ios:text-ios-body ios:text-ios-secondary-label">{item.value}</span>
                            <ChevronRight className={cn("w-5 h-5 text-muted-foreground", IOS_LIST_CHEVRON)} />
                          </div>
                        )}
                      </Wrapper>
                    );
                  })}
                </div>

                {/* Categories in grouped container */}
                <div className={cn("rounded-xl bg-background overflow-hidden", IOS_LIST_CARD)}>
                  {filteredCategories.map((category, index) => (
                    <button
                      key={category.id}
                      onClick={() => onCategorySelect(category.id)}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-3 text-base transition-colors can-hover:hover:bg-muted/50",
                        IOS_LIST_ROW,
                        index < filteredCategories.length - 1 && cn("border-b border-border/50", IOS_LIST_SEPARATOR)
                      )}
                    >
                      <span
                        className={cn(
                          "flex items-center justify-center w-8 h-8 rounded-lg",
                          IOS_LIST_ICON,
                          category.iconBg
                        )}
                      >
                        {category.icon}
                      </span>
                      <span className="flex-1 text-left">{category.name}</span>
                      <ChevronRight className={cn("w-5 h-5 text-muted-foreground", IOS_LIST_CHEVRON)} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </ScrollArea>
        </div>
        {/* iOS 27 floats Settings' search field over the bottom of the list. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden px-7 pb-3 ios:block">
          <SearchField
            variant="floating"
            className="pointer-events-auto"
            value={searchQuery}
            onValueChange={setSearchQuery}
          />
        </div>
      </div>
    );
  }

  // Desktop layout
  return (
    <div className="flex flex-col h-full select-none w-[320px] bg-muted border-r border-border/50">
      {/* Nav with window controls */}
      <SidebarNav isMobile={isMobile} isScrolled={isScrolled} isDesktop={isDesktop} hideWindowControls={hideWindowControls} />

      {/* Scrollable content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <ScrollArea
          className="h-full"
          onScrollCapture={(e: React.UIEvent<HTMLDivElement>) => {
            const viewport = e.currentTarget.querySelector(
              "[data-radix-scroll-area-viewport]"
            );
            if (viewport) {
              setIsScrolled(viewport.scrollTop > 0);
            }
          }}
          isMobile={isMobile}
        >
          <div className="flex flex-col w-full">
            <div className="w-[320px] px-2">
              {/* Search bar */}
              <div className="p-2">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search"
                    className="w-full pl-8 pr-8 py-0.5 rounded-lg text-base desktop:text-sm placeholder:text-sm placeholder:text-muted-foreground focus:outline-none bg-[#E8E8E7] dark:bg-[#353533]"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Apple Account */}
              {showAppleAccount && (
                <div className="py-2">
                  <button
                    onClick={onAccountClick}
                    className={cn(
                      "w-full flex items-center gap-3 p-2 rounded-lg transition-colors",
                      selectedPanel === "personal-info"
                        ? "bg-zinc-300 dark:bg-zinc-600"
                        : "can-hover:hover:bg-background/50"
                    )}
                  >
                    <Image
                      src="/headshot.jpg"
                      alt="Adam Smith-Kipnis"
                      width={48}
                      height={48}
                      className="rounded-full"
                    />
                    <div className="text-left">
                      <div className="font-medium text-xs">Adam Smith-Kipnis</div>
                      <div className="text-[10px] text-muted-foreground">Apple Account</div>
                    </div>
                  </button>
                </div>
              )}

              {/* Categories */}
              <div className="py-2">
                <div className="space-y-0.5">
                  {filteredCategories.map((category) => {
                    const isSelected = selectedCategory === category.id && selectedPanel !== "personal-info";
                    return (
                      <button
                        key={category.id}
                        onClick={() => onCategorySelect(category.id)}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs transition-colors",
                          isSelected
                            ? "bg-zinc-300 dark:bg-zinc-600 text-foreground"
                            : "can-hover:hover:bg-background/50 text-foreground"
                        )}
                      >
                        <span
                          className={cn(
                            "flex items-center justify-center w-7 h-7 rounded-md",
                            category.iconBg
                          )}
                        >
                          {category.icon}
                        </span>
                        <span>{category.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
