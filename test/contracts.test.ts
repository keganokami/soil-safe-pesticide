import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ACK_COMMENT, ACK_PREFIX, BLOCKED_TITLE, ISSUE_LABELS, REQUEST_FIELDS } from "../src/domain/request";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

test("GAS form titles match REQUEST_FIELDS", () => {
  const gas = read("gas/form-to-issue.gs");
  const q = gas.match(/const Q = \{([\s\S]*?)\};/);
  assert.ok(q, "Q block");
  const titles = [...q[1].matchAll(/:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(titles, Object.values(REQUEST_FIELDS));
});

test("GAS LABELS match ISSUE_LABELS", () => {
  const gas = read("gas/form-to-issue.gs");
  const m = gas.match(/const LABELS = \[([^\]]*)\]/);
  assert.ok(m, "LABELS");
  const labels = [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  assert.deepEqual(labels, [ISSUE_LABELS.request, ISSUE_LABELS.viaForm]);
});

test("issue template matches the contract", () => {
  const t = read(".github/ISSUE_TEMPLATE/request.yml");
  assert.ok(t.includes(`labels: ["${ISSUE_LABELS.request}"]`));
  for (const label of Object.values(REQUEST_FIELDS)) assert.ok(t.includes(`label: ${label}`), label);
});

test("request.yml posts ACK_COMMENT", () => {
  assert.ok(read(".github/workflows/request.yml").includes(ACK_COMMENT));
});

test("request.yml agrees with the domain constants", () => {
  const y = read(".github/workflows/request.yml");
  assert.ok(y.includes(`startswith("${ACK_PREFIX}")`));
  assert.ok(y.includes(BLOCKED_TITLE));
  assert.ok(y.includes(ISSUE_LABELS.limited));
  assert.ok(y.includes(ISSUE_LABELS.rejected));
  assert.ok(y.includes("REQUEST_ISSUE"));
  assert.ok(!/^\s+ONLY:/m.test(y));
});

test("generate.yml passes FORCE", () => {
  const y = read(".github/workflows/generate.yml");
  assert.ok(y.includes("FORCE:"));
  assert.ok(y.includes("force:"));
});

test("GAS does not collect email", () => {
  assert.ok(!read("gas/form-to-issue.gs").includes("getRespondentEmail"));
});
