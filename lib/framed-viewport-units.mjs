/**
 * Give a framed page's viewport-height units a fixed size.
 *
 * The archived site spaces itself in `vh`, so how its top looks depends on how
 * tall the frame is, which is different on every phone and changes as the
 * browser's bars come and go. The pictures the iOS shell swaps in for the live
 * page (lib/archive-snapshots.ts) can only match a page whose layout does not
 * depend on that, so the shell's Safari and the capture script both run this
 * on the page, with the same size.
 *
 * Rewrites the page's own style rules in place. Self-contained, because the
 * capture script sends its source into the page it photographs.
 *
 * @param {Document} doc
 * @param {number} pxPerVh
 */
export function pinViewportUnits(doc, pxPerVh) {
  const unit = /(-?\d*\.?\d+)[dsl]?vh\b/g;
  /** @param {CSSRuleList} rules */
  const visit = (rules) => {
    for (const rule of Array.from(rules)) {
      const style = /** @type {CSSStyleRule} */ (rule).style;
      if (style && /vh\b/.test(style.cssText)) {
        for (const name of Array.from(style)) {
          const value = style.getPropertyValue(name);
          if (!/vh\b/.test(value)) continue;
          const pinned = value.replace(unit, (_, amount) => `${Math.round(Number(amount) * pxPerVh * 100) / 100}px`);
          style.setProperty(name, pinned, style.getPropertyPriority(name));
        }
      }
      const nested = /** @type {CSSGroupingRule} */ (rule).cssRules;
      if (nested) visit(nested);
    }
  };
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      visit(sheet.cssRules);
    } catch {
      // A sheet from another origin cannot be read; it keeps its units.
    }
  }
}
