import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyMaterial, resolveIntent } from "../../src/domain/criteria/material";
import { decideVerdict, ensureMaterialCautions, materialRuleOutcome, ruleOutcome } from "../../src/domain/criteria/policy";
import {
  MATERIAL_DILUTION_CAUTIONS, MATERIAL_SOLID_CAUTIONS, NON_PESTICIDE_PEST_CAUTION, NON_PESTICIDE_RULES, PENDING_MATERIAL_NOTE, PENDING_SOIL_CAUTION,
  MATERIAL_CATEGORY_DEFS, MATERIAL_TYPE_DEFS, R_CLAIM, R_PENDING,
} from "../../src/domain/criteria/text";
import type { MaterialCategory, Verdict } from "../../src/domain/verdict";
import { clone, loadFixture, setCategory, setCautions, setKind, setMaterial } from "../helpers";

const fx = (n: string) => loadFixture(`q-00000001${n}`).verdict;
const ALL = ["01", "02", "03", "04", "05", "06", "07"];

test("resolveIntent: どちらかが病害虫対策なら病害虫対策", () => {
  const table: [Parameters<typeof resolveIntent>[0], string | undefined, string][] = [
    [undefined, undefined, "読み取れない"],
    ["読み取れない", "", "読み取れない"],
    ["土づくり・生育", undefined, "土づくり・生育"],
    [undefined, "プランターの土づくり", "土づくり・生育"],
    [undefined, "ミニトマトのアブラムシ", "病害虫対策"],
    ["土づくり・生育", "うどんこ病が心配", "病害虫対策"],
    ["病害虫対策", "プランターの土づくり", "病害虫対策"],
    ["読み取れない", "ナメクジ退治", "病害虫対策"],
  ];
  for (const [ai, crops, want] of table) assert.equal(resolveIntent(ai, crops), want, `${ai} / ${crops}`);
});

test("classifyMaterial: 登録情報があれば必ず農薬", () => {
  const v = setCategory(fx("04"), "防除をうたう未登録品");
  assert.equal(classifyMaterial({ registrationNumber: "1", name: "x", url: "", basic: {}, ingredients: [], applicationTable: [] }, v).category, "農薬");
});

test("classifyMaterial: 区分の表", () => {
  const mk = (over: (v: Verdict) => void, ai?: MaterialCategory) => {
    const v = clone(fx("01"));
    delete v.materialAssessment;
    if (ai) v.product.materialCategory = ai;
    else delete v.product.materialCategory;
    v.product.isRegisteredPesticide = false;
    over(v);
    return v;
  };
  const cat = (v: Verdict) => classifyMaterial(null, v).category;
  // 活力剤・肥料: AIの申告どおり
  assert.equal(cat(mk(() => {}, "農薬以外の資材")), "農薬以外の資材");
  // 区分が申告されない・分からないものは厳しいほう
  assert.equal(cat(mk(() => {})), "防除をうたう未登録品");
  assert.equal(cat(mk(() => {}, "農薬")), "防除をうたう未登録品"); // 登録品と言うが登録の裏付けが無い
  // うたい文句の語・申告があれば、AIが農薬以外と言っても未登録品
  assert.equal(cat(mk((v) => (v.product.name = "虫よけスプレー"), "農薬以外の資材")), "防除をうたう未登録品");
  assert.equal(cat(mk((v) => (v.product.pesticideType = "殺菌剤"), "農薬以外の資材")), "防除をうたう未登録品");
  assert.equal(cat(mk((v) => (v.materialAssessment = { ...fx("01").materialAssessment!, controlClaim: "うたっている" }), "農薬以外の資材")), "防除をうたう未登録品");
  // 登録農薬（FAMICに載らなかったが、AIが登録番号つきで確認）
  assert.equal(cat(mk((v) => (v.product.isRegisteredPesticide = true), "農薬")), "農薬");
  // 特定防除資材: 成分・種類が合うときだけ
  assert.equal(cat(mk((v) => (v.product.activeIngredients = ["食酢"]), "特定防除資材")), "特定防除資材");
  assert.equal(cat(mk((v) => (v.product.activeIngredients = ["食酢"]))), "特定防除資材");
  assert.equal(cat(mk(() => {}, "特定防除資材")), "防除をうたう未登録品"); // 成分が合わない申告は認めない
  // 木酢液: 指定保留資材。ただし防除をうたえば未登録品
  assert.equal(cat(mk((v) => (v.product.name = "天然木酢液"), "農薬以外の資材")), "指定保留資材");
  assert.equal(cat(mk((v) => (v.product.name = "木酢液"), "指定保留資材")), "指定保留資材");
  assert.equal(cat(mk((v) => (v.product.name = "木酢液 殺虫・防虫"), "指定保留資材")), "防除をうたう未登録品");
  // 木酢液に酢酸・食酢の語があっても特定防除資材にしない
  assert.equal(cat(mk((v) => ((v.product.name = "木酢液"), (v.product.activeIngredients = ["食酢を含む"])), "特定防除資材")), "指定保留資材");
});

