import { test } from "node:test";
import assert from "node:assert/strict";
import { filterEntries, findExactEntry, normForSearch, searchEntries, searchTokens } from "../../src/presentation/search";
import type { IndexEntry } from "../../src/domain/published";

const entry = (id: string, name: string, extra: Partial<IndexEntry> = {}): IndexEntry => ({
  id, query: name, name, registrationNumber: id, pesticideType: "殺虫剤", verdict: "条件付き許可", generatedAt: "2026-01-01T00:00:00.000Z", ...extra,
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

test("正規化: ひらがな・カタカナ・全角半角・大文字小文字・記号・長音・ハイフン類を同じに扱う", () => {
  assert.equal(normForSearch("ベニカＸ ファイン"), normForSearch("べにかx　ふぁいん"));
  assert.equal(normForSearch("ロ・ハ・ピ"), "ロハピ");
  assert.equal(normForSearch("ロハピー"), "ロハピ");
  assert.equal(normForSearch("ＡＢＣ-１２３"), "abc123");
  for (const dash of ["-", "－", "‐", "−", "ー"]) assert.equal(normForSearch(`A${dash}B`), "ab", dash);
  assert.equal(normForSearch("花き類（観葉植物）"), "花キ類観葉植物");
  assert.equal(normForSearch("「ロハピ」"), "ロハピ");
  assert.equal(normForSearch("・ー-"), "");
});

test("searchTokens: 空白（全角も）で分け、記号だけの語は捨てる", () => {
  assert.deepEqual(searchTokens("トマト　アブラムシ"), ["トマト", "アブラムシ"]);
  assert.deepEqual(searchTokens("  ろはぴ  ・ "), ["ロハピ"]);
  assert.deepEqual(searchTokens(""), []);
});

const rich = [
  entry("1", "アブラムシ退治スプレー", { keywords: ["アブラムシ類", "きゅうり"] }),
  entry("2", "うどんこ病ストップ", { pesticideType: "殺菌剤", keywords: ["うどんこ病", "トマト", "アブラムシ類"], purposes: ["disease"] }),
  entry("3", "元気アップ液", { pesticideType: "植物活力剤", materialCategory: "農薬以外の資材", materialType: "活力剤", keywords: ["窒素", "活力剤"] }),
  entry("4", "ベニカ", { keywords: ["クロチアニジン", "トマト"] }),
  entry("5", "ベニカスプレー", { keywords: ["ミニトマト"] }),
];
const ids = (q: string) => filterEntries(rich, q).map((e) => e.id);

test("keywords で一致する: 作物・病害虫・成分・資材の種類", () => {
  assert.deepEqual(ids("トマト").sort(), ["2", "4", "5"]);
  assert.deepEqual(ids("アブラムシ").sort(), ["1", "2"]);
  assert.deepEqual(ids("うどんこ"), ["2"]);
  assert.deepEqual(ids("クロチアニジン"), ["4"]);
  assert.deepEqual(ids("かりゅう"), []);
  assert.deepEqual(ids("活力剤").sort(), ["3"]);
});

test("用途の区分名・語でも見つかる（殺虫・殺菌・肥料）。古い項目は表示時に導く", () => {
  assert.deepEqual(ids("殺菌"), ["2"]);
  assert.deepEqual(ids("殺虫").sort(), ["1", "4", "5"]);
  assert.deepEqual(ids("肥料"), ["3"]);
  assert.deepEqual(ids("病気"), ["2"]);
});

test("複数語はすべてに当たるものだけ（AND）", () => {
  assert.deepEqual(ids("トマト アブラムシ"), ["2"]);
  assert.deepEqual(ids("トマト　殺虫").sort(), ["4", "5"]);
  assert.deepEqual(ids("トマト 肥料"), []);
});

test("並び: 名前の完全一致 → 前方一致 → 名前の一部 → その他の一致", () => {
  const list = [
    entry("a", "他社のベニカ風スプレー"),
    entry("b", "ベニカスプレー"),
    entry("c", "別名", { keywords: ["ベニカ"] }),
    entry("d", "ベニカ"),
  ];
  assert.deepEqual(filterEntries(list, "ベニカ").map((e) => e.id), ["d", "b", "a", "c"]);
  assert.deepEqual(searchEntries(list, "ベニカ").map((h) => h.tier).sort(), [0, 1, 2, 3]);
});

test("検索語が無ければ全件を元の順で返す", () => {
  assert.deepEqual(filterEntries(rich, "  ・ ").map((e) => e.id), ["1", "2", "3", "4", "5"]);
});
