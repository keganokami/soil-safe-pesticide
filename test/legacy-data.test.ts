import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isIndexEntry, isVerdictFile } from "../src/domain/published";
import { FIXTURE_IDS, loadFixture } from "./helpers";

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
