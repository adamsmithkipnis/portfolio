#!/usr/bin/env node
/**
 * build-tokens.mjs
 *
 * Turns an extracted token file into CSS custom properties and a Tailwind
 * theme extension, one platform at a time:
 *
 *   node build-tokens.mjs          macOS: tokens.json (extract-tokens.swift)
 *                                  -> tokens.css + tailwind.tokens.js
 *   node build-tokens.mjs ios      iOS: tokens.ios.json (extract-tokens-ios.swift)
 *                                  -> tokens.ios.css + tailwind.tokens.ios.js
 *
 * Both platforms use the same variable grammar (--color-*, --text-*-size, ...),
 * so a component reads `var(--color-label)` and gets the value of whichever
 * shell it is rendered in. macOS values sit on :root; iOS values are scoped to
 * [data-shell="ios"], which the iOS shell sets on its root element.
 *
 * Options (for testing):  --in <tokens file>   --out <directory>
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const platform = args[0] && !args[0].startsWith("--") ? args[0] : "macos";
if (platform !== "macos" && platform !== "ios") {
  console.error(`unknown platform "${platform}" — expected "macos" or "ios"`);
  process.exit(1);
}

const defaultInput = platform === "ios" ? "tokens.ios.json" : "tokens.json";
const inputPath = option("--in") ?? join(here, defaultInput);
const outDir = option("--out") ?? here;

let tokens;
try {
  tokens = JSON.parse(readFileSync(inputPath, "utf8"));
} catch (error) {
  console.error(`could not read ${inputPath}: ${error.message}`);
  if (platform === "ios") {
    console.error(
      "tokens.ios.json comes from extract-tokens-ios.swift, run in the iOS Simulator. See README.md."
    );
  }
  process.exit(1);
}

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/**
 * Starting-point blur radii, in px, keyed by macOS material.
 *
 * These are NOT extracted — NSVisualEffectView's backdrop blur is composited
 * by the window server and cannot be read programmatically. They are
 * hand-seeded approximations meant to be tuned visually against a real Tahoe
 * window. See README.md for the calibration procedure.
 */
const BLUR_SEED = {
  titlebar: 30, selection: 20, menu: 50, popover: 50, sidebar: 50,
  headerView: 30, sheet: 50, windowBackground: 30, hudWindow: 50,
  fullScreenUI: 30, toolTip: 50, contentBackground: 30,
  underWindowBackground: 50, underPageBackground: 30,
};

/**
 * iOS values no public API exposes. NOT extracted: hand-seeded starting points
 * to be tuned by eye against a real iPhone, and never to be quoted as measured.
 * Liquid Glass in particular is composited by the render server.
 */
const IOS_SEED = {
  "--ios-glass-blur": "20px",
  "--ios-glass-tint": "82%",
  "--ios-glass-saturate": "180%",
  // Clear glass, for surfaces straight over the wallpaper or a dimmed screen
  // (the dock, Control Center's modules): a faint white fill, and the light
  // the rim catches, brighter along the top edge than around the rest.
  "--ios-glass-clear-fill": "rgb(255 255 255 / 0.16)",
  "--ios-glass-rim": "rgb(255 255 255 / 0.42)",
  "--ios-glass-rim-soft": "rgb(255 255 255 / 0.14)",
  // Control Center: one module's side, the gap between modules, and the
  // corner of a module two units square. Ratios read off iPadOS 27.3
  // screenshots (115 : 18 : 52), scaled to the phone frame.
  "--ios-cc-unit": "72px",
  "--ios-cc-gap": "12px",
  "--ios-cc-radius": "33px",
  "--ios-icon-radius": "23.5%",
  "--ios-list-radius": "26px",
  "--ios-dock-radius": "38px",
};

