// 個人情報らしい文字列の検出と伏せ字（src/domain/personal.ts・gas/form-to-issue.gs）と、受付・返信・出力ゲートでの扱い
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { PERSONAL_MASK, findPersonalInfo, maskPersonalDeep, maskPersonalInfo } from "../src/domain/personal";
import { checkProductName, intakeIssue, issueTextOf, parseIssueSections, REQUEST_FIELDS } from "../src/domain/request";
import { buildIssueReply, type ReplyInput } from "../src/application/issue-reply";
import { sanitizeVerdict } from "../src/application/sanitize-verdict";
import { clone, loadFixture } from "./helpers";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

// 個人情報として伏せるもの（[入力, 種類]）
const PERSONAL: [string, string][] = [
  ["連絡は taro.yamada@example.com まで", "メールアドレス"],
  ["メール：ｔａｒｏ＠example.jp", "メールアドレス"],
  ["090-1234-5678 に電話ください", "電話番号"],
  ["電話 ０９０－１２３４－５６７８", "電話番号"],
  ["09012345678", "電話番号"],
  ["03-1234-5678", "電話番号"],
  ["(03)1234-5678", "電話番号"],
  ["+81 90 1234 5678", "電話番号"],
  ["0120-123-456", "電話番号"],
  ["〒123-4567 東京都", "郵便番号"],
  ["郵便番号：1234567", "郵便番号"],
  ["302号室の山田です", "部屋番号"],
  ["５号棟", "部屋番号"],
  ["部屋番号は1205", "部屋番号"],
];

// 園芸・判定の文章に普通に出てきて、伏せてはいけないもの
const NOT_PERSONAL = [
  "1000倍に薄める",
  "300~600倍",
  "500-1000倍",
  "6-10-5",
  "N-P-K 8:10:5",
  "農林水産省登録第24181号",
  "エード粒状6号有機入り",
  "0.5〜2kg",
  "1㎡あたり100〜150g",
  "2026-12-16",
  "2026年12月16日",
  "q-0000000101",
  "資料 05-Shingikai/0000198591.pdf",
  "収穫前日まで、使用回数は3回以内",
  "EC50 0.29 mg/L",
  "0.0080%",
  "ミニトマトのアブラムシ",
];

test("連絡先などの個人情報らしい文字列を見つけて、伏せ字にする", () => {
  for (const [s, kind] of PERSONAL) {
    assert.equal(findPersonalInfo(s), kind, s);
    const m = maskPersonalInfo(s);
    assert.ok(m.includes(PERSONAL_MASK), s);
    assert.equal(findPersonalInfo(m), null, `${s} → ${m}`);
  }
});

test("園芸の数字・登録番号・日付などは個人情報と見なさない", () => {
  for (const s of NOT_PERSONAL) {
    assert.equal(findPersonalInfo(s), null, s);
    assert.equal(maskPersonalInfo(s), s, s);
  }
});

test("フォーム（gas/form-to-issue.gs）の規則は src/domain/personal.ts と同じ結果になる", () => {
  const gas = vm.runInNewContext(`${read("gas/form-to-issue.gs")}\n;({ hasPersonal_, maskPersonal_ })`, {}) as {
    hasPersonal_: (s: string) => boolean;
    maskPersonal_: (s: string) => string;
  };
  for (const s of [...PERSONAL.map(([x]) => x), ...NOT_PERSONAL]) {
    assert.equal(gas.hasPersonal_(s), findPersonalInfo(s) !== null, s);
    assert.equal(gas.maskPersonal_(s), maskPersonalInfo(s), s);
  }
});

test("公開中の判定データ・リクエスト記録に、個人情報らしい文字列は無い（誤検出もしない）", () => {
  const hits: string[] = [];
  const walk = (v: unknown, where: string) => {
    if (typeof v === "string") {
      if (!/^https?:\/\//.test(v) && findPersonalInfo(v)) hits.push(`${where}: ${v.slice(0, 80)}`);
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, where));
    else if (v && typeof v === "object") Object.values(v).forEach((x) => walk(x, where));
  };
  for (const dir of ["public/data/verdicts", "data/requests"]) {
    for (const f of readdirSync(path.join(process.cwd(), dir)).filter((x) => x.endsWith(".json"))) {
      walk(JSON.parse(read(`${dir}/${f}`)), `${dir}/${f}`);
    }
  }
  assert.deepEqual(hits, []);
});

test("商品名の欄に連絡先があるものは、個人情報として受け付けない（受付票は消してロックする扱い）", () => {
  for (const name of ["090-1234-5678", "ロハピ taro@example.com", "302号室"]) {
    const r = checkProductName(name);
    assert.ok(!r.ok && r.kind === "personal_info", name);
  }
  assert.ok(checkProductName("ロハピ").ok);
});

