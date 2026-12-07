// 第10版: うたい文句の2段階（殺す効果／虫よけ・抗菌など）と、国内メーカー・品質マークの扱い
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideVerdict, hasTrustedSource, materialRuleOutcome } from "../src/domain/criteria/policy";
import { classifyMaterial } from "../src/domain/criteria/material";
import { MATERIAL_ORIGIN_UNKNOWN_REASON, MATERIAL_REPEL_UNVERIFIED_REASON, NON_PESTICIDE_REPEL_CAUTION, R_CLAIM } from "../src/domain/criteria/text";
import { CONTROL_CLAIMS, isControlClaim, normalizeControlClaim, type MaterialAssessment } from "../src/domain/verdict";
import { isMaterialAssessment } from "../src/domain/published";
import { sanitizeVerdict } from "../src/application/sanitize-verdict";
import { clone, loadFixture, setKind, setMaterial } from "./helpers";

const base = () => loadFixture("q-0000000101").verdict; // 植物由来・薄めて使う・うたっていない
const out = (o: Partial<MaterialAssessment>) => materialRuleOutcome(setMaterial(base(), o));

test("うたい文句は4値。古い「うたっている」は殺虫・殺菌などをうたうとして読める", () => {
  assert.deepEqual([...CONTROL_CLAIMS], ["殺虫・殺菌などをうたう", "虫よけ・抗菌などのみ", "うたっていない", "不明"]);
  assert.ok(isControlClaim("うたっている") && isControlClaim("虫よけ・抗菌などのみ") && !isControlClaim("その他"));
  assert.equal(normalizeControlClaim("うたっている"), "殺虫・殺菌などをうたう");
  assert.equal(normalizeControlClaim("うたっていない"), "うたっていない");
  assert.equal(normalizeControlClaim("でたらめ"), "不明");
  const legacy = { ...base().materialAssessment!, controlClaim: "うたっている" };
  assert.ok(isMaterialAssessment(legacy));
  // 古いデータはそのまま使用NG（安全側）
  const v = clone(base());
  (v.materialAssessment as { controlClaim: string }).controlClaim = "うたっている";
  assert.equal(classifyMaterial(null, v).category, "防除をうたう未登録品");
  assert.equal(decideVerdict(null, setKind(v, "許可")).override?.reason, R_CLAIM);
});

test("sanitize: maker・qualityMark は生成直後なら安全側で補い、公開済みの古いデータは補わない", () => {
  const raw = clone(base());
  const gen = sanitizeVerdict(raw, "generated");
  const pub = sanitizeVerdict(raw, "published");
  assert.ok(gen.ok && pub.ok);
  if (gen.ok && pub.ok) {
    assert.equal(gen.verdict.materialAssessment?.maker, "確認できない");
    assert.equal(gen.verdict.materialAssessment?.qualityMark, "なし");
    assert.equal(pub.verdict.materialAssessment?.maker, undefined);
  }
  const withNew = clone(base());
  Object.assign(withNew.materialAssessment!, { maker: "国内で確認できる", qualityMark: "あり", controlClaim: "虫よけ・抗菌などのみ" });
  const r = sanitizeVerdict(withNew, "published");
  assert.ok(r.ok);
  if (r.ok) {
    const m = r.verdict.materialAssessment;
    assert.deepEqual([m?.maker, m?.qualityMark, m?.controlClaim], ["国内で確認できる", "あり", "虫よけ・抗菌などのみ"]);
  }
});

test("信頼できる出どころ: 由来・国内メーカー・品質マークのどれか", () => {
  const m = base().materialAssessment!;
  const t = (o: Partial<MaterialAssessment>) => hasTrustedSource({ ...m, ...o });
  const unknown = { origin: "その他・不明" as const };
  assert.equal(t({ origin: "植物・食品由来" }), true);
  assert.equal(t({ origin: "肥料の登録・届出あり" }), true);
  assert.equal(t({ ...unknown }), false);
  assert.equal(t({ ...unknown, maker: "確認できない", qualityMark: "なし" }), false);
  assert.equal(t({ ...unknown, maker: "国内で確認できる" }), true);
  assert.equal(t({ ...unknown, qualityMark: "あり" }), true);
});

