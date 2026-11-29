import assert from "node:assert/strict";
import test from "node:test";
import { registrationSpotsLeft } from "../src/lib/events.ts";

test("positive capacity stops at zero even when an event is already over capacity", () => {
  assert.equal(registrationSpotsLeft({ capacity: 2 }, 1), 1);
  assert.equal(registrationSpotsLeft({ capacity: 2 }, 2), 0);
  assert.equal(registrationSpotsLeft({ capacity: 2 }, 3), 0);
});

test("zero and missing capacities are unlimited", () => {
  assert.equal(registrationSpotsLeft({ capacity: 0 }, 500), undefined);
  assert.equal(registrationSpotsLeft({}, 500), undefined);
});

test("only the signup form actually in use determines whether capacity applies", () => {
  const event = { capacity: 1, googleFormLink: "https://example.com/form" };
  assert.equal(registrationSpotsLeft(event, 1), undefined);
  assert.equal(registrationSpotsLeft({ ...event, useCustomForm: true, forceGoogleForm: true }, 1), undefined);
  assert.equal(registrationSpotsLeft({ ...event, useCustomForm: true }, 1), 0);
});
