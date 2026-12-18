"use client";

import Image from "next/image";
import {
  Bluetooth,
  Contrast,
  Heart,
  Moon,
  Music,
  NotebookPen,
  Plane,
  Radio,
  RadioTower,
  Sun,
  Volume1,
  Volume2,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useState, type CSSProperties, type ReactNode } from "react";
import { getAppConfigOrNull, getIOSAppName } from "@/lib/app-availability";
import { useSystemSettings } from "@/lib/system-settings-context";
import { cn } from "@/lib/utils";
import { CLEAR_GLASS_STYLE } from "@/system/ios/glass";
import { SystemPanel } from "./system-panel";

interface ControlCenterProps {
  onDismiss: () => void;
  onOpenApp: (appId: string) => void;
}

type Page = "all" | "music" | "connectivity";

const PAGES: { id: Page; name: string; icon: LucideIcon }[] = [
  { id: "all", name: "Favorites", icon: Heart },
  { id: "music", name: "Now Playing", icon: Music },
  { id: "connectivity", name: "Connectivity", icon: RadioTower },
];

/**
 * The module grid: four columns of `--ios-cc-unit`, `--ios-cc-gap` apart.
 * Those two and the large corner are hand-seeded from the proportions of the
 * iPad's Control Center (design-tokens/build-tokens.mjs), not measured values.
 */
const GRID: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(4, var(--ios-cc-unit))",
  gridAutoRows: "var(--ios-cc-unit)",
  gap: "var(--ios-cc-gap)",
};
/** A module two units square, or larger. One unit tall is a full capsule. */
const LARGE: CSSProperties = { ...CLEAR_GLASS_STYLE, borderRadius: "var(--ios-cc-radius)" };
const ON = "bg-ios-system-blue text-white";
const OFF = "bg-white/20 text-white";

/**
 * Control Center, pulled down from the status bar's right corner. Its three
 * pages are the real one's: everything, Now Playing, and connectivity, chosen
 * from the marks down the right edge.
 *
 * Only controls that change something here are present. The connectivity
 * switches and Focus are the settings the Settings app shows; Airplane Mode
 * changes the status bar; the sliders dim the simulated screen and set the
 * volume of the site's sounds. Spotify plays in its own embedded player, which
 * nothing outside it can drive, so Now Playing is a way into the app and has
 * no transport of its own.
 */
