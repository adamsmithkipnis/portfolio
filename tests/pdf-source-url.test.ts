import assert from "node:assert/strict";
import test from "node:test";
import { getPdfSourceUrl } from "../lib/preview-utils";

test("PDFs on this site load from their own URL", () => {
  assert.equal(getPdfSourceUrl("/documents/Resume.pdf"), "/documents/Resume.pdf");
});

test("PDFs on another host go through the proxy", () => {
  assert.equal(
    getPdfSourceUrl("https://raw.githubusercontent.com/a/b/main/c.pdf"),
    "/api/preview/pdf?url=https%3A%2F%2Fraw.githubusercontent.com%2Fa%2Fb%2Fmain%2Fc.pdf"
  );
});

test("a protocol-relative URL is treated as another host", () => {
  assert.equal(getPdfSourceUrl("//example.com/c.pdf"), "/api/preview/pdf?url=%2F%2Fexample.com%2Fc.pdf");
});
