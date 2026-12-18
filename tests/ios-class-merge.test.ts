import assert from "node:assert/strict";
import test from "node:test";

import iosTokens from "../design-tokens/tailwind.tokens.ios.js";
import { cn } from "../lib/utils";

test("an iOS type style survives beside a text colour", () => {
  assert.equal(cn("text-ios-headline", "text-white"), "text-ios-headline text-white");
  assert.equal(cn("text-ios-body text-ios-label"), "text-ios-body text-ios-label");
});

test("a later iOS type style replaces an earlier one, and a colour a colour", () => {
  assert.equal(cn("text-ios-body", "text-ios-caption1"), "text-ios-caption1");
  assert.equal(cn("text-ios-label", "text-ios-system-blue"), "text-ios-system-blue");
  assert.equal(cn("text-sm", "text-ios-body"), "text-ios-body");
});

test("every extracted type style is known to the class merger", () => {
  for (const style of Object.keys(iosTokens.fontSize)) {
    assert.equal(cn(`text-ios-${style}`, "text-white"), `text-ios-${style} text-white`, style);
  }
});
