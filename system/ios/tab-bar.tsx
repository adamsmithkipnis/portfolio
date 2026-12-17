import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Glass } from "./glass";

export interface TabBarItem<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
}

interface TabBarProps<T extends string> {
  items: readonly TabBarItem<T>[];
  selected: T;
  onSelect: (id: T) => void;
  className?: string;
}

/**
 * The iOS 27 tab bar: a glass capsule floating over the bottom of the screen,
 * the selected tab tinted and set in a lighter capsule of its own.
 */
export function TabBar<T extends string>({ items, selected, onSelect, className }: TabBarProps<T>) {
  return (
    <Glass
      role="tablist"
      className={cn("pointer-events-auto flex select-none items-stretch gap-1 rounded-full p-1 font-ios", className)}
    >
      {items.map((item) => {
        const isSelected = item.id === selected;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            className={cn(
              "flex h-[54px] min-w-[86px] flex-col items-center justify-center gap-0.5 rounded-full px-3 text-[10px] font-semibold",
              isSelected ? "bg-ios-tertiary-system-fill text-ios-system-blue" : "text-ios-label"
            )}
            onClick={() => onSelect(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </Glass>
  );
}
