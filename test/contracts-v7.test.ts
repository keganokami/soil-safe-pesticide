// 第7版: サイト名・フォームの文言・Issue テンプレートの契約
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { SITE_NAME } from "../src/domain/site";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const gasText = () => read("gas/form-to-issue.gs");
const gasHelp = (key: string) => {
  const m = gasText().match(new RegExp(`\\n    ${key}: "([^"]*)"`));
  assert.ok(m, `help.${key}`);
  return m[1];
};

test("GAS のフォームのタイトルにサイト名が入り、説明は農薬・園芸資材", () => {
  assert.ok(gasText().includes(`title: "${SITE_NAME} 判定リクエスト"`));
  assert.ok(gasText().includes("まだ判定されていない農薬・園芸資材の判定をリクエストできます"));
});

test("GAS の説明文（helpText）は決定した文言", () => {
  assert.equal(gasHelp("reg"), "農薬の場合のみ。ラベルの『農林水産省登録 第○号』の数字。農薬以外は空欄でOK");
  assert.ok(gasHelp("name").startsWith("農薬のほか、活力剤・液体肥料・土壌改良材なども受け付けます"));
  assert.ok(gasHelp("crops").includes("プランターの土づくり"));
});

test("GAS の質問の見出し（Q）・関数名は変えない", () => {
  const q = gasText().match(/const Q = \{([\s\S]*?)\};/);
  assert.ok(q);
  assert.deepEqual(
    [...q[1].matchAll(/(\w+):\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]),
    [["name", "商品名"], ["reg", "登録番号"], ["maker", "メーカー名"], ["crops", "使いたい作物・困っている虫や病気"]],
  );
  for (const fn of ["function setup()", "function updateForm()", "function onFormSubmit(e)", "function applyTexts_(form)"]) assert.ok(gasText().includes(fn), fn);
});

test("form-to-issue.gs の setup は、他のトリガー（シート同期）を消さない", () => {
  assert.ok(!/getProjectTriggers\(\)\.forEach/.test(gasText()));
});

test("Issue テンプレートは農薬・園芸資材に合わせ、見出し（label）は変えない", () => {
  const t = read(".github/ISSUE_TEMPLATE/request.yml");
  assert.ok(t.includes("農薬・園芸資材（活力剤・肥料など）"));
  assert.ok(t.includes("メーカーの公表情報"));
  assert.ok(t.includes("農薬の場合のみ。ラベルの「農林水産省登録第○○○○○号」の数字。農薬以外は空欄でOK"));
  assert.ok(t.includes("農薬のほか、活力剤・液体肥料・土壌改良材なども受け付けます"));
  assert.ok(t.includes("プランターの土づくり"));
});

test("旧サイト名が src・gas・.github・scripts に残っていない", () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(path.join(process.cwd(), d))) {
      const rel = path.join(d, n);
      if (statSync(path.join(process.cwd(), rel)).isDirectory()) walk(rel);
      else files.push(rel);
    }
  };
  for (const d of ["src", "gas", ".github", "scripts"]) walk(d);
  for (const f of files) {
    const t = read(f);
    assert.ok(!t.includes("農薬チェッカー"), `${f}: 旧名`);
    assert.ok(!t.includes("土にやさしい農薬"), `${f}: 旧名`);
  }
});
