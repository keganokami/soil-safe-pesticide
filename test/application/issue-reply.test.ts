import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIssueReply, parseRunResults } from "../../src/application/issue-reply";

const base = { rejectReason: "", siteUrl: "https://example.github.io/app/" };

test("generated → published with resident wording", () => {
  const r = buildIssueReply({ ...base, query: "ロハピ", results: [{ query: "ロハピ", status: "generated", id: "24181", verdict: "条件付き許可" }] });
  assert.equal(r.outcome, "published");
  assert.ok(r.body.includes("条件付きOK"));
  assert.ok(r.body.includes("?id=24181"));
});

test("no query and a reject reason → rejected", () => {
  const r = buildIssueReply({ ...base, query: "", rejectReason: "URLは入力できません", results: [] });
  assert.equal(r.outcome, "rejected");
  assert.ok(r.body.includes("URLは入力できません"));
});

test("ambiguous lists candidates", () => {
  const r = buildIssueReply({ ...base, query: "X", results: [{ query: "X", status: "ambiguous", candidates: ["Xの剤,123"] }] });
  assert.equal(r.outcome, "ambiguous");
  assert.ok(r.body.includes("登録番号 123"));
});

test("missing result → failed", () => {
  assert.equal(buildIssueReply({ ...base, query: "X", results: [] }).outcome, "failed");
});

test("parseRunResults drops junk", () => {
  assert.deepEqual(parseRunResults([{ query: "a", status: "failed" }, { query: 1 }, null, { query: "b", status: "nope" }]), [{ query: "a", status: "failed" }]);
  assert.deepEqual(parseRunResults({}), []);
});
