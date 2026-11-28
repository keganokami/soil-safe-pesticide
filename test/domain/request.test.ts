import { test } from "node:test";
import assert from "node:assert/strict";
import { intakeIssue } from "../../src/domain/request";

const body = (name: string, extra = "") =>
  `### 商品名\n\n${name}\n\n### 登録番号\n\n24181\n\n### メーカー名\n\nテスト社\n\n### 使いたい作物・困っている虫や病気\n\nミニトマトのアブラムシ<!-- note -->\n\n${extra}### ラベル写真\n\n_No response_\n`;

test("GAS-style body is parsed", () => {
  const r = intakeIssue({ body: body("ロハピ"), title: "判定リクエスト: ロハピ", issue: 7 });
  assert.ok(r.ok);
  assert.deepEqual(r.info, { name: "ロハピ", reg: "24181", maker: "テスト社", crops: "ミニトマトのアブラムシ", issue: 7 });
  assert.deepEqual(Object.keys(r.info), ["name", "reg", "maker", "crops", "issue"]);
});

test("自由記述 section is ignored", () => {
  const r = intakeIssue({ body: body("ロハピ", "### 自由記述\n\nこれは無視される\n\n"), title: "", issue: 7 });
  assert.ok(r.ok);
  assert.ok(!("notes" in r.info));
});

test("title fallback", () => {
  const r = intakeIssue({ body: "", title: "判定リクエスト：ベニカX", issue: 3 });
  assert.ok(r.ok);
  assert.equal(r.info.name, "ベニカX");
});

test("NG word in crops is rejected as ng_word", () => {
  const r = intakeIssue({ body: body("ロハピ").replace("ミニトマトのアブラムシ", "死ね"), title: "", issue: 7 });
  assert.ok(!r.ok);
  assert.equal(r.kind, "ng_word");
});

test("invalid issue number", () => {
  const r = intakeIssue({ body: body("ロハピ"), title: "", issue: 0 });
  assert.ok(!r.ok);
  assert.equal(r.kind, "invalid_input");
});