export function ControlCenter({ onDismiss, onOpenApp }: ControlCenterProps) {
  const [page, setPage] = useState<Page>("all");
  const settings = useSystemSettings();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const focusOn = settings.focusMode !== "off";
  const spotify = getAppConfigOrNull("spotify");

  const airplane = {
    label: "Airplane Mode",
    icon: Plane,
    on: settings.airplaneMode,
    status: settings.airplaneMode ? "On" : "Off",
    onColor: "bg-ios-system-orange text-white",
    toggle: () => settings.setAirplaneMode(!settings.airplaneMode),
  };
  const wifi = {
    label: "Wi-Fi",
    icon: Wifi,
    on: settings.wifiEnabled,
    status: settings.wifiEnabled ? "On" : "Off",
    onColor: ON,
    toggle: () => settings.setWifiEnabled(!settings.wifiEnabled),
  };
  const bluetooth = {
    label: "Bluetooth",
    icon: Bluetooth,
    on: settings.bluetoothEnabled,
    status: settings.bluetoothEnabled ? "On" : "Off",
    onColor: ON,
    toggle: () => settings.setBluetoothEnabled(!settings.bluetoothEnabled),
  };
  const airdrop = {
    label: "AirDrop",
    icon: Radio,
    on: settings.airdropMode === "everyone",
    status: settings.airdropMode === "everyone" ? "Everyone" : "Contacts Only",
    onColor: ON,
    toggle: () => settings.setAirdropMode(settings.airdropMode === "everyone" ? "contacts" : "everyone"),
  };

  return (
    <SystemPanel name="Control Center" testId="ios-control-center" onDismiss={onDismiss} className="slide-in-from-top-6">
      <div
        className="mx-auto w-fit"
        style={{ ...GRID, marginTop: "calc(var(--ios-safe-top) + 1.25rem)" }}
        data-testid={`ios-cc-page-${page}`}
      >
        {page === "all" ? (
          <>
            <div className="col-span-2 row-span-2 grid grid-cols-2 gap-3 p-3.5" style={LARGE}>
              {[airplane, airdrop, wifi, bluetooth].map((control) => (
                <RoundToggle key={control.label} {...control} />
              ))}
            </div>

            {spotify ? (
              <button
                type="button"
                data-testid="ios-cc-now-playing"
                className="col-span-2 row-span-2 flex flex-col justify-between p-3.5 text-left"
                style={LARGE}
                onClick={() => onOpenApp(spotify.id)}
              >
                <AppArtwork src={spotify.icon} className="h-12 w-12" />
                <span>
                  <span className="block text-ios-subheadline font-semibold">{getIOSAppName(spotify)}</span>
                  <span className="block text-ios-footnote text-white/60">Open to play</span>
                </span>
              </button>
            ) : null}

            <RoundControl
              label={isDark ? "Dark Mode, on" : "Dark Mode, off"}
              testId="ios-cc-appearance"
              pressed={isDark}
              onClick={() => setTheme(isDark ? "light" : "dark")}
            >
              <Contrast className="h-6 w-6" aria-hidden />
            </RoundControl>
            <RoundControl label="Open Notes" testId="ios-cc-notes" onClick={() => onOpenApp("notes")}>
              <NotebookPen className="h-6 w-6" aria-hidden />
            </RoundControl>

            <TallSlider
              label="Brightness"
              icon={Sun}
              value={settings.brightness}
              // The setting stops at 20 so the screen never goes black.
              min={20}
              onChange={settings.setBrightness}
            />
            <TallSlider label="Volume" icon={Volume2} value={settings.volume} min={0} onChange={settings.setVolume} />

            <button
              type="button"
              aria-pressed={focusOn}
              data-testid="ios-cc-focus"
              className={cn(
                "col-span-2 flex items-center gap-3 rounded-full px-3.5 text-left",
                focusOn && "bg-white text-black"
              )}
              style={focusOn ? undefined : CLEAR_GLASS_STYLE}
              onClick={() => settings.setFocusMode(focusOn ? "off" : "doNotDisturb")}
            >
              <span
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
                  focusOn ? "bg-ios-system-indigo text-white" : "bg-white/20"
                )}
              >
                <Moon className="h-5 w-5" fill="currentColor" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-ios-subheadline font-semibold">Focus</span>
                {focusOn ? <span className="block truncate text-ios-caption2 opacity-60">Do Not Disturb</span> : null}
              </span>
            </button>
          </>
        ) : null}

        {page === "music" && spotify ? (
          <div className="col-span-4 row-span-4 flex flex-col items-center justify-between p-6" style={LARGE}>
            <AppArtwork src={spotify.icon} className="h-28 w-28" />
            <div className="text-center">
              <p className="text-ios-headline">{getIOSAppName(spotify)}</p>
              <p className="text-ios-footnote text-white/60">Playback is controlled in the app</p>
            </div>
            <WideSlider label="Volume" value={settings.volume} onChange={settings.setVolume} />
            <button
              type="button"
              data-testid="ios-cc-open-spotify"
              className="flex h-10 items-center rounded-full bg-white/20 px-5 text-ios-subheadline font-semibold"
              onClick={() => onOpenApp(spotify.id)}
            >
              Open {getIOSAppName(spotify)}
            </button>
          </div>
        ) : null}

        {page === "connectivity" ? (
          <>
            <button
              type="button"
              aria-pressed={airplane.on}
              aria-label={`${airplane.label}, ${airplane.status}`}
              className="col-span-4 flex items-center gap-3 rounded-full px-3.5 text-left"
              style={CLEAR_GLASS_STYLE}
              onClick={airplane.toggle}
            >
              <ToggleDisc {...airplane} className="h-11 w-11" />
              <Label name={airplane.label} status={airplane.status} />
            </button>
            {[wifi, airdrop, bluetooth].map((control) => (
              <button
                key={control.label}
                type="button"
                aria-pressed={control.on}
                aria-label={`${control.label}, ${control.status}`}
                className="col-span-2 row-span-2 flex flex-col justify-between p-3.5 text-left"
                style={LARGE}
                onClick={control.toggle}
              >
                <ToggleDisc {...control} className="h-11 w-11" />
                <Label name={control.label} status={control.status} />
              </button>
            ))}
          </>
        ) : null}
      </div>

      {/* The page marks, down the right edge as on the device. */}
      <div
        role="tablist"
        aria-label="Control Center pages"
        aria-orientation="vertical"
        className="absolute right-0 flex flex-col"
        style={{ top: "calc(var(--ios-safe-top) + 1.25rem + var(--ios-cc-unit) * 1.5)" }}
      >
        {PAGES.map(({ id, name, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={id === page}
            aria-label={name}
            data-testid={`ios-cc-tab-${id}`}
            className={cn("flex h-11 w-9 items-center justify-center", id !== page && "opacity-45")}
            onClick={() => setPage(id)}
          >
            <Icon className="h-[18px] w-[18px]" fill={id === "all" ? "currentColor" : "none"} aria-hidden />
          </button>
        ))}
      </div>
    </SystemPanel>
  );
}

