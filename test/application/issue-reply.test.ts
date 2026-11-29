import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIssueReply, parseRunResults, type ReplyInput } from "../../src/application/issue-reply";

const base: ReplyInput = { query: "ロハピ", issue: 7, limitReason: "", rejectReason: "", rejectKind: "", results: [], siteUrl: "https://example.github.io/app/" };
const gen = (over: Partial<ReplyInput["results"][number]> = {}) => ({ query: "ロハピ", issue: 7, status: "generated" as const, id: "24181", verdict: "条件付き許可" as const, ...over });

test("limited takes priority", () => {
  const r = buildIssueReply({ ...base, limitReason: "上限です", results: [gen()] });
  assert.equal(r.outcome, "limited");
  assert.ok(r.body.includes("上限です"));
});

test("ng_word without a query → blocked and the body never echoes the input", () => {
  const r = buildIssueReply({ ...base, query: "", rejectKind: "ng_word", rejectReason: "不適切な語句が含まれています" });
  assert.equal(r.outcome, "blocked");
  assert.ok(!r.body.includes("不適切な語句"));
});

test("a reject reason → rejected", () => {
  const r = buildIssueReply({ ...base, query: "", rejectKind: "invalid_input", rejectReason: "URLは入力できません" });
  assert.equal(r.outcome, "rejected");
  assert.ok(r.body.includes("URLは入力できません"));
});

test("no query and no reason → failed", () => {
  assert.equal(buildIssueReply({ ...base, query: "" }).outcome, "failed");
});

test("results are matched by issue number, not query", () => {
  const r = buildIssueReply({
    ...base,
    results: [gen({ issue: 6, id: "111", verdict: "不可" }), gen({ issue: 7, id: "24181", verdict: "許可" })],
  });
  assert.equal(r.outcome, "published");
  assert.ok(r.body.includes("?id=24181"));
  assert.ok(r.body.includes("使用OK"));
});

test("off_topic → blocked without echoing the query", () => {
  const r = buildIssueReply({ ...base, query: "変な入力", results: [gen({ query: "変な入力", status: "rejected", rejectKind: "off_topic" })] });
  assert.equal(r.outcome, "blocked");
  assert.ok(!r.body.includes("変な入力"));
});

test("other rejections stay rejected", () => {
  const r = buildIssueReply({ ...base, results: [gen({ status: "rejected", rejectKind: "unidentified", message: "製品を特定できませんでした" })] });
  assert.equal(r.outcome, "rejected");
});

test("ambiguous lists candidates; missing result → failed", () => {
  const a = buildIssueReply({ ...base, results: [gen({ status: "ambiguous", candidates: ["Xの剤,123"] })] });
  assert.equal(a.outcome, "ambiguous");
  assert.ok(a.body.includes("登録番号 123"));
  assert.equal(buildIssueReply(base).outcome, "failed");
});

test("parseRunResults drops junk", () => {
  assert.deepEqual(parseRunResults([{ query: "a", status: "failed" }, { query: 1 }, null, { query: "b", status: "nope" }]), [{ query: "a", status: "failed" }]);
  assert.deepEqual(parseRunResults({}), []);
});

test("ng_word is blocked even when a limit reason is present", () => {
  const r = buildIssueReply({ ...base, query: "", rejectKind: "ng_word", rejectReason: "不適切な語句が含まれています", limitReason: "上限です" });
  assert.equal(r.outcome, "blocked");
  assert.ok(!r.body.includes("上限です"));
});

test("the reply names the product actually judged when it differs from the request", () => {
  const r = buildIssueReply({ ...base, query: "ベニカ", results: [gen({ query: "ベニカ", id: "22009", name: "ベニカグリーンVスプレー" })] });
  assert.ok(r.body.includes("「ベニカグリーンVスプレー」（リクエスト「ベニカ」）の判定が完了しました"));
  const same = buildIssueReply({ ...base, results: [gen({ status: "skipped", name: "ロハピ" })] });
  assert.ok(same.body.includes("「ロハピ」の判定がすでにあります"));
});

test("form users are told to re-request via the form, not to open or edit an Issue", () => {
  const amb = buildIssueReply({ ...base, results: [gen({ status: "ambiguous", candidates: ["ロハピ,24181"] })] });
  assert.ok(amb.body.includes("フォーム"));
  const rej = buildIssueReply({ ...base, query: "", rejectKind: "invalid_input", rejectReason: "長すぎます" });
  assert.ok(!rej.body.includes("新しくIssue"));
});

test("返信は「農薬・園芸資材」と書き、判定済みの返信に区分の行を入れる", () => {
  const pub = buildIssueReply({ ...base, results: [gen({ category: "農薬以外の資材" })] });
  assert.ok(pub.body.includes("区分: 農薬以外（活力剤・肥料など）"));
  const pest = buildIssueReply({ ...base, results: [gen({ category: "農薬" })] });
  assert.ok(pest.body.includes("区分: 農薬"));
  const none = buildIssueReply({ ...base, results: [gen()] });
  assert.ok(!none.body.includes("区分:"));
  const bad = buildIssueReply({ ...base, results: [gen({ category: "なにか" as never })] });
  assert.ok(!bad.body.includes("区分:"));
  const blocked = buildIssueReply({ ...base, query: "", rejectKind: "ng_word", rejectReason: "x" });
  assert.ok(blocked.body.includes("農薬・園芸資材"));
  const rej = buildIssueReply({ ...base, query: "", rejectKind: "invalid_input", rejectReason: "長すぎます" });
  assert.ok(rej.body.includes("農薬・園芸資材"));
  // 内部の区分名（許可・不可）は出さない
  for (const b of [pub.body, pest.body, blocked.body, rej.body]) assert.equal(/(?<!使用)許可|不可(?![欠能])/.exec(b.replace("条件付き許可", "")), null);
});
