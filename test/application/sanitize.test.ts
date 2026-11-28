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
