import assert from "node:assert/strict";
import test from "node:test";
import { initialConversations } from "../data/messages/initial-conversations";
import { applySeedRenames } from "../lib/messages/renamed-seeds";

const seed = initialConversations.find((c) => c.id === "82d337cc-36a6-4a62-bd34-dd4b35c37141")!;

test("a saved copy with the old name picks up the seed's current name", () => {
  assert.equal(applySeedRenames({ ...seed, name: "The Demo" }).name, seed.name);
});

test("a name the visitor chose is kept", () => {
  assert.equal(applySeedRenames({ ...seed, name: "My group" }).name, "My group");
});

test("another conversation called The Demo is not touched", () => {
  assert.equal(applySeedRenames({ ...seed, id: "user-thread", name: "The Demo" }).name, "The Demo");
});
