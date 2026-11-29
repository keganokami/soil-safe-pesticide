import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeVerdict } from "../../src/application/sanitize-verdict";
import { clone, loadFixture } from "../helpers";

const withKind = (k: unknown) => {
  const v = clone(loadFixture("24181").verdict) as unknown as { product: Record<string, unknown> };
  v.product.agentKind = k;
  return v;
};

test("invalid agentKind: generated → 化学剤, published → absent", () => {
  const g = sanitizeVerdict(withKind("なにか"), "generated");
  const p = sanitizeVerdict(withKind("なにか"), "published");
  assert.ok(g.ok && p.ok);
  assert.equal(g.verdict.product.agentKind, "化学剤");
  assert.ok(!("agentKind" in p.verdict.product));
});

test("valid agentKind is kept", () => {
  const g = sanitizeVerdict(withKind("生物農薬"), "published");
  assert.ok(g.ok);
  assert.equal(g.verdict.product.agentKind, "生物農薬");
});

const ma = (o: Record<string, unknown> = {}) => ({
  materialType: "活力剤", disclosure: "全成分公表", origin: "植物・食品由来", dilution: "薄めて使う",
  poisonous: "該当しない", aquaticNotice: "注意なし", controlClaim: "うたっていない", detail: "成分表示", ...o,
});
const withMaterial = (mat: unknown, product: Record<string, unknown> = {}) => {
  const v = clone(loadFixture("24181").verdict) as unknown as { product: Record<string, unknown>; materialAssessment?: unknown };
  Object.assign(v.product, product);
  if (mat !== undefined) v.materialAssessment = mat;
  return v;
};

test("generated: 不正な値は安全側の既定値（materialType→その他、identified→false など）", () => {
  const r = sanitizeVerdict(withMaterial(ma({ materialType: "x", disclosure: "y", dilution: "z" }), { identified: "yes", useIntent: "?" }), "generated");
  assert.ok(r.ok);
  assert.equal(r.verdict.materialAssessment?.materialType, "その他");
  assert.equal(r.verdict.materialAssessment?.disclosure, "非公表");
  assert.equal(r.verdict.materialAssessment?.dilution, "不明");
  assert.equal(r.verdict.product.identified, false);
  assert.equal(r.verdict.product.useIntent, "読み取れない");
});

test("generated: 正しい値は保たれ、不正な区分は付けない", () => {
  const ok = sanitizeVerdict(withMaterial(ma(), { materialCategory: "農薬以外の資材", identified: true, useIntent: "病害虫対策" }), "generated");
  assert.ok(ok.ok);
  assert.equal(ok.verdict.product.materialCategory, "農薬以外の資材");
  assert.equal(ok.verdict.product.identified, true);
  assert.equal(ok.verdict.product.useIntent, "病害虫対策");
  assert.equal(ok.verdict.materialAssessment?.materialType, "活力剤");
  const bad = sanitizeVerdict(withMaterial(undefined, { materialCategory: "なにか" }), "generated");
  assert.ok(bad.ok);
  assert.ok(!("materialCategory" in bad.verdict.product));
});

test("published: 古いデータに新しい項目を足さない", () => {
  const f = loadFixture("24181");
  const p = sanitizeVerdict(f.verdict, "published");
  assert.ok(p.ok);
  for (const k of ["materialCategory", "useIntent", "identified"]) assert.ok(!(k in p.verdict.product), k);
  assert.ok(!("materialAssessment" in p.verdict));
});
