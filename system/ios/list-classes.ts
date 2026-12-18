/**
 * The iOS inset grouped list, as classes for apps that are shared with the
 * desktop and add their iOS layout in place. Every class is behind the `ios:`
 * variant, so outside the iOS shell these strings do nothing.
 *
 * Sizes come from `--ios-list-*` (design-tokens/build-tokens.mjs): the row
 * height, icon size and separator inset were measured from iOS 27 simulator
 * screenshots; the corner radius is hand-seeded.
 */

/** The rounded cell group, on the secondary grouped background. */
export const IOS_LIST_CARD =
  "ios:overflow-hidden ios:rounded-[var(--ios-list-radius)] ios:bg-ios-secondary-system-grouped-background";

/** A row: 52pt at least, body type. */
export const IOS_LIST_ROW =
  "ios:relative ios:min-h-[var(--ios-list-row-height)] ios:px-[18px] ios:py-0 ios:text-ios-body ios:text-ios-label";

/**
 * The line under a row that has another below it. iOS starts it at the row's
 * text, past the icon, not at the edge of the cell.
 */
export const IOS_LIST_SEPARATOR =
  "ios:border-b-0 ios:after:absolute ios:after:bottom-0 ios:after:left-[var(--ios-list-separator-inset)] ios:after:right-[18px] ios:after:h-px ios:after:bg-ios-separator";

/** The same line for a row with no icon, starting at the text's left edge. */
export const IOS_LIST_SEPARATOR_TEXT_ONLY =
  "ios:border-b-0 ios:after:absolute ios:after:bottom-0 ios:after:left-[18px] ios:after:right-[18px] ios:after:h-px ios:after:bg-ios-separator";

/** The rounded-square icon that leads a Settings-style row. */
export const IOS_LIST_ICON =
  "ios:h-[var(--ios-list-icon-size)] ios:w-[var(--ios-list-icon-size)] ios:rounded-[7px]";

/** The disclosure chevron at the end of a row. */
export const IOS_LIST_CHEVRON = "ios:h-4 ios:w-4 ios:text-ios-tertiary-label";

/**
 * Regular glass (see glass.tsx) as classes, for a control an app shares with
 * the desktop: a round toolbar button, a capsule field. The tint, blur and
 * shadow are the same hand-seeded values `Glass` uses.
 */
export const IOS_GLASS =
  "ios:border ios:border-ios-separator ios:bg-[color-mix(in_srgb,var(--color-system-background)_var(--ios-glass-tint),transparent)] ios:shadow-[0_2px_12px_rgb(0_0_0/0.08)] ios:backdrop-blur-[var(--ios-glass-blur)]";

/** A round glass toolbar button, 44pt across. */
export const IOS_GLASS_BUTTON = `${IOS_GLASS} ios:grid ios:h-11 ios:w-11 ios:place-items-center ios:rounded-full ios:p-0 ios:text-ios-label`;
