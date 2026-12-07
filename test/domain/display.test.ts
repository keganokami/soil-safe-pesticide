import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NON_PESTICIDE_INTRO, PENDING_RESULT_NOTE, VERDICT_LABEL, cautionsHeading, categoryOf, entryCategoryOf, isPesticideSide, isStaleCriteria,
  materialBadgeOf, toResidentWording,
} from "../../src/domain/display";
import { toIndexEntry } from "../../src/domain/published";
import { SITE_NAME } from "../../src/domain/site";
import { MATERIAL_CATEGORIES } from "../../src/domain/verdict";
import { loadFixture } from "../helpers";
import {
  AXES, DILUTION_CAUTIONS, INDICATORS, JUDGING_STEPS, PREREQUISITES, READY_TO_USE_CAUTIONS, REQUIRED_CAUTIONS, SCENE, VERDICT_RULES,
} from "../../src/domain/criteria/text";

test("resident-facing criteria texts avoid the internal terms 許可/不可", () => {
  const text = JSON.stringify([
    SCENE, PREREQUISITES, AXES, VERDICT_RULES.map((r) => [r.scope, r.when]), REQUIRED_CAUTIONS, DILUTION_CAUTIONS,
    READY_TO_USE_CAUTIONS, INDICATORS, JUDGING_STEPS,
  ]);
  assert.equal(/(?<!使用)許可|不可(?![欠能])/.exec(text), null);
});

test("VERDICT_LABEL", () => {
  assert.deepEqual(VERDICT_LABEL, { 許可: "使用OK", 条件付き許可: "条件付きOK", 不可: "使用NG", 判定不能: "判定不能" });
});

test("cautionsHeading", () => {
  assert.equal(cautionsHeading("不可"), "この区画では使わないでください");
  assert.equal(cautionsHeading("判定不能"), "この区画では使わないでください");
  assert.equal(cautionsHeading("許可"), "使う前に必ず守ること");
  assert.equal(cautionsHeading("条件付き許可"), "使う前に必ず守ること");
});

test("isStaleCriteria", () => {
  assert.equal(isStaleCriteria({}), true);
  assert.equal(isStaleCriteria({ criteriaVersion: 10 }), false);
  assert.equal(isStaleCriteria({ criteriaVersion: 9 }), true);
  assert.equal(isStaleCriteria({ criteriaVersion: 8 }), true);
  assert.equal(isStaleCriteria({ criteriaVersion: 7 }), true);
  assert.equal(isStaleCriteria({ criteriaVersion: 6 }), true);
  assert.equal(isStaleCriteria({ criteriaVersion: 5 }), true);
});

test("toResidentWording", () => {
  assert.equal(toResidentWording("条件付き許可です"), "条件付きOKです");
  assert.equal(toResidentWording("「許可」としました"), "「使用OK」としました");
  assert.equal(toResidentWording("ため不可です"), "ため使用NGです");
  assert.equal(toResidentWording("前提を満たさないため不可："), "前提を満たさないため使用NG：");
  for (const t of ["不可欠", "不可能", "許可されている"]) assert.equal(toResidentWording(t), t);
});

test("toResidentWording phrase table", () => {
  const table: [string, string][] = [
    ["使用不可です", "使用NGです"],
    ["使用許可です", "使用OKです"],
    ["使用は不可と判定", "使用NGと判定"],
    ["使用は許可と判定", "使用OKと判定"],
    ["許可ではなく条件付きにしました", "使用OKではなく条件付きにしました"],
    ["この基準では不可になります", "この基準では使用NGになります"],
    ["この基準では許可になります", "この基準では使用OKになります"],
    ["AIは許可としましたが", "AIは使用OKとしましたが"],
    ["不可と判定しました", "使用NGと判定しました"],
    ["必須ではない（不可欠でない）", "必須ではない（不可欠でない）"],
    ["使用は許可されていません", "使用は許可されていません"],
    ["使用許可を得て", "使用許可を得て"],
    ["使用は不可欠", "使用は不可欠"],
    ["使用不可能", "使用不可能"],
  ];
  for (const [from, to] of table) assert.equal(toResidentWording(from), to, from);
});

test("categoryOf / entryCategoryOf: 区分が無い古いデータは農薬", () => {
  const f = loadFixture("24181");
  assert.equal(categoryOf(f.verdict), "農薬");
  assert.equal(categoryOf({ ...f.verdict, product: { ...f.verdict.product, materialCategory: "農薬以外の資材" } }), "農薬以外の資材");
  assert.equal(entryCategoryOf(toIndexEntry(f.id, f, f.verdict)), "農薬");
  assert.equal(entryCategoryOf({ ...toIndexEntry(f.id, f, f.verdict), materialCategory: "指定保留資材" }), "指定保留資材");
});

test("isPesticideSide", () => {
  assert.deepEqual(MATERIAL_CATEGORIES.filter(isPesticideSide), ["農薬", "特定防除資材"]);
});

test("materialBadgeOf", () => {
  assert.deepEqual(materialBadgeOf("農薬", "24181"), { kind: "pesticide", label: "農薬", sub: "登録第24181号" });
  assert.deepEqual(materialBadgeOf("農薬", ""), { kind: "pesticide", label: "農薬" });
  assert.deepEqual(materialBadgeOf("特定防除資材", ""), { kind: "pesticide", label: "農薬", sub: "特定防除資材" });
  assert.deepEqual(materialBadgeOf("防除をうたう未登録品", ""), { kind: "nonPesticide", label: "農薬登録なし" });
  assert.deepEqual(materialBadgeOf("農薬以外の資材", "", "化学肥料"), { kind: "nonPesticide", label: "農薬以外（活力剤・肥料など）", sub: "化学肥料" });
  assert.deepEqual(materialBadgeOf("農薬以外の資材", "", "その他"), { kind: "nonPesticide", label: "農薬以外（活力剤・肥料など）" });
  // 指定保留資材は「活力剤・肥料など」と出さない
  assert.deepEqual(materialBadgeOf("指定保留資材", "", "土壌改良材・用土"), { kind: "nonPesticide", label: "農薬以外", sub: "木酢液など" });
  // 農薬以外では、農薬の「登録第○号」を出さない
  assert.equal(materialBadgeOf("農薬以外の資材", "12345", "有機肥料").sub, "有機肥料");
  assert.equal(materialBadgeOf("防除をうたう未登録品", "12345").sub, undefined);
});

test("資材の区分まわりの住民向け文言に 許可/不可 を出さない", () => {
  const text = JSON.stringify([NON_PESTICIDE_INTRO, PENDING_RESULT_NOTE, SITE_NAME, MATERIAL_CATEGORIES.map((c) => materialBadgeOf(c, "1", "活力剤"))]);
  assert.equal(/(?<!使用)許可|不可(?![欠能])/.exec(text), null);
});
