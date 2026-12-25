import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { city, minimumZoom, trainCenter } from "../src/camera.ts";
import { origin, points } from "../src/diagram.ts";

void test("pan limits match the complete local street map", () => {
  const tiles = JSON.parse(
    gunzipSync(readFileSync(new URL("../src/assets/lisboa.bin", import.meta.url))),
  );
  const found = new Set(tiles.map(([x, y]) => x + "," + y));
  for (let x = city.west; x < city.east; x++) {
    for (let y = city.north; y < city.south; y++) assert.ok(found.delete(x + "," + y));
  }
  assert.equal(found.size, 0);
});

void test("minimum zoom fills portrait and landscape screens up to the map edges", () => {
  for (const [w, h] of [
    [320, 667],
    [390, 844],
    [844, 390],
    [1440, 930],
    [3440, 1440],
  ]) {
    const tile = 256 * 2 ** (minimumZoom(w, h) - 12);
    const dx = tile * (city.east - city.west) - w,
      dy = tile * (city.south - city.north) - h;
    assert.ok(Math.abs(Math.min(dx, dy)) < 0.001);
  }
});

void test("a tracked train is centered between the search bar and the sheet", () => {
  const [x, y] = points.AM;
  for (const zoom of [14.35, 16]) {
    const tile = 256 * 2 ** (zoom - 12);
    const [cx, cy] = trainCenter(x, y, zoom, { left: 0, top: 56, bottom: 844 - 320 });
    assert.ok(Math.abs((origin[0] + x / 1000) * tile - cx) < 0.001);
    assert.ok(Math.abs((origin[1] + y / 1000) * tile - cy + 844 / 2 - 188) < 0.001);
  }
});

void test("desktop tracking centers the train in the space beside the panel", () => {
  const [x, y] = points.AM;
  for (const [width, left, zoom] of [
    [800, 360, 14.35],
    [1440, 452, 16],
  ]) {
    const tile = 256 * 2 ** (zoom - 12);
    const [cx, cy] = trainCenter(x, y, zoom, { left, top: 0, bottom: 0 });
    const screenX = (origin[0] + x / 1000) * tile - cx + width / 2;
    assert.ok(Math.abs(screenX - (left + width) / 2) < 0.001);
    assert.ok(Math.abs((origin[1] + y / 1000) * tile - cy) < 0.001);
  }
});