/**
 * Layout sizes UIKit does not report, measured in points from screenshots of
 * the iOS 27.2 simulator (iPhone 18 Pro, 402pt wide) to within a point or so:
 * the Home Screen, Settings, Files and Messages. Measured from pictures, not
 * read from an API; radii are harder to judge that way and stay in IOS_SEED.
 */
const IOS_MEASURED = {
  "--ios-icon-size": "64px",
  "--ios-home-row-pitch": "100px",
  "--ios-dock-inset": "18px",
  "--ios-screen-inset": "16px",
  "--ios-list-row-height": "52px",
  "--ios-list-icon-size": "30px",
  "--ios-list-separator-inset": "60px",
  "--ios-search-field-height": "44px",
  "--ios-glass-button-size": "44px",
};

/** Controls whose width is fixed by the system rather than by their content. */
const FIXED_WIDTH_CONTROLS = new Set(["switch"]);

/* ------------------------------------------------------------------ CSS -- */

function colorVars(scheme, indent = "  ") {
  const lines = [];
  for (const [name, v] of Object.entries(tokens.colors[scheme] ?? {})) {
    if (Array.isArray(v)) {
      v.forEach((c, i) => lines.push(`${indent}--color-${kebab(name)}-${i}: ${c.css};`));
    } else if (v.css) {
      lines.push(`${indent}--color-${kebab(name)}: ${v.css};`);
    }
  }
  return lines.join("\n");
}

/** Only the colors that differ from `base`, so an elevated scope stays small. */
function colorOverrides(scheme, base, indent = "  ") {
  const lines = [];
  for (const [name, v] of Object.entries(tokens.colors[scheme] ?? {})) {
    if (v.css && v.css !== tokens.colors[base]?.[name]?.css) {
      lines.push(`${indent}--color-${kebab(name)}: ${v.css};`);
    }
  }
  return lines.join("\n");
}

function materialVars(scheme) {
  const lines = [];
  for (const [name, m] of Object.entries(tokens.materials?.[scheme] ?? {})) {
    if (!m?.tint) continue;
    lines.push(`  --material-${kebab(name)}-tint: ${m.tint.css};`);
    lines.push(`  --material-${kebab(name)}-blur: ${BLUR_SEED[name] ?? 30}px;`);
  }
  return lines.join("\n");
}

function typeVars() {
  const lines = [];
  for (const [name, t] of Object.entries(tokens.typography.ramp)) {
    const k = kebab(name);
    lines.push(`  --text-${k}-size: ${t.sizePt}px;`);
    lines.push(`  --text-${k}-line: ${t.lineHeightPt}px;`);
    lines.push(`  --text-${k}-weight: ${t.cssWeight};`);
  }
  lines.push(`  --font-sans: ${tokens.typography.recommendedCSSStack};`);
  lines.push(`  --font-mono: ${tokens.typography.recommendedMonoCSSStack};`);
  return lines.join("\n");
}

function metricVars() {
  const lines = [];
  for (const [control, sizes] of Object.entries(tokens.controlMetrics)) {
    for (const [size, m] of Object.entries(sizes)) {
      lines.push(`  --${kebab(control)}-${size}-height: ${m.heightPt}px;`);
      if (FIXED_WIDTH_CONTROLS.has(control) && m.widthPt) {
        lines.push(`  --${kebab(control)}-${size}-width: ${m.widthPt}px;`);
      }
    }
  }
  return lines.join("\n");
}