test("materialRuleOutcome: 6（出どころ）と7（虫よけ）", () => {
  const unknown = { origin: "その他・不明" as const };
  let r = out({ ...unknown });
  assert.deepEqual([r.verdict, r.reason], ["不可", MATERIAL_ORIGIN_UNKNOWN_REASON]);
  r = out({ ...unknown, maker: "確認できない", qualityMark: "なし" });
  assert.equal(r.verdict, "不可");
  // 国内メーカーか品質マークがあれば、由来が不明でもOK（うたっていない場合）
  assert.equal(out({ ...unknown, maker: "国内で確認できる" }).verdict, "許可");
  assert.equal(out({ ...unknown, qualityMark: "あり" }).verdict, "許可");
  // 7: 虫よけ・抗菌などのみ
  const repel = { controlClaim: "虫よけ・抗菌などのみ" as const };
  r = out({ ...repel });
  assert.deepEqual([r.verdict, r.reason], ["不可", MATERIAL_REPEL_UNVERIFIED_REASON]); // 由来が植物でも、メーカー・マークが無ければNG
  assert.equal(out({ ...repel, maker: "確認できない", qualityMark: "なし" }).verdict, "不可");
  assert.equal(out({ ...repel, maker: "国内で確認できる" }).verdict, "許可");
  assert.equal(out({ ...repel, qualityMark: "あり" }).verdict, "許可");
  assert.equal(out({ ...repel, ...unknown }).reason, MATERIAL_ORIGIN_UNKNOWN_REASON); // 6 が先
  // 1〜5 が先
  assert.equal(out({ ...repel, maker: "国内で確認できる", poisonous: "毒物・劇物に該当" }).verdict, "不可");
  assert.equal(out({ ...repel, maker: "国内で確認できる", disclosure: "非公表" }).verdict, "不可");
  assert.equal(out({ controlClaim: "不明", maker: "国内で確認できる" }).verdict, "不可");
  // 古いデータ（maker・qualityMark 無し）の「うたっていない」は従来どおり
  assert.equal(out({}).verdict, "許可");
});

test("HB-101 相当: 植物由来・主な成分のみ公表・薄めて使う・虫よけのみ・国内メーカー確認 → 使用OK、先頭に注意", () => {
  const v = setMaterial(base(), { controlClaim: "虫よけ・抗菌などのみ", maker: "国内で確認できる", qualityMark: "なし" });
  v.product.name = "HB-101相当の活力液";
  v.keyCautions = ["製品ラベルの薄め方を守る", "病害虫対策には使わない（土づくりの資材としてだけ使う）"];
  const d = decideVerdict(null, setKind(v, "許可"));
  assert.equal(d.override, null);
  assert.equal(d.verdict.product.materialCategory, "農薬以外の資材");
  assert.ok(["許可", "条件付き許可"].includes(d.verdict.verdict));
  assert.equal(d.verdict.keyCautions?.[0], NON_PESTICIDE_REPEL_CAUTION);
  assert.equal(d.verdict.keyCautions?.filter((c) => /病害虫対策には使わない/.test(c)).length, 0); // 重複させない
  assert.ok((d.verdict.keyCautions ?? []).length <= 6);
  // 病害虫対策の依頼でも、先頭の注意は1件だけ
  const d2 = decideVerdict(null, setKind(v, "許可"), { crops: "ミニトマトのアブラムシ" });
  assert.equal(d2.verdict.keyCautions?.[0], NON_PESTICIDE_REPEL_CAUTION);
  assert.equal(d2.verdict.keyCautions?.filter((c) => /殺虫剤・殺菌剤ではありません|病害虫対策には使わない/.test(c)).length, 1);
  // 国内メーカーを確認できなければ使用NG
  const ng = decideVerdict(null, setKind(setMaterial(v, { maker: "確認できない" }), "許可"));
  assert.equal(ng.verdict.verdict, "不可");
  assert.equal(ng.override?.reason, MATERIAL_REPEL_UNVERIFIED_REASON);
  // 品質マークなら使用OK
  const mark = decideVerdict(null, setKind(setMaterial(v, { maker: "確認できない", qualityMark: "あり" }), "許可"));
  assert.notEqual(mark.verdict.verdict, "不可");
  // うたっていない資材には、この注意は入らない
  const plain = decideVerdict(null, setKind(base(), "許可"));
  assert.ok(!(plain.verdict.keyCautions ?? []).includes(NON_PESTICIDE_REPEL_CAUTION));
});

test("第10版: 名前の「雑草を枯らす」系は未登録品。AIが未登録品としても虫よけのみなら農薬以外の資材", () => {
  const base = clone(loadFixture("q-0000000101").verdict);
  const named = (name: string) => { const v = clone(base); v.product.name = name; v.product.materialCategory = "農薬以外の資材"; return v; };
  assert.equal(classifyMaterial(null, named("雑草ストップ液")).category, "防除をうたう未登録品");
  assert.equal(classifyMaterial(null, named("草を枯らすお酢")).category, "防除をうたう未登録品");
  assert.equal(classifyMaterial(null, named("防草シート")).category, "農薬以外の資材");
  const repel = clone(base);
  repel.product.materialCategory = "防除をうたう未登録品";
  repel.materialAssessment = { ...repel.materialAssessment!, controlClaim: "虫よけ・抗菌などのみ" };
  assert.equal(classifyMaterial(null, repel).category, "農薬以外の資材");
});
