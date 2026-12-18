"use client";

interface PageDotsProps {
  onOpenToday: () => void;
}

/**
 * The Home Screen's page indicator. There is one page, so one dot; the mark
 * before it is the tap equivalent of swiping right for Today View, which is an
 * overlay on the Home Screen and has no dots of its own.
 */
export function PageDots({ onOpenToday }: PageDotsProps) {
  return (
    <div className="flex items-center justify-center">
      <button
        type="button"
        aria-label="Today View"
        data-testid="ios-page-today"
        // A full-height target around a small mark.
        className="flex h-11 w-9 items-center justify-end pr-1.5"
        onClick={onOpenToday}
      >
        <span className="h-2 w-3.5 rounded-full bg-white opacity-40" />
      </button>
      <span aria-hidden className="mr-9 h-2 w-2 rounded-full bg-white" />
    </div>
  );
}
