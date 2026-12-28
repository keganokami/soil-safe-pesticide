import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRunConfig } from "../../src/application/config";

test("MAX_PER_RUN", () => {
  assert.equal(parseRunConfig({ MAX_PER_RUN: "" }).maxPerRun, 10);
  assert.equal(parseRunConfig({}).maxPerRun, 10);
  assert.equal(parseRunConfig({ MAX_PER_RUN: "3" }).maxPerRun, 3);
  for (const bad of ["abc", "0", "51", "1.5"]) assert.throws(() => parseRunConfig({ MAX_PER_RUN: bad }), /MAX_PER_RUN/);
});

test("STALE_DAYS", () => {
  assert.equal(parseRunConfig({}).staleDays, 90);
  assert.throws(() => parseRunConfig({ STALE_DAYS: "0" }));
  assert.throws(() => parseRunConfig({ STALE_DAYS: "3651" }));
});

test("CLAUDE_EFFORT", () => {
  assert.equal(parseRunConfig({}).effort, "medium");
  assert.equal(parseRunConfig({ CLAUDE_EFFORT: "high" }).effort, "high");
  assert.throws(() => parseRunConfig({ CLAUDE_EFFORT: "hard" }), /CLAUDE_EFFORT/);
});

test("FORCE", () => {
  assert.equal(parseRunConfig({ FORCE: "true" }).force, true);
  assert.equal(parseRunConfig({ FORCE: "1" }).force, true);
  assert.equal(parseRunConfig({}).force, false);
});

test("REQUEST_ISSUE", () => {
  assert.equal(parseRunConfig({ REQUEST_ISSUE: "12" }).requestIssue, 12);
  assert.equal(parseRunConfig({ REQUEST_ISSUE: "" }).requestIssue, null);
  assert.throws(() => parseRunConfig({ REQUEST_ISSUE: "x" }));
  assert.throws(() => parseRunConfig({ REQUEST_ISSUE: "0" }));
});

test("ONLY is split and normalized", () => {
  assert.deepEqual(parseRunConfig({ ONLY: " ロハピ , ベニカ　X " }).only, ["ロハピ", "ベニカ X"]);
});