const body = (fields: { name: string; maker?: string; crops?: string; photo?: string }) =>
  [
    `### ${REQUEST_FIELDS.name}\n\n${fields.name}\n`,
    `### ${REQUEST_FIELDS.reg}\n\n_No response_\n`,
    `### ${REQUEST_FIELDS.maker}\n\n${fields.maker ?? "_No response_"}\n`,
    `### ${REQUEST_FIELDS.crops}\n\n${fields.crops ?? "_No response_"}\n`,
    `### ラベル写真\n\n${fields.photo ?? "_No response_"}\n`,
  ].join("\n");

test("メーカー名・作物の欄の連絡先は伏せ字にして保存し、受付票の書き換えを求める", () => {
  const r = intakeIssue({
    body: body({ name: "ロハピ", maker: "アース製薬", crops: "ミニトマトのアブラムシ。302号室 090-1234-5678" }),
    title: "判定リクエスト: ロハピ",
    issue: 9,
  });
  assert.ok(r.ok);
  assert.equal(r.masked, true);
  assert.equal(r.info.crops, `ミニトマトのアブラムシ。${PERSONAL_MASK} ${PERSONAL_MASK}`);
  assert.equal(findPersonalInfo(JSON.stringify(r.info)), null);
  // 書き換え後の本文は、同じ形で読み直せて、個人情報を含まない
  const t = issueTextOf(r.info);
  assert.equal(t.title, "判定リクエスト: ロハピ");
  assert.equal(findPersonalInfo(t.title + t.body), null);
  const again = intakeIssue({ body: t.body, title: t.title, issue: 9 });
  assert.ok(again.ok);
  assert.deepEqual(again.info, r.info);
  assert.equal(again.masked, false);
  assert.equal(parseIssueSections(t.body)["ラベル写真"], "");
});

test("題名や写真の欄にだけ連絡先がある場合も、受付票の書き換えを求める", () => {
  const r1 = intakeIssue({ body: body({ name: "ロハピ" }), title: "判定リクエスト: ロハピ 090-1234-5678", issue: 9 });
  assert.ok(r1.ok && r1.masked);
  const r2 = intakeIssue({ body: body({ name: "ロハピ", photo: "連絡先 taro@example.com" }), title: "判定リクエスト: ロハピ", issue: 9 });
  assert.ok(r2.ok && r2.masked);
  const r3 = intakeIssue({ body: body({ name: "ロハピ", crops: "ミニトマトのアブラムシ" }), title: "判定リクエスト: ロハピ", issue: 9 });
  assert.ok(r3.ok && !r3.masked);
});

test("個人情報で受け付けなかったものは、入力を引用せず受付票を消す扱い（blocked）にする", () => {
  const base: ReplyInput = { query: "", issue: 7, limitReason: "", rejectReason: "連絡先などの個人情報らしい内容が含まれています", rejectKind: "personal_info", results: [], siteUrl: "https://example.github.io/app/" };
  assert.equal(buildIssueReply(base).outcome, "blocked");
  // 回数制限中でも先に消す
  assert.equal(buildIssueReply({ ...base, limitReason: "上限です" }).outcome, "blocked");
});

test("AI の判定文に連絡先があれば、出力ゲートで伏せ字にする（出典の URL はそのまま）", () => {
  const v = clone(loadFixture("24181").verdict) as unknown as Record<string, unknown> & { reasons: string[]; sources: { url: string }[] };
  v.summary = "相談者（090-1234-5678）のミニトマトに使える";
  v.reasons = [...v.reasons, "302号室の区画で使う場合も同じ"];
  const r = sanitizeVerdict(v, "generated");
  assert.ok(r.ok);
  const texts: string[] = [];
  const walk = (x: unknown) => {
    if (typeof x === "string") texts.push(x);
    else if (x && typeof x === "object") Object.values(x).forEach(walk);
  };
  walk({ ...r.verdict, sources: r.verdict.sources.map((s) => s.title) });
  assert.deepEqual(texts.filter((t) => findPersonalInfo(t)), []);
  assert.ok(r.verdict.summary.includes(PERSONAL_MASK));
  assert.deepEqual(r.verdict.sources.map((s) => s.url), v.sources.map((s) => s.url));
  // 個人情報が無い判定文は変わらない
  const plain = sanitizeVerdict(clone(loadFixture("24181").verdict), "generated");
  assert.ok(plain.ok);
  assert.equal(JSON.stringify(maskPersonalDeep(plain.verdict)), JSON.stringify(plain.verdict));
});
