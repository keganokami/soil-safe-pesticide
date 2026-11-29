// 第7版のレビュー指摘の修正の確認
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { generateVerdicts } from "../src/application/generate-verdicts";
import { parseRunResults, buildIssueReply } from "../src/application/issue-reply";
import { parseRunConfig } from "../src/application/config";
import { criteriaForPrompt } from "../src/application/research/criteria-prompt";
import { classifyMaterial, CONTROL_CLAIM_TEXT_RE, isPendingPestRequest, resolveIntent } from "../src/domain/criteria/material";
import { decideVerdict, ensureMaterialCautions, materialRuleOutcome } from "../src/domain/criteria/policy";
import {
  MATERIAL_DILUTION_CAUTIONS, MATERIAL_SOLID_CAUTIONS, PENDING_SOIL_CAUTION, R_CLAIM, R_PENDING, R_UNCLASSIFIED, R_UNREGISTERED_CLAIMED,
} from "../src/domain/criteria/text";
import { CRITERIA_VERSION } from "../src/domain/criteria/version";
import type { Verdict } from "../src/domain/verdict";
import { NOW, fakeAgent, fakeRegistrations, fakeRequests, fakeStore, makeDeps } from "./fakes";
import { PESTICIDE_FIXTURE_IDS, clone, loadFixture, setCategory, setCautions, setKind, setMaterial } from "./helpers";

const mat = (n: string) => loadFixture(`q-00000001${n}`).verdict;

// ── 1. 登録農薬は、AI の区分に関係なく農薬 ──
test("1: isRegisteredPesticide=true なら AI が農薬以外と申告しても農薬。第6版の基準で判定不能になる", () => {
  const v = clone(mat("01"));
  v.verdict = "許可";
  v.product.name = "ペルメトリン乳剤";
  v.product.pesticideType = "殺虫剤 乳剤";
  v.product.isRegisteredPesticide = true;
  v.product.agentKind = "化学剤";
  v.product.materialCategory = "農薬以外の資材";
  const d = decideVerdict(null, v);
  assert.equal(d.verdict.product.materialCategory, "農薬");
  assert.equal(d.verdict.verdict, "判定不能"); // 川・土の3軸がすべて不明
  assert.equal(d.override?.rule, "undeterminable");
  assert.ok(!("materialAssessment" in d.verdict));
});

test("1: AI が農薬と申告し番号があっても、登録を確認できなければ（isRegisteredPesticide=false）農薬にせず使用NG", () => {
  const v = clone(loadFixture("24181").verdict);
  v.verdict = "許可";
  v.product.isRegisteredPesticide = false;
  v.product.materialCategory = "農薬";
  v.product.registrationNumber = "12345";
  v.product.pesticideType = "園芸資材"; // 防除をうたう語を含まない
  for (const k of ["persistence", "mobility", "soilOrganisms", "aquaticRiskOnSpill"] as const) v.soilAssessment[k].level = "低";
  assert.equal(classifyMaterial(null, v).category, "防除をうたう未登録品");
  const d = decideVerdict(null, v);
  assert.equal(d.verdict.verdict, "不可");
  assert.equal(d.override?.reason, R_UNREGISTERED_CLAIMED);
});

test("1: 農薬と申告された番号は FAMIC で引き直し、見つかれば農薬として判定、見つからなければ使用NG", async () => {
  const base = loadFixture("24181");
  const claimed = (no: string) => {
    const v = clone(base.verdict);
    v.verdict = "許可";
    v.product.isRegisteredPesticide = false;
    v.product.materialCategory = "農薬";
    v.product.identified = true;
    v.product.registrationNumber = no;
    return v;
  };
  const found = fakeStore();
  const a = fakeAgent({ verdict: () => claimed("24181") });
  const r1 = await generateVerdicts(
    makeDeps({ agent: a.agent, store: found.store, registrations: fakeRegistrations({ details: { "24181": base.detail! } }), requests: fakeRequests({ products: [{ name: "ろはぴい" }] }) }),
    parseRunConfig({}),
  );
  assert.equal(r1.results[0].id, "24181");
  assert.equal(r1.results[0].category, "農薬");
  assert.ok((found.files.get("24181") as { detail: unknown }).detail);
  const none = fakeStore();
  const b = fakeAgent({ verdict: () => claimed("99999") });
  const r2 = await generateVerdicts(
    makeDeps({ agent: b.agent, store: none.store, registrations: fakeRegistrations({ details: {} }), requests: fakeRequests({ products: [{ name: "ろはぴい" }] }) }),
    parseRunConfig({}),
  );
  assert.equal(r2.results[0].status, "generated");
  assert.equal(r2.results[0].verdict, "不可");
  assert.equal(r2.results[0].category, "防除をうたう未登録品");
  assert.equal(b.calls.filter((c) => c.kind === "verdict").length, 1);
});

