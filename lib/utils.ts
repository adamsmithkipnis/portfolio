import { type ClassValue, clsx } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * The iOS type styles (`text-ios-body`, …) from design-tokens. tailwind-merge
 * only knows Tailwind's own font sizes, so without this it takes them for text
 * colours and drops them whenever a real text colour follows.
 */
const IOS_TEXT_STYLES = [
  "large-title",
  "title1",
  "title2",
  "title3",
  "headline",
  "body",
  "callout",
  "subheadline",
  "footnote",
  "caption1",
  "caption2",
].map((style) => `ios-${style}`)

const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: IOS_TEXT_STYLES }] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}