interface Toggle {
  label: string;
  icon: LucideIcon;
  on: boolean;
  status: string;
  onColor: string;
  toggle: () => void;
}

function ToggleDisc({ icon: Icon, on, onColor, className }: Toggle & { className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full transition-colors", on ? onColor : OFF, className)}>
      <Icon className="h-[45%] w-[45%]" aria-hidden />
    </span>
  );
}

/** One of the four discs in the connectivity cluster. */
function RoundToggle(control: Toggle) {
  return (
    <button
      type="button"
      aria-pressed={control.on}
      aria-label={`${control.label}, ${control.status}`}
      className="flex"
      onClick={control.toggle}
    >
      <ToggleDisc {...control} className="h-full w-full" />
    </button>
  );
}

function Label({ name, status }: { name: string; status: string }) {
  return (
    <span className="min-w-0">
      <span className="block truncate text-ios-subheadline font-semibold">{name}</span>
      <span className="block truncate text-ios-footnote text-white/60">{status}</span>
    </span>
  );
}

function AppArtwork({ src, className }: { src: string; className?: string }) {
  return (
    <span className={cn("block shrink-0 overflow-hidden", className)} style={{ borderRadius: "var(--ios-icon-radius)" }}>
      <Image src={src} alt="" width={224} height={224} className="h-full w-full scale-[1.22]" />
    </span>
  );
}

function RoundControl({
  label,
  testId,
  pressed,
  onClick,
  children,
}: {
  label: string;
  testId: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      data-testid={testId}
      className={cn("flex items-center justify-center rounded-full", pressed && "bg-white text-black")}
      style={pressed ? undefined : CLEAR_GLASS_STYLE}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const KEY_STEP = 5;

function sliderKeys(value: number, min: number, onChange: (value: number) => void) {
  return (event: React.KeyboardEvent) => {
    if (event.key === "ArrowUp" || event.key === "ArrowRight") onChange(Math.min(100, value + KEY_STEP));
    if (event.key === "ArrowDown" || event.key === "ArrowLeft") onChange(Math.max(min, value - KEY_STEP));
  };
}

/** A tall slider pill: drag or tap anywhere on it, or use the arrow keys. */
function TallSlider({
  label,
  icon: Icon,
  value,
  min,
  onChange,
}: {
  label: string;
  icon: LucideIcon;
  value: number;
  min: number;
  onChange: (value: number) => void;
}) {
  const setFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const track = event.currentTarget.getBoundingClientRect();
    const fraction = 1 - (event.clientY - track.top) / track.height;
    onChange(Math.round(Math.min(100, Math.max(min, fraction * 100))));
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      data-testid={`ios-cc-${label.toLowerCase()}`}
      className="relative row-span-2 cursor-pointer select-none overflow-hidden rounded-full outline-none"
      style={{ ...CLEAR_GLASS_STYLE, touchAction: "none" }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setFromPointer(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 0) setFromPointer(event);
      }}
      onKeyDown={sliderKeys(value, min, onChange)}
    >
      <div className="absolute inset-x-0 bottom-0 bg-white" style={{ height: `${value}%` }} />
      {/* Inverts over the fill, so the glyph reads at any level. */}
      <Icon className="absolute bottom-4 left-1/2 h-6 w-6 -translate-x-1/2 text-white mix-blend-difference" aria-hidden />
    </div>
  );
}

/** The Now Playing page's volume: a thin track between two speakers. */
function WideSlider({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const setFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const track = event.currentTarget.getBoundingClientRect();
    onChange(Math.round(Math.min(100, Math.max(0, ((event.clientX - track.left) / track.width) * 100))));
  };

  return (
    <div className="flex w-full items-center gap-3">
      <Volume1 className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        data-testid="ios-cc-volume-wide"
        // A tall target around a thin track.
        className="flex h-11 flex-1 cursor-pointer items-center outline-none"
        style={{ touchAction: "none" }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setFromPointer(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons !== 0) setFromPointer(event);
        }}
        onKeyDown={sliderKeys(value, 0, onChange)}
      >
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/25">
          <div className="h-full bg-white" style={{ width: `${value}%` }} />
        </div>
      </div>
      <Volume2 className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
    </div>
  );
}
