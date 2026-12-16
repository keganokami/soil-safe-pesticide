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

test("フォームと Issue テンプレートは、内容が公開されることと個人情報を書かない注意を示す", () => {
  assert.ok(gasText().includes("インターネット上（GitHub）に公開されます"));
  assert.ok(gasText().includes("個人が分かることは書かないでください"));
  assert.ok(gasHelp("crops").includes("名前や連絡先は書かないでください"));
  const t = read(".github/ISSUE_TEMPLATE/request.yml");
  assert.ok(t.includes("このIssueの内容（添付した写真を含む）は公開されます"));
  assert.ok(t.includes("個人が分かることは書かないでください"));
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

test("README・設計書はサイト名を使い、旧名は残っていない（既存の Apps Script プロジェクト名の注記を除く）", () => {
  assert.equal(read("README.md").split("\n")[0], `# ${SITE_NAME}`);
  assert.ok(read("docs/ARCHITECTURE.md").includes(SITE_NAME));
  assert.ok(read("docs/OPERATIONS.md").includes(SITE_NAME));
  for (const f of ["README.md", "docs/ARCHITECTURE.md", "docs/CRITERIA.md", "docs/EXPERT_QUESTIONS.md"]) {
    assert.ok(!read(f).includes("農薬チェッカー"), f);
    assert.ok(!read(f).includes("土にやさしい農薬"), f);
  }
  const ops = read("docs/OPERATIONS.md").split("\n").filter((l) => l.includes("農薬チェッカー"));
  assert.equal(ops.length, 1);
  assert.ok(ops[0].includes("旧名のまま"));
});

test("docs/EXPERT_QUESTIONS.md: 11項目が番号・論点・今の扱い・確認したいこと・状態を持つ", () => {
  const t = read("docs/EXPERT_QUESTIONS.md");
  const blocks = t.split(/\n## /).slice(1);
  assert.equal(blocks.length, 11);
  blocks.forEach((b, i) => {
    assert.ok(b.startsWith(`${i + 1}. `), `項目${i + 1}の番号`);
    for (const k of ["**論点**", "**今の扱い", "**確認したいこと**", "**根拠**", "**状態**"]) assert.ok(b.includes(k), `${i + 1}: ${k}`);
  });
});

test("判定基準ページに「公的機関の資料などをもとに決めた基準です」と書く", () => {
  const page = read("src/app/criteria/page.tsx");
  assert.ok(page.includes("EXPERT_REVIEW_NOTE"));
  assert.ok(read("src/domain/criteria/text.ts").includes("公的機関の資料などをもとに決めた基準です（根拠: docs/EXPERT_QUESTIONS.md）"));
  assert.ok(read("docs/CRITERIA.md").includes("公的機関の資料などをもとに決めた基準"));
});