// ── 2・3. 必ず守ることの補完 ──
test("2: 6件上限で削っても、先頭の必須注意（病害虫対策には使わない）は残る", () => {
  const v = setCautions(mat("05"), ["a1", "a2", "a3", "a4", "a5", "病害虫対策には使わない"]);
  const out = ensureMaterialCautions(setCategory(v, "指定保留資材", "土づくり・生育"));
  const c = out.keyCautions ?? [];
  assert.ok(c.length <= 6, String(c.length));
  assert.ok(c.some((t) => /病害虫対策には使わない/.test(t)));
  // 既にあるときは重複して足さない
  assert.equal(c.filter((t) => /病害虫対策には使わない/.test(t)).length, 1);
  // 無いときは先頭に足し、削った後の配列で判定する
  const none = ensureMaterialCautions(setCategory(setCautions(mat("05"), ["a1", "a2", "a3", "a4", "a5", "a6"]), "指定保留資材", "土づくり・生育"));
  assert.equal(none.keyCautions?.[0], PENDING_SOIL_CAUTION);
  assert.ok((none.keyCautions ?? []).length <= 6);
  for (const t of MATERIAL_DILUTION_CAUTIONS) assert.ok(none.keyCautions?.includes(t));
});

test("3: 粒・固形は「混ぜ込み」「雨の前・予報」「側溝・雨水桝」を観点ごとに確かめる", () => {
  const base = mat("07");
  const run = (list: string[]) => ensureMaterialCautions(setCautions(base, list)).keyCautions ?? [];
  // 混ぜ込みだけ満たしている → 雨・側溝の文言を足す
  const a = run(["土に混ぜ込む"]);
  assert.ok(a.includes(MATERIAL_SOLID_CAUTIONS[1]));
  assert.ok(!a.includes(MATERIAL_SOLID_CAUTIONS[0]));
  // 雨だけ（側溝が無い）→ 側溝の観点を足す
  const b = run(["土に混ぜ込む", "大雨の前には撒かない"]);
  assert.ok(b.includes(MATERIAL_SOLID_CAUTIONS[1]));
  // 「予報」だけでは雨の観点を満たさない
  assert.ok(run(["土に混ぜ込む", "予報を見る", "側溝の近くに置かない"]).includes(MATERIAL_SOLID_CAUTIONS[1]));
  // 全部満たしている → 変えない
  const c = run(["土に混ぜ込む", "雨の直前は撒かない", "側溝の近くに置かない"]);
  assert.deepEqual(c, ["土に混ぜ込む", "雨の直前は撒かない", "側溝の近くに置かない"]);
});

test("3: 希釈は「トレイ」「濃くしない」「残液を側溝・雨水桝に流さない」を観点ごとに確かめる", () => {
  const base = mat("01");
  const run = (list: string[]) => ensureMaterialCautions(setCautions(base, list)).keyCautions ?? [];
  assert.ok(run(["トレイの上で薄める"]).includes(MATERIAL_DILUTION_CAUTIONS[1]));
  assert.ok(run(["トレイの上で薄める", "規定より濃くしない"]).includes(MATERIAL_DILUTION_CAUTIONS[1])); // 残液の観点が無い
  const all = ["トレイの上で薄める", "規定より濃くしない", "残った液を側溝に流さない"];
  assert.deepEqual(run(all), all);
  // 6件を超えない。必須は残る
  const full = run(["a1", "a2", "a3", "a4", "a5", "a6"]);
  assert.ok(full.length <= 6);
  assert.ok(MATERIAL_DILUTION_CAUTIONS.every((t) => full.includes(t)));
});