function macosCss() {
  return `/* AUTO-GENERATED by build-tokens.mjs — do not edit by hand.
 * Source: ${tokens._meta.osVersion} via extract-tokens.swift
 * Generated: ${tokens._meta.generatedAt}
 *
 * Blur radii are hand-seeded approximations, not extracted values.
 * Calibrate them visually — see README.md.
 */

:root {
${typeVars()}

${metricVars()}

  /* light (default) */
${colorVars("light")}

${materialVars("light")}
}

@media (prefers-color-scheme: dark) {
  :root {
${colorVars("dark")}

${materialVars("dark")}
  }
}

/* Explicit overrides win over the media query in both directions. */
:root[data-theme="dark"] {
${colorVars("dark")}

${materialVars("dark")}
}

:root[data-theme="light"] {
${colorVars("light")}

${materialVars("light")}
}

/* Glass surface helper. Pair a material tint with its blur.
 * Usage: <div class="tahoe-glass" style="--m: sidebar"> ... */
.tahoe-glass {
  backdrop-filter: blur(var(--glass-blur, 30px)) saturate(180%);
  -webkit-backdrop-filter: blur(var(--glass-blur, 30px)) saturate(180%);
  background-color: var(--glass-tint, var(--color-window-background));
}
`;
}

/**
 * iOS follows the app's theme class (next-themes sets `.dark` on <html>), not
 * a media query, so the simulated phone and the rest of the site agree.
 * `data-ios-level="elevated"` marks content presented above the base level
 * (sheets, popovers), which iOS gives lighter backgrounds in dark mode.
 */
/** A CSS rule, or nothing when it would be empty (light mode has no elevated colors). */
function rule(selector, declarations) {
  return declarations ? `${selector} {\n${declarations}\n}\n\n` : "";
}

/* ------------------------------------------ iOS -> site theme bridge -- */

/**
 * The site's own theme variables (app/globals.css: --background, --muted, …),
 * given iOS values inside the iOS shell. Apps not yet converted for iOS draw
 * with those variables, so this hands them the iOS palette in one place.
 *
 * Derived, not extracted: which iOS colour stands in for which theme variable
 * is a choice made here. The theme stores colours as opaque "H S% L%" triplets
 * (Tailwind adds the alpha), so an iOS colour that is translucent is flattened
 * over the system background first.
 */
const THEME_BRIDGE = {
  background: "systemBackground",
  foreground: "label",
  card: "secondarySystemGroupedBackground",
  "card-foreground": "label",
  popover: "secondarySystemBackground",
  "popover-foreground": "label",
  primary: "systemBlue",
  secondary: "secondarySystemBackground",
  "secondary-foreground": "label",
  muted: "secondarySystemBackground",
  "muted-foreground": "secondaryLabel",
  accent: "systemGray5",
  "accent-foreground": "label",
  destructive: "systemRed",
  border: "opaqueSeparator",
  input: "opaqueSeparator",
  ring: "systemBlue",
};
/** Text on the tint and on red is white in both schemes. */
const THEME_BRIDGE_FIXED = { "primary-foreground": "0 0% 100%", "destructive-foreground": "0 0% 100%" };

function flatten(color, over) {
  const a = color.a ?? 1;
  const mix = (c, o) => Math.round(c * a + o * (1 - a));
  return { r: mix(color.r, over.r), g: mix(color.g, over.g), b: mix(color.b, over.b) };
}

