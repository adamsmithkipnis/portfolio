import assert from "node:assert/strict";
import test from "node:test";
import { initialContacts } from "../data/messages/initial-contacts";
import { isOwnerSearch } from "../lib/messages/recipient-search";

test("searches for the owner are recognised, typos in the surname included", () => {
  for (const query of ["ada", "Adam", "adam kipl", "Smith-Kipnis", "kipnis"]) {
    assert.equal(isOwnerSearch(query), true, query);
  }
});

test("other searches are not", () => {
  for (const query of ["", "ad", "Jane", "adele", "someone new"]) {
    assert.equal(isOwnerSearch(query), false, query);
  }
});

test("the owner is never a contact an AI can speak as", () => {
  assert.equal(initialContacts.some((contact) => isOwnerSearch(contact.name)), false);
});
