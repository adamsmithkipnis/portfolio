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
/**
 * The glass itself, for surfaces that cannot be a `Glass` element (a button,
 * an input's capsule).
 */
export const GLASS_STYLE: CSSProperties = {
  backgroundColor: "color-mix(in srgb, var(--color-system-background) var(--ios-glass-tint), transparent)",
  backdropFilter: "blur(var(--ios-glass-blur)) saturate(var(--ios-glass-saturate))",
  WebkitBackdropFilter: "blur(var(--ios-glass-blur)) saturate(var(--ios-glass-saturate))",
};

export function Glass({ className, style, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("border border-ios-separator shadow-[0_2px_12px_rgb(0_0_0/0.08)]", className)}
      style={{
        ...GLASS_STYLE,
        ...style,
      }}
      {...props}
    />
  );
}
