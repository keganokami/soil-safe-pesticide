import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isIndexEntry, isVerdictFile, toIndexEntry } from "../src/domain/published";
import { sanitizeVerdict } from "../src/application/sanitize-verdict";
import { FIXTURE_IDS, clone, loadFixture } from "./helpers";

const root = process.cwd();

test("fixtures pass isVerdictFile", () => {
  for (const id of FIXTURE_IDS) assert.ok(isVerdictFile(loadFixture(id)), id);
});

test("fixture index entries pass isIndexEntry", () => {
  const idx = JSON.parse(readFileSync(path.join(root, "test/fixtures/index.json"), "utf8")) as unknown[];
  assert.ok(idx.length > 0);
  for (const e of idx) assert.ok(isIndexEntry(e));
});

test("fixtures pass the output gate in both modes", () => {
  for (const id of FIXTURE_IDS) {
    const f = loadFixture(id);
    assert.ok(sanitizeVerdict(f.verdict, "published").ok, `${id} published`);
    assert.ok(sanitizeVerdict(f.verdict, "generated").ok, `${id} generated`);
  }
});

test("24213 (no labelWarning): published omits it, generated fills 確認できず", () => {
  const f = loadFixture("24213");
  const pub = sanitizeVerdict(f.verdict, "published");
  const gen = sanitizeVerdict(f.verdict, "generated");
  assert.ok(pub.ok && gen.ok);
  assert.ok(!("labelWarning" in pub.verdict.soilAssessment.aquaticRiskOnSpill));
  assert.equal(gen.verdict.soilAssessment.aquaticRiskOnSpill.labelWarning, "確認できず");
});

test("published output equals the fixture for data that already has labelWarning", () => {
  for (const id of FIXTURE_IDS.filter((x) => x !== "24213")) {
    const f = loadFixture(id);
    const pub = sanitizeVerdict(f.verdict, "published");
    assert.ok(pub.ok);
    // 古い「うたっている」は読み込み時に「殺虫・殺菌などをうたう」にそろえる（第10版）
    const expected = clone(f.verdict);
    if ((expected.materialAssessment?.controlClaim as string) === "うたっている") expected.materialAssessment!.controlClaim = "殺虫・殺菌などをうたう";
    assert.deepEqual(pub.verdict, expected, id);
  }
});

test("oldest shape (no keyCautions, criteriaVersion, labelWarning) stays valid and unchanged", () => {
  const f = clone(loadFixture("24213"));
  delete f.verdict.keyCautions;
  delete f.criteriaVersion;
  delete f.verdict.soilAssessment.aquaticRiskOnSpill.labelWarning;
  assert.ok(isVerdictFile(f));
  const pub = sanitizeVerdict(f.verdict, "published");
  assert.ok(pub.ok);
  assert.ok(!("keyCautions" in pub.verdict));
});

test("toIndexEntry carries criteriaVersion (old data counts as 1)", () => {
  const f = loadFixture("24213");
  assert.equal(toIndexEntry(f.id, f, f.verdict).criteriaVersion, 4);
  const old = clone(f);
  delete old.criteriaVersion;
  assert.equal(toIndexEntry(old.id, old, old.verdict).criteriaVersion, 1);
});

test("old index entries without criteriaVersion still pass isIndexEntry", () => {
  const idx = JSON.parse(readFileSync(path.join(root, "test/fixtures/index.json"), "utf8")) as Record<string, unknown>[];
  for (const e of idx) {
    const { criteriaVersion, ...old } = e;
    void criteriaVersion;
    assert.ok(isIndexEntry(old));
  }
});

test("第7版の項目: 不正な区分・種類は検査で弾く、無ければ通る", () => {
  const f = clone(loadFixture("24181"));
  assert.ok(isVerdictFile(f));
  const bad = clone(f) as unknown as { verdict: { product: Record<string, unknown> } };
  bad.verdict.product.materialCategory = "なにか";
  assert.equal(isVerdictFile(bad), false);
  const ok = clone(f);
  ok.verdict.product.materialCategory = "農薬以外の資材";
  assert.ok(isVerdictFile(ok));
  const badMa = clone(ok) as unknown as { verdict: { materialAssessment?: unknown } };
  badMa.verdict.materialAssessment = { materialType: "活力剤" };
  assert.equal(isVerdictFile(badMa), false);
  const e = { ...toIndexEntry(f.id, f, f.verdict), materialCategory: "なにか" };
  assert.equal(isIndexEntry(e), false);
  assert.ok(isIndexEntry({ ...toIndexEntry(f.id, f, f.verdict), materialCategory: "指定保留資材", materialType: "活力剤" }));
});
