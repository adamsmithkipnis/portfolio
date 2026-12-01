import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface ToolbarButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Every toolbar button is an icon; this is its accessible name. */
  label: string;
}

/** An icon button in an iOS bar, at the 44pt minimum touch target. */
export function ToolbarButton({ label, className, children, ...props }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ios-system-blue disabled:text-ios-tertiary-label",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
