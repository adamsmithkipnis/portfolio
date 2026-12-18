"use client";

import { Bluetooth, Contrast, Moon, NotebookPen, Radio, Sun, Volume2, Wifi, type LucideIcon } from "lucide-react";
import { useTheme } from "next-themes";
import type { ReactNode } from "react";
import { useSystemSettings } from "@/lib/system-settings-context";
import { cn } from "@/lib/utils";
import { SystemPanel } from "./system-panel";

interface ControlCenterProps {
  onDismiss: () => void;
  onOpenApp: (appId: string) => void;
}

/** The dark glass every module sits on. Hand-tuned by eye against the iPad. */
const MODULE = "border border-white/10 bg-black/30 backdrop-blur-xl";

/**
 * Control Center, pulled down from the status bar's right corner.
 *
 * Only controls that change something here are present: the connectivity
 * switches and Focus are the same settings the Settings app shows, the sliders
 * dim the simulated screen and set the volume of the site's sounds, and the
 * appearance button switches light and dark. The real one's other controls
 * (flashlight, camera, Now Playing for a player we cannot drive) would do
 * nothing, so they are left out.
 */
export function ControlCenter({ onDismiss, onOpenApp }: ControlCenterProps) {
  const settings = useSystemSettings();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const focusOn = settings.focusMode !== "off";

  return (
    <SystemPanel name="Control Center" testId="ios-control-center" onDismiss={onDismiss} className="slide-in-from-top-6">
      <div
        className="relative mx-auto grid w-full max-w-[22rem] grid-cols-4 gap-3.5 px-6"
        style={{ paddingTop: "calc(var(--ios-safe-top) + 1.25rem)" }}
      >
        <div className={cn(MODULE, "col-span-2 row-span-2 flex aspect-square flex-col justify-between rounded-[2rem] p-3.5")}>
          <ConnectivityRow
            icon={Wifi}
            label="Wi-Fi"
            status={settings.wifiEnabled ? "On" : "Off"}
            on={settings.wifiEnabled}
            onToggle={() => settings.setWifiEnabled(!settings.wifiEnabled)}
          />
          <ConnectivityRow
            icon={Bluetooth}
            label="Bluetooth"
            status={settings.bluetoothEnabled ? "On" : "Off"}
            on={settings.bluetoothEnabled}
            onToggle={() => settings.setBluetoothEnabled(!settings.bluetoothEnabled)}
          />
          <ConnectivityRow
            icon={Radio}
            label="AirDrop"
            status={settings.airdropMode === "everyone" ? "Everyone" : "Contacts Only"}
            on={settings.airdropMode === "everyone"}
            onToggle={() => settings.setAirdropMode(settings.airdropMode === "everyone" ? "contacts" : "everyone")}
          />
        </div>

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
            // Two cells and the gap between them wide, one cell tall.
            "col-span-2 flex aspect-[2.2/1] items-center gap-3 rounded-full px-3 text-left",
            focusOn ? "bg-white text-black" : cn(MODULE, "text-white")
          )}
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
      </div>
    </SystemPanel>
  );
}

function ConnectivityRow({
  icon: Icon,
  label,
  status,
  on,
  onToggle,
}: {
  icon: LucideIcon;
  label: string;
  status: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${label}, ${status}`}
      className="flex items-center gap-2.5 text-left text-white"
      onClick={onToggle}
    >
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors",
          on ? "bg-ios-system-blue" : "bg-white/20"
        )}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-ios-footnote font-semibold">{label}</span>
        <span className="block truncate text-ios-caption2 text-white/60">{status}</span>
      </span>
    </button>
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
      className={cn(
        "flex aspect-square items-center justify-center rounded-full",
        pressed ? "bg-white text-black" : cn(MODULE, "text-white")
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const KEY_STEP = 5;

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
      className={cn(MODULE, "relative row-span-2 cursor-pointer select-none overflow-hidden rounded-[1.75rem] outline-none")}
      style={{ touchAction: "none" }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setFromPointer(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 0) setFromPointer(event);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowRight") onChange(Math.min(100, value + KEY_STEP));
        if (event.key === "ArrowDown" || event.key === "ArrowLeft") onChange(Math.max(min, value - KEY_STEP));
      }}
    >
      <div className="absolute inset-x-0 bottom-0 bg-white" style={{ height: `${value}%` }} />
      {/* Inverts over the fill, so the glyph reads at any level. */}
      <Icon className="absolute bottom-4 left-1/2 h-6 w-6 -translate-x-1/2 text-white mix-blend-difference" aria-hidden />
    </div>
  );
}
