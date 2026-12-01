import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * A translucent iOS surface: bars, the dock, floating controls.
 *
 * The tint is the extracted system background. How much of it shows, the blur
 * and the saturation are hand-seeded (`--ios-glass-*`, design-tokens/README.md):
 * Liquid Glass is composited by the system and cannot be read from any API.
 */
export function Glass({ className, style, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("border border-ios-separator", className)}
      style={{
        backgroundColor: "color-mix(in srgb, var(--color-system-background) 72%, transparent)",
        backdropFilter: "blur(var(--ios-glass-blur)) saturate(var(--ios-glass-saturate))",
        WebkitBackdropFilter: "blur(var(--ios-glass-blur)) saturate(var(--ios-glass-saturate))",
        ...style,
      }}
      {...props}
    />
  );
}
