import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface NavigationBarProps {
  title: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}

/** A standard-height iOS navigation bar: centred title between two slots. */
export function NavigationBar({ title, leading, trailing, className }: NavigationBarProps) {
  return (
    <div className={cn("relative flex h-ios-navigation-bar-regular shrink-0 select-none items-center justify-between px-2", className)}>
      <div className="z-[1] flex min-w-11 items-center">{leading}</div>
      <div className="pointer-events-none absolute inset-x-16 truncate text-center text-ios-headline text-ios-label">
        {title}
      </div>
      <div className="z-[1] flex min-w-11 items-center justify-end">{trailing}</div>
    </div>
  );
}
