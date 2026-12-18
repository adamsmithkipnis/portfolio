import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The large title that heads an iOS app's root screen ("Browse", "Messages").
 * Apps shared with the desktop render it hidden and reveal it inside the iOS
 * shell with `hidden ios:block`.
 */
export function LargeTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h1 className={cn("select-none px-4 pb-2 pt-1 text-ios-large-title font-bold text-ios-label", className)}>
      {children}
    </h1>
  );
}
