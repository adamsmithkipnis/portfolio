import assert from "node:assert/strict";
import test from "node:test";
import { getPdfLinkTarget } from "../lib/pdf-links";

test("opens web links from a PDF in a new tab", () => {
  assert.deepEqual(getPdfLinkTarget("http://example.com/"), {
    href: "http://example.com/",
    label: "example.com",
    newTab: true,
  });
  assert.equal(getPdfLinkTarget("https://example.com/in/someone")?.label, "example.com/in/someone");
});

test("hands mail and phone links off without opening a tab", () => {
  assert.deepEqual(getPdfLinkTarget("mailto:someone@example.com"), {
    href: "mailto:someone@example.com",
    label: "Email someone@example.com",
    newTab: false,
  });
  assert.equal(getPdfLinkTarget("tel:+15550100")?.newTab, false);
});

test("ignores PDF links it should not open", () => {
  assert.equal(getPdfLinkTarget("javascript:alert(1)"), null);
  assert.equal(getPdfLinkTarget("file:///etc/hosts"), null);
  assert.equal(getPdfLinkTarget("not a url"), null);
  assert.equal(getPdfLinkTarget(undefined), null);
});
