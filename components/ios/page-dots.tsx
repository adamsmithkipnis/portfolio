"use client";

import { cn } from "@/lib/utils";

interface PageDotsProps {
  /** Which of the two pages is showing. */
  current: "today" | "home";
  /** Go to the other page. */
  onSwitch: () => void;
}

/**
 * The Home Screen's page dots, with Today View as the page before the first.
 * They are the tap equivalent of swiping between the two.
 */
export function PageDots({ current, onSwitch }: PageDotsProps) {
  return (
    <div className="flex justify-center" role="tablist" aria-label="Home Screen pages">
      {(["today", "home"] as const).map((page) => (
        <button
          key={page}
          type="button"
          role="tab"
          aria-selected={page === current}
          aria-label={page === "today" ? "Today View" : "Home Screen"}
          data-testid={`ios-page-${page}`}
          // A full-height target around a small dot.
          className="flex h-11 w-7 items-center justify-center"
          onClick={page === current ? undefined : onSwitch}
        >
          <span className={cn("h-2 w-2 rounded-full bg-white", page !== current && "opacity-40")} />
        </button>
      ))}
    </div>
  );
}