test("materialRuleOutcome の表", () => {
  const v = fx("01");
  const m = (o: Parameters<typeof setMaterial>[1]) => materialRuleOutcome(setMaterial(v, o));
  assert.deepEqual([m({ poisonous: "毒物・劇物に該当" }).rule, m({ poisonous: "毒物・劇物に該当" }).verdict], ["categorical-ng", "不可"]);
  assert.equal(m({ aquaticNotice: "強い注意あり" }).verdict, "不可");
  assert.equal(m({ disclosure: "非公表" }).verdict, "判定不能");
  assert.equal(m({ disclosure: "非公表", poisonous: "毒物・劇物に該当" }).verdict, "不可"); // 毒物は判定不能に優先
  assert.equal(materialRuleOutcome({ ...v, materialAssessment: undefined }).verdict, "判定不能");
  const ok = { origin: "植物・食品由来", dilution: "そのまま使う", poisonous: "該当しない" } as const;
  assert.equal(m(ok).verdict, "許可");
  assert.equal(m({ ...ok, origin: "肥料の登録・届出あり" }).verdict, "許可");
  assert.equal(m({ ...ok, origin: "その他・不明" }).verdict, "条件付き許可");
  assert.equal(m({ ...ok, poisonous: "不明" }).verdict, "条件付き許可");
  assert.equal(m({ ...ok, disclosure: "主な成分のみ公表" }).verdict, "許可");
  // 粒・固形・粉は最高でも条件付きOK
  for (const origin of ["植物・食品由来", "肥料の登録・届出あり"] as const) {
    const r = m({ origin, dilution: "粒・固形・粉", poisonous: "該当しない" });
    assert.equal(r.verdict, "条件付き許可");
    assert.ok(r.reason?.includes("土に混ぜ込む"));
  }
  assert.equal(m({ dilution: "薄めて使う" }).verdict, "条件付き許可");
  assert.equal(m({ dilution: "不明" }).verdict, "条件付き許可");
});

test("フィクスチャの区分とルール", () => {
  const want: Record<string, [string, string]> = {
    "01": ["農薬以外の資材", "条件付き許可"],
    "02": ["農薬以外の資材", "許可"],
    "03": ["農薬以外の資材", "条件付き許可"],
    "04": ["防除をうたう未登録品", "不可"],
    "05": ["指定保留資材", "条件付き許可"],
    "06": ["農薬以外の資材", "判定不能"],
    "07": ["農薬以外の資材", "条件付き許可"],
  };
  for (const n of ALL) {
    const v = fx(n);
    assert.equal(classifyMaterial(null, v).category, want[n][0], n);
    // 目的が土づくりのリクエストのとき
    assert.equal(ruleOutcome(null, v, "プランターの土づくり").verdict, want[n][1], n);
  }
});

test("decideVerdict: 活力液はAIが使用OKでも条件付きOKに下がり、希釈の注意が2つ入る", () => {
  const d = decideVerdict(null, setCautions(setKind(fx("01"), "許可"), ["ラベルの量を守る"]));
  assert.equal(d.verdict.verdict, "条件付き許可");
  assert.equal(d.override?.rule, "conditional");
  const c = d.verdict.keyCautions ?? [];
  assert.ok(c.some((t) => /トレ[イー]/.test(t)) && c.some((t) => /富栄養/.test(t)));
  assert.ok(c.length <= 6);
});

test("decideVerdict: そのまま使う液肥は使用OKのまま（上げも下げもしない）", () => {
  const d = decideVerdict(null, fx("02"));
  assert.equal(d.verdict.verdict, "許可");
  assert.equal(d.override, null);
  assert.equal(d.verdict.product.materialCategory, "農薬以外の資材");
  // AIが条件付きOKとしたものを使用OKに上げない
  assert.equal(decideVerdict(null, setKind(fx("02"), "条件付き許可")).verdict.verdict, "条件付き許可");
});

test("decideVerdict: AIが農薬以外と誤申告した虫よけは使用NG（R_CLAIM）", () => {
  const v = setKind(setCategory(fx("04"), "農薬以外の資材"), "許可");
  v.materialAssessment!.controlClaim = "うたっている";
  const d = decideVerdict(null, v);
  assert.equal(d.verdict.verdict, "不可");
  assert.equal(d.override?.reason, R_CLAIM);
  assert.equal(d.verdict.product.materialCategory, "防除をうたう未登録品");
  // 判定不能とされたものも使用NGに直す
  assert.equal(decideVerdict(null, setKind(v, "判定不能")).verdict.verdict, "不可");
});

test("decideVerdict: 木酢液は目的で結果が変わる", () => {
  const base = setKind(fx("05"), "許可");
  const pest = decideVerdict(null, base, { crops: "ミニトマトのアブラムシ" });
  assert.equal(pest.verdict.verdict, "不可");
  assert.equal(pest.override?.reason, R_PENDING);
  const soil = decideVerdict(null, base, { crops: "プランターの土づくり" });
  assert.equal(soil.verdict.verdict, "条件付き許可");
  assert.equal(soil.verdict.keyCautions?.[0], PENDING_SOIL_CAUTION);
  const none = decideVerdict(null, base);
  assert.equal(none.verdict.verdict, "条件付き許可");
  assert.equal(none.verdict.keyCautions?.[0], PENDING_SOIL_CAUTION);
  // AIが病害虫対策と読み取ったときも使用NG
  assert.equal(decideVerdict(null, setCategory(base, undefined, "病害虫対策")).verdict.verdict, "不可");
});

