import test from "node:test";
import assert from "node:assert/strict";
import {
  MEMORY_BOOK_V3_VERSION,
  planIntelligentMemoryBook,
  getMemoryBookV3Theme,
  getMemoryBookV3Fonts
} from "./layout-engine.js";

const samplePhotos = Array.from({ length: 15 }, (_, index) => ({
  id: "memory-" + (index + 1),
  width: index % 3 === 0 ? 1600 : 1200,
  height: index % 3 === 0 ? 900 : 1600,
  caption: index % 2 === 0 ? "A family moment worth remembering " + (index + 1) : "",
  order: index
}));

test("V3 composes all 15 photos exactly once with real page geometry", () => {
  const result = planIntelligentMemoryBook(samplePhotos);
  assert.equal(result.version, MEMORY_BOOK_V3_VERSION);
  assert.equal(result.photoCount, 15);
  assert.deepEqual(result.pages.flatMap(page => page.photoIds), samplePhotos.map(photo => photo.id));
  assert.ok(result.pages.length < 15, "photos should be intelligently grouped into pages");
  for (const page of result.pages) {
    assert.ok(page.placements.length >= 1 && page.placements.length <= 4);
    for (const placement of page.placements) {
      assert.ok(placement.box.x >= 0);
      assert.ok(placement.box.y >= 0);
      assert.ok(placement.box.x + placement.box.width <= 432);
      assert.ok(placement.box.y + placement.box.height <= 576);
    }
  }
});

test("V3 produces a deterministic plan for the same album", () => {
  const first = planIntelligentMemoryBook(samplePhotos);
  const second = planIntelligentMemoryBook(samplePhotos);
  assert.deepEqual(first.pages.map(page => page.layout), second.pages.map(page => page.layout));
  assert.deepEqual(first.pages.map(page => page.photoIds), second.pages.map(page => page.photoIds));
});

test("V3 handles a single photo and an empty album", () => {
  const one = planIntelligentMemoryBook([samplePhotos[0]]);
  assert.equal(one.pages.length, 1);
  assert.equal(one.pages[0].photoIds[0], "memory-1");
  const empty = planIntelligentMemoryBook([]);
  assert.equal(empty.photoCount, 0);
  assert.deepEqual(empty.pages, []);
});

test("V3 rejects duplicate photo IDs and invalid page sizes", () => {
  assert.throws(() => planIntelligentMemoryBook([
    { id: "same", width: 100, height: 100 },
    { id: "same", width: 100, height: 100 }
  ]), /unique/);
  assert.throws(() => planIntelligentMemoryBook(samplePhotos, { pageSize: { width: 100, height: 576 } }), /between 200 and 1200/);
});

test("V3 exposes Myanmar and English font choices and built-in paper themes", () => {
  assert.ok(getMemoryBookV3Fonts("my").some(font => font.id === "masterpiece-round"));
  assert.ok(getMemoryBookV3Fonts("en").some(font => font.id === "dm-serif"));
  assert.equal(getMemoryBookV3Theme("botanical").texture, "botanical");
  assert.equal(getMemoryBookV3Theme("unknown").texture, "linen");
});
