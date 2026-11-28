import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isIndexEntry, isVerdictFile } from "../src/domain/published";
import { sanitizeVerdict } from "../src/application/sanitize-verdict";
import { FIXTURE_IDS, clone, loadFixture } from "./helpers";

const root = process.cwd();

test("fixtures pass isVerdictFile", () => {
  for (const id of FIXTURE_IDS) assert.ok(isVerdictFile(loadFixture(id)), id);
});

test("live public verdicts pass isVerdictFile", () => {
  const dir = path.join(root, "public/data/verdicts");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    assert.ok(isVerdictFile(JSON.parse(readFileSync(path.join(dir, f), "utf8"))), f);
  }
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
    assert.deepEqual(pub.verdict, f.verdict, id);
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
