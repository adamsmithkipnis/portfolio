"use client";

import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { getIOSAppName } from "@/lib/app-availability";
import { type GestureSample, resolveCardGesture } from "@/lib/ios/gestures";
import type { AppConfig } from "@/types/apps";

/** How much of the simulated screen a card takes. Hand-seeded. */
export const SWITCHER_CARD_SCALE = 0.68;

interface SwitcherCardChromeProps {
  app: AppConfig;
  onOpen: () => void;
  onClose: () => void;
  /** Reports the drag so the card can follow the finger. */
  onDrag: (offsetY: number) => void;
}

/**
 * Everything on an App Switcher card except the app itself: its name, a close
 * button, and the surface that takes the touch. The app underneath is inert
 * while it is a card, so a tap or drag here is the only way in.
 */
export function SwitcherCardChrome({ app, onOpen, onClose, onDrag }: SwitcherCardChromeProps) {
  const samples = useRef<GestureSample[]>([]);
  const [pressed, setPressed] = useState(false);
  const name = getIOSAppName(app);

  const track = (event: React.PointerEvent) => {
    samples.current.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
  };
  const reset = () => {
    samples.current = [];
    setPressed(false);
    onDrag(0);
  };

  return (
    <>
      <div className="absolute -top-9 left-1 right-0 flex select-none items-center gap-2 text-white">
        <span className="block h-6 w-6 shrink-0 overflow-hidden rounded-md">
          <Image src={app.icon} alt="" width={48} height={48} className="h-full w-full scale-[1.22]" draggable={false} />
        </span>
        <span className="min-w-0 flex-1 truncate text-ios-subheadline font-semibold drop-shadow">{name}</span>
        {/* The tap equivalent of dragging the card up. */}
        <button
          type="button"
          aria-label={`Close ${name}`}
          data-testid={`ios-card-close-${app.id}`}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
        >
          <X size={16} />
        </button>
      </div>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${name}`}
        data-testid={`ios-card-${app.id}`}
        className="absolute inset-0 rounded-[1.75rem] outline-none"
        // Sideways is the browser's (the row of cards scrolls); up and down is ours.
        style={{ touchAction: "pan-x", opacity: pressed ? 0.9 : 1 }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") onOpen();
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          samples.current = [];
          track(event);
          setPressed(true);
        }}
        onPointerMove={(event) => {
          if (samples.current.length === 0 || event.buttons === 0) return;
          track(event);
          onDrag(Math.min(0, event.clientY - samples.current[0].y));
        }}
        onPointerUp={(event) => {
          if (samples.current.length === 0) return;
          track(event);
          const result = resolveCardGesture(samples.current);
          reset();
          if (result === "open") onOpen();
          if (result === "close") onClose();
        }}
        // The browser took the touch to scroll the row.
        onPointerCancel={reset}
      />
    </>
  );
}

/** What a card shows for an app that has not been opened since the page loaded. */
export function SwitcherCardPlaceholder({ app }: { app: AppConfig }): ReactNode {
  return (
    <div className="flex h-full items-center justify-center">
      <span className="block h-20 w-20 overflow-hidden" style={{ borderRadius: "var(--ios-icon-radius)" }}>
        <Image src={app.icon} alt="" width={160} height={160} className="h-full w-full scale-[1.22]" draggable={false} />
      </span>
    </div>
  );
}