// ── 4. 草・雑草 ──
test("4: 木酢液で「通路の雑草対策」は病害虫対策側（使用NG）。草枯らしをうたう名前は未登録品", () => {
  assert.equal(resolveIntent(undefined, "通路の雑草対策"), "病害虫対策");
  const d = decideVerdict(null, setKind(mat("05"), "許可"), { crops: "通路の雑草対策" });
  assert.equal(d.verdict.verdict, "不可");
  assert.equal(d.override?.reason, R_PENDING);
  assert.ok(CONTROL_CLAIM_TEXT_RE.test("草枯らしスプレー") && CONTROL_CLAIM_TEXT_RE.test("雑草ストップ"));
  const v = setCategory(mat("01"), "農薬以外の資材");
  v.product.name = "雑草ストップ液";
  assert.equal(classifyMaterial(null, v).category, "防除をうたう未登録品");
});

// ── 5. 判定済みの木酢液 ──
test("5: 判定済みの指定保留資材は、病害虫対策のリクエストなら使用NG扱いで返し、ファイルは書き換えない", async () => {
  const id = "q-0123456789";
  const f = { ...clone(loadFixture("q-0000000105")), id, generatedAt: new Date(NOW.getTime() - 86400_000).toISOString(), criteriaVersion: CRITERIA_VERSION };
  const run = async (crops: string) => {
    const { store, files } = fakeStore({ [id]: f });
    const { agent, calls } = fakeAgent({ verdict: () => f.verdict });
    const r = await generateVerdicts(
      makeDeps({ agent, store, requests: fakeRequests({ requests: [{ name: "天然木酢液", crops, issue: 4 }] }) }),
      parseRunConfig({}),
    );
    return { r: r.results[0], files, calls };
  };
  const pest = await run("ミニトマトのアブラムシ");
  assert.equal(pest.r.status, "skipped");
  assert.equal(pest.r.verdict, "不可");
  assert.equal(pest.r.reason, R_PENDING);
  assert.equal(pest.calls.length, 0);
  assert.equal((pest.files.get(id) as { verdict: { verdict: string } }).verdict.verdict, "条件付き許可");
  const reply = buildIssueReply({ query: "天然木酢液", issue: 4, limitReason: "", rejectReason: "", rejectKind: "", results: parseRunResults([pest.r]), siteUrl: "https://x/" });
  assert.ok(reply.body.includes("**病害虫対策としての判定: 使用NG**"));
  assert.ok(reply.body.includes("結果ページの判定（条件付きOK）は、土づくりに使う場合のものです"));
  assert.ok(reply.body.includes(R_PENDING));
  assert.ok(reply.body.includes("土づくりに使う場合のものです"));
  const soil = await run("プランターの土づくり");
  assert.equal(soil.r.verdict, "条件付き許可");
  assert.equal(soil.r.reason, undefined);
  assert.ok(isPendingPestRequest("指定保留資材", "虫よけ") && !isPendingPestRequest("農薬以外の資材", "虫よけ"));
});

// ── 6. 区分不明の理由 ──
test("6: 区分が分からないものの理由は R_CLAIM ではなく「区分を確認できない」", () => {
  const v = clone(mat("01"));
  delete v.product.materialCategory;
  delete v.materialAssessment;
  const d = decideVerdict(null, v);
  assert.equal(d.verdict.verdict, "不可");
  assert.equal(d.override?.reason, R_UNCLASSIFIED);
  assert.ok(!d.verdict.reasons[0].includes("防除効果をうたっている"));
  // うたい文句があれば R_CLAIM
  const c = clone(v);
  c.product.name = "虫よけスプレー";
  assert.equal(decideVerdict(null, c).override?.reason, R_CLAIM);
  // 特定防除資材と申告しても成分が合わなければ認めない
  const s = setCategory(v, "特定防除資材");
  assert.equal(decideVerdict(null, s).override?.reason, R_UNCLASSIFIED);
});