function hslTriplet({ r, g, b }) {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let sat = 0;
  if (d !== 0) {
    sat = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  const round = (n) => Math.round(n * 10) / 10;
  return `${round(h)} ${round(sat * 100)}% ${round(l * 100)}%`;
}

/** Theme variables for a scheme; with `base`, only those that differ from it. */
function themeBridgeVars(scheme, base) {
  const colors = tokens.colors[scheme];
  const triplet = (from, name) => hslTriplet(flatten(from[name], from.systemBackground));
  const lines = [];
  for (const [variable, name] of Object.entries(THEME_BRIDGE)) {
    const value = triplet(colors, name);
    if (base && value === triplet(tokens.colors[base], name)) continue;
    lines.push(`  --${variable}: ${value};`);
  }
  if (!base) {
    for (const [variable, value] of Object.entries(THEME_BRIDGE_FIXED)) lines.push(`  --${variable}: ${value};`);
  }
  return lines.join("\n");
}

function iosCss() {
  const seed = Object.entries(IOS_SEED)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n");
  const measured = Object.entries(IOS_MEASURED)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n");
  const scope = '[data-shell="ios"]';
  const elevated = '[data-ios-level="elevated"]';

  return `/* AUTO-GENERATED by build-tokens.mjs — do not edit by hand.
 * Source: ${tokens._meta.osVersion} (${tokens._meta.device ?? "unknown device"}) via extract-tokens-ios.swift
 * Generated: ${tokens._meta.generatedAt}
 *
 * The --ios-* values are not extracted. Some are hand-seeded approximations to
 * tune by eye; some are measured from simulator screenshots — see README.md.
 */

${scope} {
${typeVars()}

${metricVars()}

  /* hand-seeded, not extracted */
${seed}

  /* measured from iOS simulator screenshots, not extracted */
${measured}

  /* light (default) */
${colorVars("light")}
}

.dark ${scope} {
${colorVars("dark")}
}

${rule(`${scope} ${elevated}`, colorOverrides("lightElevated", "light"))}${rule(
    `.dark ${scope} ${elevated}`,
    colorOverrides("darkElevated", "dark")
  )}/* The site theme's variables, mapped onto the colours above for apps that
 * still draw with them. Derived in build-tokens.mjs (THEME_BRIDGE). */

${scope} {
${themeBridgeVars("light")}
}

.dark ${scope} {
${themeBridgeVars("dark")}
}

${rule(`${scope} ${elevated}`, themeBridgeVars("lightElevated", "light"))}${rule(
    `.dark ${scope} ${elevated}`,
    themeBridgeVars("darkElevated", "dark")
  )}`;
}

/* ------------------------------------------------------------- Tailwind -- */

const twColors = {};
for (const name of Object.keys(tokens.colors.light)) {
  if (Array.isArray(tokens.colors.light[name])) continue;
  twColors[kebab(name)] = `var(--color-${kebab(name)})`;
}

const twFontSize = {};
for (const [name, t] of Object.entries(tokens.typography.ramp)) {
  twFontSize[kebab(name)] = [
    `var(--text-${kebab(name)}-size)`,
    {
      lineHeight: `var(--text-${kebab(name)}-line)`,
      fontWeight: `var(--text-${kebab(name)}-weight)`,
    },
  ];
}

const twHeight = {};
for (const [control, sizes] of Object.entries(tokens.controlMetrics)) {
  for (const size of Object.keys(sizes)) {
    twHeight[`${kebab(control)}-${size}`] =
      `var(--${kebab(control)}-${size}-height)`;
  }
}

const cssFile = platform === "ios" ? "tokens.ios.css" : "tokens.css";
const twFile = platform === "ios" ? "tailwind.tokens.ios.js" : "tailwind.tokens.js";
const importName = platform === "ios" ? "ios" : "tahoe";

const tw = `// AUTO-GENERATED by build-tokens.mjs — do not edit by hand.
// Source: ${tokens._meta.osVersion}
//
// Usage in tailwind.config.ts:
//   import ${importName} from "./design-tokens/${twFile}";
//   export default { theme: { extend: ${importName} } };

export default ${JSON.stringify(
  {
    colors: twColors,
    fontSize: twFontSize,
    height: twHeight,
    fontFamily: {
      sans: ["var(--font-sans)"],
      mono: ["var(--font-mono)"],
    },
  },
  null,
  2
)};
`;

writeFileSync(join(outDir, cssFile), platform === "ios" ? `${iosCss().trimEnd()}\n` : macosCss());
writeFileSync(join(outDir, twFile), tw);

const nColors = Object.keys(twColors).length;
const nMaterials = Object.keys(tokens.materials?.light ?? {}).length;
console.log(
  `✓ ${cssFile} + ${twFile}\n` +
    `  ${nColors} colors × ${Object.keys(tokens.colors).length} schemes · ${nMaterials} materials · ` +
    `${Object.keys(tokens.typography.ramp).length} type styles`
);
