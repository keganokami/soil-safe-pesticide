import { test } from "node:test";
import assert from "node:assert/strict";
import { purposeOf, purposesOf } from "../../src/domain/purpose";

test("purposeOf: 農薬は登録情報の用途から決める", () => {
  const t = (usage: string) => purposeOf({ pesticideType: "なんとか剤", usage });
  assert.deepEqual(t("殺虫剤"), ["insect"]);
  assert.deepEqual(t("殺菌剤"), ["disease"]);
  assert.deepEqual(t("殺虫殺菌剤"), ["insect", "disease"]);
  assert.deepEqual(t("除草剤"), ["weed"]);
  assert.deepEqual(t("殺そ剤"), ["other"]);
  assert.deepEqual(t("展着剤"), ["other"]);
});

test("purposeOf: 登録情報が無い・特定防除資材は農薬の種類の語から推定し、分からなければその他", () => {
  assert.deepEqual(purposeOf({ pesticideType: "殺虫殺菌剤 液剤" }), ["insect", "disease"]);
  assert.deepEqual(purposeOf({ materialCategory: "特定防除資材", pesticideType: "除草剤（食酢）" }), ["weed"]);
  assert.deepEqual(purposeOf({ materialCategory: "特定防除資材", pesticideType: "重曹" }), ["other"]);
  assert.deepEqual(purposeOf({ pesticideType: "" }), ["other"]);
});

test("purposeOf: 農薬以外の資材・指定保留資材は肥料・土づくり、防除をうたう未登録品はその他", () => {
  assert.deepEqual(purposeOf({ materialCategory: "農薬以外の資材", pesticideType: "植物活力剤" }), ["soil"]);
  assert.deepEqual(purposeOf({ materialCategory: "指定保留資材", pesticideType: "木酢液" }), ["soil"]);
  assert.deepEqual(purposeOf({ materialCategory: "防除をうたう未登録品", pesticideType: "忌避剤（殺虫と書いてある）" }), ["other"]);
});

test("purposesOf: 古いデータ（purposes 無し）は表示時に導く", () => {
  assert.deepEqual(purposesOf({ pesticideType: "殺菌剤 水和剤" }), ["disease"]);
  assert.deepEqual(purposesOf({ pesticideType: "殺菌剤", purposes: ["weed"] }), ["weed"]);
  assert.deepEqual(purposesOf({ pesticideType: "殺菌剤", purposes: [] }), ["disease"]);
});
