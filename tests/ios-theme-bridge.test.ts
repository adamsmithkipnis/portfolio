import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/**
 * Inside the iOS shell the site's theme variables are given iOS values
 * (THEME_BRIDGE in design-tokens/build-tokens.mjs), so apps not yet converted
 * for iOS take the iOS palette. A variable the bridge leaves out would keep
 * the desktop's colour inside the simulated phone.
 */
const globals = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const ios = readFileSync(new URL("../design-tokens/tokens.ios.css", import.meta.url), "utf8");

/** The colour variables of a rule: name → "H S% L%". */
function themeVariables(css: string, selector: string): Map<string, string> {
  const variables = new Map<string, string>();
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const block of css.matchAll(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, "g"))) {
    for (const [, name, value] of block[1].matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
      if (/^[\d.]+ [\d.]+% [\d.]+%$/.test(value.trim())) variables.set(name, value.trim());
    }
  }
  return variables;
}

const siteColours = [...themeVariables(globals, ":root").keys()].filter((name) => !name.startsWith("chart-"));

test("the site theme has colour variables to bridge", () => {
  assert.ok(siteColours.includes("background") && siteColours.includes("muted-foreground"));
});

test("every site theme colour has an iOS value in light and dark", () => {
  const light = themeVariables(ios, '[data-shell="ios"]');
  const dark = themeVariables(ios, '.dark [data-shell="ios"]');
  for (const name of siteColours) {
    assert.ok(light.has(name), `light is missing --${name}`);
    assert.ok(dark.has(name), `dark is missing --${name}`);
  }
});

test("the bridged values are iOS's: white and black backgrounds, the system blue tint", () => {
  const light = themeVariables(ios, '[data-shell="ios"]');
  const dark = themeVariables(ios, '.dark [data-shell="ios"]');
  assert.equal(light.get("background"), "0 0% 100%");
  assert.equal(dark.get("background"), "0 0% 0%");
  assert.match(light.get("primary") ?? "", /^20\d(\.\d)? 100% 50%$/);
});

test("a sheet in dark mode gets the lighter, elevated background", () => {
  const elevated = themeVariables(ios, '.dark [data-shell="ios"] [data-ios-level="elevated"]');
  const dark = themeVariables(ios, '.dark [data-shell="ios"]');
  assert.ok(elevated.has("background"));
  assert.notEqual(elevated.get("background"), dark.get("background"));
});
