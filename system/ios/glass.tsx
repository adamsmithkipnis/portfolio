import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * A translucent iOS surface: bars, the dock, floating controls.
 *
 * The blur and opacity are hand-seeded stand-ins until the iOS tokens exist
 * (design-tokens/README.md); Liquid Glass cannot be extracted in any case.
 */
export function Glass({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("border border-border/40 bg-background/70 backdrop-blur-xl backdrop-saturate-150", className)}
      {...props}
    />
  );
}