// ── 7. 防除をうたっていないかが不明 ──
test("7: controlClaim が不明なら、農薬以外の資材でも最高で条件付きOK", () => {
  const r = materialRuleOutcome(setMaterial(mat("02"), { controlClaim: "不明" }));
  assert.equal(r.verdict, "条件付き許可");
  assert.equal(r.reason, "防除をうたっていないことを確認できないため、条件付きOKとしています");
  assert.equal(materialRuleOutcome(mat("02")).verdict, "許可");
  const d = decideVerdict(null, setKind(setMaterial(mat("02"), { controlClaim: "不明" }), "許可"));
  assert.equal(d.verdict.verdict, "条件付き許可");
});

// ── 8. プロンプト ──
test("8: プロンプトにスキーマと矛盾する書き方・推測の書き方が無い", () => {
  const p = criteriaForPrompt();
  assert.ok(!p.includes("区分には入れず"));
  assert.ok(!p.includes("病害虫対策と思われる"));
  assert.ok(p.includes("identified を false にし、区分は分かる範囲で選ぶ"));
});

// ── 14. 農薬の判定は第6版（main）と同じ ──
type V6 = Record<string, Record<string, [string, string | null, string[] | null, string[]]>>;
test("14: FAMIC の登録情報がある農薬の全フィクスチャ × AI の判定4種類が、第6版の結果と一致する", () => {
  const table = JSON.parse(readFileSync(path.join(process.cwd(), "test/fixtures/v6-decisions.json"), "utf8")) as V6;
  for (const id of PESTICIDE_FIXTURE_IDS) {
    const f = loadFixture(id);
    for (const k of ["許可", "条件付き許可", "不可", "判定不能"] as const) {
      const v: Verdict = setKind(f.verdict, k);
      const d = decideVerdict(f.detail, v);
      const want = table[id][k];
      const got = [d.verdict.verdict, d.override?.rule ?? null, d.verdict.keyCautions ?? null, d.verdict.reasons.slice(0, 1)];
      assert.deepEqual(got, want, `${id} / AI ${k}`);
    }
  }
});

test("4b: 「草花」「枯らさないように」は病害虫・除草の目的とみなさない", async () => {
  const { resolveIntent } = await import("../src/domain/criteria/material");
  assert.equal(resolveIntent(undefined, "草花の土づくり"), "土づくり・生育");
  assert.equal(resolveIntent(undefined, "ミニトマトを枯らさないように元気にしたい"), "土づくり・生育");
  assert.equal(resolveIntent(undefined, "通路の雑草を枯らしたい"), "病害虫対策");
  assert.equal(resolveIntent(undefined, "草むしりの代わりに"), "病害虫対策");
});

test("N2: 草の対策・草が生えない表現は病害虫対策、草花の土づくり・枯らさないようには土づくり", () => {
  for (const t of ["通路の草対策", "草が生えないようにしたい", "防草", "草を抜くのが大変"]) assert.equal(resolveIntent(undefined, t), "病害虫対策", t);
  for (const t of ["草花の土づくり", "枯らさないように育てたい"]) assert.equal(resolveIntent(undefined, t), "土づくり・生育", t);
});

test("N3: AI が書いた「病害虫対策には使わない」も先頭に並べ替える", () => {
  const v = setCategory(setCautions(mat("05"), ["トレイの上で薄める", "規定より濃くしない。残液を側溝に流さない", "病害虫対策には使わない"]), "指定保留資材", "土づくり・生育");
  const c = ensureMaterialCautions(v).keyCautions ?? [];
  assert.equal(c[0], "病害虫対策には使わない");
  assert.equal(c.length, 3);
});

test("N5b: 結果ページの判定がもともと使用NGなら「土づくりに使う場合」の一文を出さない", async () => {
  const { buildIssueReply } = await import("../src/application/issue-reply");
  const r = buildIssueReply({
    query: "テスト木酢液", issue: 1, limitReason: "", rejectReason: "", rejectKind: "", siteUrl: "https://example.test/",
    results: [{ query: "テスト木酢液", issue: 1, status: "skipped", id: "q-1", verdict: "不可", pageVerdict: "不可", reason: "病害虫対策としての使用は認められていないため" }],
  });
  assert.ok(r.body.includes("病害虫対策としての判定: 使用NG"));
  assert.ok(!r.body.includes("土づくりに使う場合のもの"));
});
