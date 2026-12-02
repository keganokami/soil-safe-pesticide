import { test } from "node:test";
import assert from "node:assert/strict";
import { KEYWORDS_MAX, keywordsOf, stripParens } from "../../src/domain/keywords";
import { isIndexEntry, toIndexEntry } from "../../src/domain/published";
import { loadFixture } from "../helpers";

test("stripParens: 括弧書きを落とす（全角・半角・入れ子）", () => {
  assert.equal(stripParens("花き類・観葉植物(バラ、ラン類を除く)"), "花き類・観葉植物");
  assert.equal(stripParens("野菜類（きゅうり（露地）を除く）"), "野菜類");
  assert.equal(stripParens("トマト"), "トマト");
});

test("keywordsOf: 有効成分・用途・病害虫・作物が入り、重複せず、40語以内", () => {
  const f = loadFixture("22506");
  const kw = keywordsOf(f.detail, f.verdict);
  for (const w of ["クロチアニジン", "殺虫殺菌剤", "うどんこ病", "アブラムシ類", "トマト"]) assert.ok(kw.includes(w), w);
  assert.equal(new Set(kw).size, kw.length);
  assert.ok(kw.length <= KEYWORDS_MAX);
  assert.ok(kw.every((w) => !/[（(]/.test(w) && w.length <= 24));
});

test("keywordsOf: 農薬以外の資材は成分と資材の種類", () => {
  const f = loadFixture("q-0000000107");
  const kw = keywordsOf(f.detail, f.verdict);
  assert.ok(kw.includes("有機肥料") && kw.includes("油かす"));
});

test("toIndexEntry: keywords と purposes が付き、isIndexEntry を通る。古い項目（無し）も通る", () => {
  const f = loadFixture("22506");
  const e = toIndexEntry(f.id, f, f.verdict);
  assert.deepEqual(e.purposes, ["insect", "disease"]);
  assert.ok(e.keywords && e.keywords.includes("トマト"));
  assert.ok(isIndexEntry(e));
  const { keywords, purposes, ...old } = e;
  void keywords;
  void purposes;
  assert.ok(isIndexEntry(old));
  assert.equal(isIndexEntry({ ...e, purposes: ["なにか"] }), false);
  assert.equal(isIndexEntry({ ...e, keywords: [1] }), false);
});

test("toIndexEntry: 防除をうたう未登録品はその他、農薬以外の資材は肥料・土づくり", () => {
  const a = loadFixture("q-0000000104");
  assert.deepEqual(toIndexEntry(a.id, a, a.verdict).purposes, ["other"]);
  const b = loadFixture("q-0000000102");
  assert.deepEqual(toIndexEntry(b.id, b, b.verdict).purposes, ["soil"]);
});
