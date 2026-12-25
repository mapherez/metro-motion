import { test } from "node:test";
import assert from "node:assert/strict";
import { sheetSnap } from "../src/useSheet.ts";

void test("short or cancelled drags preserve the current panel position", () => {
  for (const distance of [-14, 0, 15]) {
    assert.equal(sheetSnap(false, distance, 0, 375), "compact");
    assert.equal(sheetSnap(true, distance, 0, 375), "expanded");
  }
});

void test("swiping the compact panel opens or dismisses it, including short flicks", () => {
  assert.equal(sheetSnap(false, -105, 0, 375), "expanded");
  assert.equal(sheetSnap(false, 105, 0, 375), "closed");
  assert.equal(sheetSnap(false, -20, -0.5, 375), "expanded");
  assert.equal(sheetSnap(false, 20, 0.5, 375), "closed");
});

void test("expanded panel can be collapsed or pulled past the compact position to close", () => {
  assert.equal(sheetSnap(true, 90, 5, 375), "compact");
  assert.equal(sheetSnap(true, 470, 0, 375), "closed");
  assert.equal(sheetSnap(true, 230, 0, 140), "closed");
  assert.equal(sheetSnap(true, -200, -2, 140), "expanded");
});
