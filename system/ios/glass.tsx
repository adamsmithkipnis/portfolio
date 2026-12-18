import type { CSSProperties, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * A translucent iOS surface: bars, the dock, and the floating capsules iOS 27
 * puts its controls in.
 *
 * The tint is the extracted system background. How much of it shows, the blur
 * and the saturation are hand-seeded (`--ios-glass-*`, design-tokens/README.md):
 * Liquid Glass is composited by the system and cannot be read from any API.
 */
const BACKDROP = "blur(var(--ios-glass-blur)) saturate(var(--ios-glass-saturate))";

/**
 * The glass itself, for surfaces that cannot be a `Glass` element (a button,
 * an input's capsule).
 */
export const GLASS_STYLE: CSSProperties = {
  backgroundColor: "color-mix(in srgb, var(--color-system-background) var(--ios-glass-tint), transparent)",
  backdropFilter: BACKDROP,
  WebkitBackdropFilter: BACKDROP,
};

/**
 * Clear glass: what sits straight over the wallpaper or a dimmed screen (the
 * dock, Control Center's modules, widgets). Almost no tint of its own, so the
 * picture behind shows through in either appearance, and a rim that catches
 * the light: bright along the top edge, faint around the rest.
 */
export const CLEAR_GLASS_STYLE: CSSProperties = {
  backgroundColor: "var(--ios-glass-clear-fill)",
  backdropFilter: BACKDROP,
  WebkitBackdropFilter: BACKDROP,
  boxShadow: [
    "inset 0 1px 0.5px var(--ios-glass-rim)",
    "inset 0 0 0 1px var(--ios-glass-rim-soft)",
    "inset 0 -1px 0.5px var(--ios-glass-rim-soft)",
    "0 8px 24px rgb(0 0 0 / 0.12)",
  ].join(", "),
};

interface GlassProps extends HTMLAttributes<HTMLDivElement> {
  /** `clear` for a surface straight over the wallpaper. */
  variant?: "regular" | "clear";
}

export function Glass({ className, style, variant = "regular", ...props }: GlassProps) {
  return (
    <div
      className={cn(variant === "regular" && "border border-ios-separator shadow-[0_2px_12px_rgb(0_0_0/0.08)]", className)}
      style={{
        ...(variant === "clear" ? CLEAR_GLASS_STYLE : GLASS_STYLE),
        ...style,
      }}
      {...props}
    />
  );
}