test("decideVerdict: 成分非公表の活力剤は判定不能。AIが使用OKでも下げる", () => {
  assert.equal(decideVerdict(null, fx("06")).verdict.verdict, "判定不能");
  const d = decideVerdict(null, setKind(fx("06"), "許可"));
  assert.equal(d.verdict.verdict, "判定不能");
  assert.equal(d.override?.rule, "undeterminable");
});

test("decideVerdict: 粒状の肥料は最高でも条件付きOK、固形の注意が入る", () => {
  const d = decideVerdict(null, setCautions(setKind(fx("07"), "許可"), ["規定の量を守る"]));
  assert.equal(d.verdict.verdict, "条件付き許可");
  const c = d.verdict.keyCautions ?? [];
  for (const t of MATERIAL_SOLID_CAUTIONS) assert.ok(c.includes(t), t);
  assert.ok(!c.some((t) => /トレ[イー]/.test(t)), "液体の希釈の注意は薄めて使うときだけ");
});

test("decideVerdict: 活力剤などを病害虫対策に使いたいリクエストは使用NGにしないが、先頭に注意を入れる", () => {
  const d = decideVerdict(null, fx("01"), { crops: "ミニトマトのアブラムシ" });
  assert.equal(d.verdict.verdict, "条件付き許可");
  assert.equal(d.verdict.keyCautions?.[0], NON_PESTICIDE_PEST_CAUTION);
});

test("決定的ルールはAIの判定を上げない（農薬以外・全フィクスチャ）", () => {
  const rank = { 不可: 0, 判定不能: 1, 条件付き許可: 2, 許可: 3 } as const;
  for (const n of ALL) {
    for (const k of ["不可", "判定不能", "条件付き許可", "許可"] as const) {
      for (const crops of [undefined, "ミニトマトのアブラムシ", "プランターの土づくり"]) {
        const d = decideVerdict(null, setKind(fx(n), k), { crops });
        const after = d.verdict.verdict;
        if (k === "不可") assert.equal(after, "不可");
        else if (k === "判定不能") assert.ok(after === "判定不能" || after === "不可", `${n} ${k} ${after}`);
        else assert.ok(rank[after] <= rank[k], `${n} ${k} → ${after}`);
      }
    }
  }
});

test("ensureMaterialCautions: 6件を超えない。必須の観点は必ず残る", () => {
  const v = setCautions(fx("01"), ["a", "b", "c", "d", "e", "f"]);
  const out = ensureMaterialCautions({ ...v, product: { ...v.product, materialCategory: "農薬以外の資材", useIntent: "病害虫対策" } });
  const c = out.keyCautions ?? [];
  assert.equal(c.length, 6);
  assert.equal(c[0], NON_PESTICIDE_PEST_CAUTION);
  for (const t of MATERIAL_DILUTION_CAUTIONS) assert.ok(c.includes(t));
  // 既に満たしているAIの注意は、末尾にあっても残す
  const have = setCautions(fx("01"), ["a", "b", "c", "d", "e", "トレイの上で薄める"]);
  const out2 = ensureMaterialCautions(have);
  assert.ok((out2.keyCautions ?? []).some((t) => /トレ[イー]/.test(t)));
  assert.ok((out2.keyCautions ?? []).length <= 6);
  // 使用NG・判定不能には足さない
  assert.deepEqual(ensureMaterialCautions(setKind(fx("01"), "不可")).keyCautions, fx("01").keyCautions);
});

test("第7版の新しい住民向け文言に 許可/不可 を出さない", () => {
  const texts = [
    R_CLAIM, R_PENDING, PENDING_MATERIAL_NOTE, PENDING_SOIL_CAUTION, NON_PESTICIDE_PEST_CAUTION, MATERIAL_DILUTION_CAUTIONS, MATERIAL_SOLID_CAUTIONS,
    MATERIAL_CATEGORY_DEFS, MATERIAL_TYPE_DEFS, NON_PESTICIDE_RULES.map((r) => r.when),
  ];
  assert.equal(/(?<!使用)許可|不可(?![欠能])/.exec(JSON.stringify(texts)), null);
  // ルールの結果の理由文も
  for (const n of ALL) for (const crops of [undefined, "アブラムシ"]) {
    const r = ruleOutcome(null, fx(n), crops).reason ?? "";
    assert.equal(/許可|不可/.exec(r), null, r);
  }
});

test("農薬側は第6版と同じ: 登録情報のある製品の区分は農薬で、結果の判定は変わらない", () => {
  const f = loadFixture("22506");
  const d = decideVerdict(f.detail, f.verdict);
  assert.equal(d.verdict.product.materialCategory, "農薬");
  assert.equal(d.verdict.verdict, "条件付き許可");
  const f2 = loadFixture("21501");
  assert.equal(decideVerdict(f2.detail, f2.verdict).verdict.verdict, "不可");
});
