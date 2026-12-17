# Tahoe Design Tokens

Extracts macOS Tahoe's design language directly from the running OS via AppKit,
rather than approximating it from screenshots or third-party Figma libraries.

Generated against **macOS 26.5.2 (Build 25F84)**.

## Why

Screenshot-sampling gives you *composited* values and loses structure. The OS
reports `labelColor` as black at **0.85 alpha**; a screenshot gives you the
flat result of that alpha over whatever was behind it. Extraction preserves the
semantics.

It also catches version drift. Tahoe's `systemRed` is `#FF383C` — most published
references still list the older `#FF3B30`.

## Usage

```bash
# 1. Extract from the OS  (requires macOS + Command Line Tools)
swift extract-tokens.swift > tokens.json

# 2. Generate CSS + Tailwind  (requires Node 20+)
node build-tokens.mjs
```

Outputs:

| File | Contents |
|---|---|
| `tokens.json` | Raw extraction — the source of truth |
| `tokens.css` | CSS custom properties, light + dark + `data-theme` overrides |
| `tailwind.tokens.js` | Tailwind theme extension |

Wire the Tailwind config up once:

```ts
// tailwind.config.ts
import tahoe from "./design-tokens/tailwind.tokens.js";
export default { theme: { extend: tahoe } };
```

Re-run both steps after any macOS update to pick up changes.

## What is and isn't extracted

**Exact** — queried from AppKit:

- 43 semantic colors × light/dark (backgrounds, labels, controls, separators,
  full system palette), with alpha preserved
- Type ramp: 11 styles with size, resolved weight, line height, ascender/descender
- Control metrics: push button and text field heights across all four
  `NSControl.ControlSize` values
- Material **tint layers** × light/dark

**Not extracted** — must be calibrated by eye:

- **Blur radius.** `NSVisualEffectView`'s backdrop blur is composited by the
  window server, not drawn by the view, so offscreen capture returns only the
  tint layer. The radii in `build-tokens.mjs` (`BLUR_SEED`) are hand-seeded
  starting points, not measurements.
- **Corner radii.** Not exposed by any public API.

## Calibrating blur

The goal is to make this a *measured* comparison rather than eyeballing.

1. Open a real Tahoe window with the material you're matching — Finder's
   sidebar, a menu, a popover — over a **known, high-contrast background**
   (a solid color desktop image works; a gradient is better for judging falloff).
2. Screenshot it: `⌘⇧4`, then space, then click the window.
3. Recreate the same background in your Storybook story, apply
   `.tahoe-glass` with the material's extracted tint, and put the two side by
   side at 100% zoom.
4. Adjust `--glass-blur` until the falloff matches. Update `BLUR_SEED` in
   `build-tokens.mjs` and regenerate.

Matching against a captured target beats adjusting against memory. The tint is
already correct from extraction, so blur is the only free variable.

## iOS

The iOS shell (`docs/ios-shell.md`) gets its values the same way, from UIKit.
UIKit only exists on iOS, so the extractor is built for the simulator and run
inside a booted one. This needs the full Xcode app with an iOS 27 simulator
installed; Apple's Command Line Tools alone have no simulator (`xcrun simctl`
will say it cannot be found):

```bash
bash design-tokens/extract-ios.sh    # from the repo root: does all of the below, then commits and pushes
```

**The iOS shell's tokens come from iOS 27; the desktop's come from macOS 26
(Tahoe).** The phone is a generation ahead of the desktop on purpose: iOS 27 is
what the Mac that runs the extraction has, and the Tahoe tokens were kept as
they are. The script reads from iOS 27 and stops if that simulator is missing;
it never falls back to another version. To extract from a different one, name
it: `IOS_VERSION=26 bash design-tokens/extract-ios.sh`.

By hand:

```bash
# 1. Extract from the simulator
xcrun simctl boot "iPhone 17"        # any booted iPhone simulator will do
xcrun -sdk iphonesimulator swiftc -target arm64-apple-ios17.0-simulator \
  extract-tokens-ios.swift -o /tmp/extract-tokens-ios
xcrun simctl spawn booted /tmp/extract-tokens-ios > tokens.ios.json

# 2. Generate CSS + Tailwind
node build-tokens.mjs ios
```

The values come from whichever simulator is booted, so boot an iOS 27 one; the
`ios17.0` in the build target is only the oldest system the binary will run on.
On an Intel Mac use `x86_64` in place of `arm64`.

| File | Contents |
|---|---|
| `tokens.ios.json` | Raw extraction: semantic colors at light/dark and base/elevated, the Dynamic Type ramp at the default size, control and bar heights |
| `tokens.ios.css` | The same `--color-*` / `--text-*` grammar as macOS, scoped to `[data-shell="ios"]` and keyed to the app's `.dark` class |
| `tailwind.tokens.ios.js` | Tailwind theme extension |

Both platforms share variable names on purpose: a component reads
`var(--color-label)` and gets the value of the shell it is rendered in.

**Not extractable on iOS**: Liquid Glass and blur, corner radii, layout sizes,
animation curves. They are `--ios-*` variables from `build-tokens.mjs`, in two
groups that must not be confused:

- `IOS_SEED` — hand-seeded: glass tint and blur, corner radii. Tune by eye;
  never present them as measured.
- `IOS_MEASURED` — sizes read in points off screenshots of the iOS 27.2
  simulator (icon size, Home Screen row pitch, list row height, separator
  inset, search field height), to within a point or so. Measured from
  pictures, not reported by an API.

Generated against **iOS 27.2** (iPhone 18 Pro simulator). Two things to know
when reading the values:

- the tab bar's height (83pt) includes the home-indicator inset (34pt); the
  navigation bar's and toolbar's do not include theirs
- there are no material tints, unlike macOS. UIKit has no equivalent of
  capturing an `NSVisualEffectView`, so iOS glass is entirely hand-seeded

**How they are used.** `app/globals.css` imports `tokens.ios.css`, and
`tailwind.config.ts` exposes the tokens under an `ios` name so they cannot
collide with the site's own theme: `bg-ios-system-background`,
`text-ios-label`, `text-ios-body`, `h-ios-navigation-bar-regular`, `font-ios`.
The values only exist inside `[data-shell="ios"]`. `lib/utils.ts` tells the
class merger that `text-ios-<style>` is a type size, not a colour.

The shell's own chrome, the `system/ios` primitives and Safari use them
directly. Files, Messages, Notes and Settings use them for their iOS layout
through the `ios:` variant.

**The theme bridge.** `tokens.ios.css` also gives the site's own theme
variables (`--background`, `--muted`, `--primary`, … from `app/globals.css`)
iOS values inside the shell, so anything still drawn with `bg-background` or
`text-muted-foreground` takes the iOS palette too. This part is *derived*, not
extracted: which iOS colour stands in for which theme variable is a choice
made in `THEME_BRIDGE` in `build-tokens.mjs`, and a translucent iOS colour is
flattened over the system background, because the theme stores opaque
triplets. `tests/ios-theme-bridge.test.ts` checks every theme colour is
covered.

## Font licensing — important

**Do not embed the SF font files.** Apple's license covers system font use in
apps and mockups but **not** web font embedding.

The generated `--font-sans` uses `-apple-system`, which resolves to the local
system font on Apple devices — perfect fidelity, zero bytes downloaded, no
licensing exposure. Non-Apple visitors fall back to Inter.

## Files

```
extract-tokens.swift       Queries AppKit, emits JSON
extract-tokens-ios.swift   Queries UIKit in the simulator, emits JSON
build-tokens.mjs           JSON -> CSS + Tailwind, per platform
tokens.json            Generated (commit it — it's the reference)
tokens.css             Generated
tailwind.tokens.js     Generated
```
