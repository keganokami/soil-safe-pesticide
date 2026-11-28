import { test } from "node:test";
import assert from "node:assert/strict";
import { filterEntries, findExactEntry, normForSearch } from "../../src/presentation/search";
import type { IndexEntry } from "../../src/domain/published";

const entry = (id: string, name: string): IndexEntry => ({
  id, query: name, name, registrationNumber: id, pesticideType: "殺虫剤", verdict: "条件付き許可", generatedAt: "2026-01-01T00:00:00.000Z",
});
const index = [entry("24181", "ロハピ"), entry("22506", "ベニカXファインスプレー")];

test("findExactEntry matches hiragana and width variants exactly", () => {
  assert.equal(findExactEntry(index, "ろはぴ")?.id, "24181");
  assert.equal(findExactEntry(index, " ロハピ ")?.id, "24181");
  assert.equal(findExactEntry(index, "ベニカＸファインスプレー")?.id, "22506");
});

test("findExactEntry does not match partial or empty queries", () => {
  assert.equal(findExactEntry(index, "ロハ"), null);
  assert.equal(findExactEntry(index, ""), null);
});

test("filterEntries and normForSearch", () => {
  assert.equal(normForSearch("ろ はぴ"), "ロハピ");
  assert.deepEqual(filterEntries(index, "ロハ").map((e) => e.id), ["24181"]);
  assert.equal(filterEntries(index, "").length, 2);
});
