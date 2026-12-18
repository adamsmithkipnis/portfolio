"use client";

import type { InputHTMLAttributes } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { GLASS_STYLE } from "./glass";

interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type"> {
  value: string;
  onValueChange: (value: string) => void;
  /**
   * `inline` sits in the page under a title, filled, as in Files.
   * `floating` is the glass capsule iOS 27 floats at the bottom of Settings
   * and Messages.
   */
  variant?: "inline" | "floating";
  className?: string;
}

/**
 * The iOS search field: a 44pt capsule with a magnifier. The real one ends in
 * a dictation microphone; that is left out here, because it would do nothing.
 */
export function SearchField({
  value,
  onValueChange,
  variant = "inline",
  className,
  placeholder = "Search",
  ...props
}: SearchFieldProps) {
  const floating = variant === "floating";
  return (
    <div
      className={cn(
        "relative flex h-11 items-center rounded-full font-ios",
        floating
          ? "h-12 border border-ios-separator shadow-[0_2px_12px_rgb(0_0_0/0.08)]"
          : "bg-ios-tertiary-system-fill",
        className
      )}
      style={floating ? GLASS_STYLE : undefined}
    >
      <Search aria-hidden size={19} strokeWidth={2.4} className="pointer-events-none absolute left-3.5 text-ios-label" />
      <input
        type="text"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        className="h-full w-full rounded-full bg-transparent pl-11 pr-10 text-ios-body text-ios-label outline-none placeholder:text-ios-secondary-label"
        {...props}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          className="absolute right-2 flex h-8 w-8 items-center justify-center text-ios-secondary-label"
          onClick={() => onValueChange("")}
        >
          <X size={16} />
        </button>
      ) : null}
    </div>
  );
}
