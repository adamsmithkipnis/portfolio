import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { GLASS_STYLE } from "./glass";

interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** The button is an icon; this is its accessible name. */
  label: string;
}

/**
 * A round, floating glass button, 44pt across: the back, more and tab
 * buttons that iOS 27 floats over content in place of a bar.
 */
export function GlassButton({ label, className, style, children, ...props }: GlassButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ios-separator text-ios-label shadow-[0_2px_12px_rgb(0_0_0/0.08)] disabled:text-ios-tertiary-label",
        className
      )}
      style={{
        ...GLASS_STYLE,
        ...style,
      }}
      {...props}
    >
      {children}
    </button>
  );
}
