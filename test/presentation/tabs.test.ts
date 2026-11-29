import { test } from "node:test";
import assert from "node:assert/strict";
import { nextTab } from "../../src/presentation/tabs";

const IDS = ["pesticide", "non-pesticide"] as const;

test("nextTab: ←/→ は端で回り込む", () => {
  assert.equal(nextTab(IDS, "pesticide", "ArrowRight"), "non-pesticide");
  assert.equal(nextTab(IDS, "non-pesticide", "ArrowRight"), "pesticide");
  assert.equal(nextTab(IDS, "pesticide", "ArrowLeft"), "non-pesticide");
  assert.equal(nextTab(IDS, "non-pesticide", "ArrowLeft"), "pesticide");
});

test("nextTab: Home・End", () => {
  assert.equal(nextTab(IDS, "non-pesticide", "Home"), "pesticide");
  assert.equal(nextTab(IDS, "pesticide", "End"), "non-pesticide");
  const three = ["a", "b", "c"] as const;
  assert.equal(nextTab(three, "b", "End"), "c");
  assert.equal(nextTab(three, "b", "ArrowRight"), "c");
  assert.equal(nextTab(three, "c", "ArrowRight"), "a");
});

test("nextTab: 対象外のキー・未知のタブは null", () => {
  assert.equal(nextTab(IDS, "pesticide", "Enter"), null);
  assert.equal(nextTab(IDS, "pesticide", "ArrowDown"), null);
  assert.equal(nextTab(IDS, "x" as never, "Home"), null);
  assert.equal(nextTab([] as readonly string[], "a", "Home"), null);
});
