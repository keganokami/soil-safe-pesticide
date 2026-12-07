import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyMaterial, resolveIntent } from "../../src/domain/criteria/material";
import { containsCastor, containsSlakedLime, decideVerdict, ensureMaterialCautions, materialRuleOutcome, ruleOutcome } from "../../src/domain/criteria/policy";
import {
  MATERIAL_DILUTION_CAUTIONS, MATERIAL_SOLID_CAUTIONS, NON_PESTICIDE_PEST_CAUTION, NON_PESTICIDE_RULES, PENDING_MATERIAL_NOTE, PENDING_SOIL_CAUTION,
  LIME_CAUTION, MATERIAL_CATEGORY_DEFS, MATERIAL_CLAIM_UNKNOWN_REASON, MATERIAL_ORIGIN_UNKNOWN_REASON, MATERIAL_TYPE_DEFS, MATERIAL_UNDISCLOSED_REASON, R_CASTOR, R_CLAIM, R_PENDING,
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
  assert.equal(cat(mk((v) => (v.product.name = "殺虫スプレー"), "農薬以外の資材")), "防除をうたう未登録品");
  assert.equal(cat(mk((v) => (v.product.pesticideType = "殺菌剤"), "農薬以外の資材")), "防除をうたう未登録品");
  assert.equal(cat(mk((v) => (v.materialAssessment = { ...fx("01").materialAssessment!, controlClaim: "殺虫・殺菌などをうたう" }), "農薬以外の資材")), "防除をうたう未登録品");
  // 第9版までの「うたっている」は、殺虫・殺菌などをうたうとして扱う（安全側）
  assert.equal(cat(mk((v) => (v.materialAssessment = { ...fx("01").materialAssessment!, controlClaim: "うたっている" as never }), "農薬以外の資材")), "防除をうたう未登録品");
  // 虫よけ・抗菌などは農薬以外の資材のまま（製品名にあっても未登録品にしない）
  for (const w of ["虫よけスプレー", "抗菌ミスト", "防カビ液", "忌避液", "病気予防の活力液"]) assert.equal(cat(mk((v) => (v.product.name = w), "農薬以外の資材")), "農薬以外の資材", w);
  for (const w of ["除草スプレー", "駆除剤", "退治スプレー", "殺ダニ液", "成長調整剤"]) assert.equal(cat(mk((v) => (v.product.name = w), "農薬以外の資材")), "防除をうたう未登録品", w);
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
  // 第8版: 成分が非公表・材料の評価なしは、有毒でないことを確かめられないため使用NG
  assert.deepEqual([m({ disclosure: "非公表" }).rule, m({ disclosure: "非公表" }).verdict, m({ disclosure: "非公表" }).reason], ["categorical-ng", "不可", MATERIAL_UNDISCLOSED_REASON]);
  assert.equal(materialRuleOutcome({ ...v, materialAssessment: undefined }).verdict, "不可");
  const ok = { origin: "植物・食品由来", dilution: "そのまま使う", poisonous: "該当しない" } as const;
  assert.equal(m(ok).verdict, "許可");
  assert.equal(m({ ...ok, origin: "肥料の登録・届出あり" }).verdict, "許可");
  // 第8版: 毒性が不明でも、有毒と分かっていなければ使用OK（上限を撤廃）。ただし由来が不明（国内の肥料の登録・届出も無い）なら使用NG
  assert.deepEqual([m({ ...ok, origin: "その他・不明" }).verdict, m({ ...ok, origin: "その他・不明" }).reason], ["不可", MATERIAL_ORIGIN_UNKNOWN_REASON]);
  assert.equal(m({ ...ok, poisonous: "不明" }).verdict, "許可");
  // 防除をうたっていないか確かめられないものは、農薬登録の無い防除資材のおそれがあるため使用NG
  assert.deepEqual([m({ ...ok, controlClaim: "不明" }).verdict, m({ ...ok, controlClaim: "不明" }).reason], ["不可", MATERIAL_CLAIM_UNKNOWN_REASON]);
  assert.equal(m({ ...ok, disclosure: "主な成分のみ公表" }).verdict, "許可");
  // 粒・固形・粉、薄めて使う、不明も使用OK（使い方は「必ず守ること」で示す）
  for (const origin of ["植物・食品由来", "肥料の登録・届出あり"] as const) {
    assert.equal(m({ origin, dilution: "粒・固形・粉", poisonous: "該当しない" }).verdict, "許可");
  }
  assert.equal(m({ origin: "その他・不明", dilution: "粒・固形・粉", poisonous: "該当しない" }).verdict, "不可");
  assert.equal(m({ dilution: "薄めて使う" }).verdict, "許可");
  assert.equal(m({ dilution: "不明" }).verdict, "許可");
});

test("フィクスチャの区分とルール", () => {
  const want: Record<string, [string, string]> = {
    "01": ["農薬以外の資材", "許可"],
    "02": ["農薬以外の資材", "許可"],
    "03": ["農薬以外の資材", "許可"],
    "04": ["防除をうたう未登録品", "不可"],
    "05": ["指定保留資材", "許可"],
    "06": ["農薬以外の資材", "不可"],
    "07": ["農薬以外の資材", "許可"],
  };
  for (const n of ALL) {
    const v = fx(n);
    assert.equal(classifyMaterial(null, v).category, want[n][0], n);
    // 目的が土づくりのリクエストのとき
    assert.equal(ruleOutcome(null, v, "プランターの土づくり").verdict, want[n][1], n);
  }
});

test("decideVerdict: 活力液は使用OKのまま（上げも下げもしない）で、希釈の注意が2つ入る", () => {
  const d = decideVerdict(null, setCautions(setKind(fx("01"), "許可"), ["ラベルの量を守る"]));
  assert.equal(d.verdict.verdict, "許可");
  assert.equal(d.override, null);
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
  v.materialAssessment!.controlClaim = "殺虫・殺菌などをうたう";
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
  assert.equal(soil.verdict.verdict, "許可");
  assert.equal(soil.verdict.keyCautions?.[0], PENDING_SOIL_CAUTION);
  const none = decideVerdict(null, base);
  assert.equal(none.verdict.verdict, "許可");
  assert.equal(none.verdict.keyCautions?.[0], PENDING_SOIL_CAUTION);
  // AIが病害虫対策と読み取ったときも使用NG
  assert.equal(decideVerdict(null, setCategory(base, undefined, "病害虫対策")).verdict.verdict, "不可");
});

test("decideVerdict: 成分非公表の活力剤は使用NG。AIが使用OK・判定不能でも直す", () => {
  assert.equal(decideVerdict(null, fx("06")).verdict.verdict, "不可");
  const d = decideVerdict(null, setKind(fx("06"), "許可"));
  assert.equal(d.verdict.verdict, "不可");
  assert.equal(d.override?.rule, "categorical-ng");
  assert.equal(decideVerdict(null, setKind(fx("06"), "判定不能")).verdict.verdict, "不可");
});

test("decideVerdict: 粒状の肥料は使用OK、固形の注意が必ず入る", () => {
  const d = decideVerdict(null, setCautions(setKind(fx("07"), "許可"), ["規定の量を守る"]));
  assert.equal(d.verdict.verdict, "許可");
  assert.equal(d.override, null);
  const c = d.verdict.keyCautions ?? [];
  for (const t of MATERIAL_SOLID_CAUTIONS) assert.ok(c.includes(t), t);
  assert.ok(!c.some((t) => /トレ[イー]/.test(t)), "液体の希釈の注意は薄めて使うときだけ");
});

test("decideVerdict: 活力剤などを病害虫対策に使いたいリクエストは使用NGにしないが、先頭に注意を入れる", () => {
  const d = decideVerdict(null, setKind(fx("01"), "許可"), { crops: "ミニトマトのアブラムシ" });
  assert.equal(d.verdict.verdict, "許可");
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

test("第7・8版の新しい住民向け文言に 許可/不可 を出さない", () => {
  const texts = [
    R_CLAIM, R_PENDING, PENDING_MATERIAL_NOTE, PENDING_SOIL_CAUTION, NON_PESTICIDE_PEST_CAUTION, MATERIAL_DILUTION_CAUTIONS, MATERIAL_SOLID_CAUTIONS,
    R_CASTOR, LIME_CAUTION, MATERIAL_CLAIM_UNKNOWN_REASON, MATERIAL_UNDISCLOSED_REASON, MATERIAL_CATEGORY_DEFS, MATERIAL_TYPE_DEFS, NON_PESTICIDE_RULES.map((r) => r.when),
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

// ── 第8版: 実在し有毒でなければ使用OK、使い方を明示 ──

const withName = (v: Verdict, name: string, ingredients?: string[]): Verdict => {
  const c = clone(v);
  c.product.name = name;
  if (ingredients) c.product.activeIngredients = ingredients;
  return c;
};

test("第8版: ひまし油かす（トウゴマ）を含むものは使用NG。AIが使用OKでも直す", () => {
  const cases = [
    withName(fx("07"), "ひまし油かす入り有機肥料"),
    withName(fx("07"), "有機肥料", ["トウゴマ油かす"]),
    withName(fx("07"), "有機肥料", ["castor meal"]),
    withName(fx("07"), "有機肥料", ["蓖麻粕"]),
    (() => { const c = clone(fx("07")); c.product.pesticideType = "ヒマシ油"; return c; })(),
  ];
  for (const v of cases) {
    const o = materialRuleOutcome(v);
    assert.deepEqual([o.rule, o.verdict, o.reason], ["categorical-ng", "不可", R_CASTOR]);
    const d = decideVerdict(null, setKind(v, "許可"));
    assert.equal(d.verdict.verdict, "不可");
    assert.equal(d.override?.reason, R_CASTOR);
  }
  // 成分が非公表でも、ひまし油かすなら理由はひまし油かす
  assert.equal(materialRuleOutcome(setMaterial(withName(fx("07"), "ひまし油かす"), { disclosure: "非公表" })).reason, R_CASTOR);
});

test("第8版: 消石灰は使用OKで、保護メガネの注意が必ず入る（6件上限でも残る）", () => {
  for (const [name, ing] of [["消石灰", undefined], ["苦土入り石灰肥料", ["水酸化カルシウム"]], ["生石灰", undefined]] as const) {
    const v = setCautions(setKind(withName(fx("07"), name, ing ? [...ing] : undefined), "許可"), ["a", "b", "c", "d", "e", "f"]);
    const d = decideVerdict(null, v);
    assert.equal(d.verdict.verdict, "許可", name);
    const c = d.verdict.keyCautions ?? [];
    assert.ok(c.includes(LIME_CAUTION), name);
    assert.ok(c.some((t) => /混ぜ込|地表.*残さない/.test(t)), "粒・固形の注意も残る");
    assert.ok(c.length <= 6);
  }
  // 液体（薄めて使う）でも入る。AIが既に保護メガネを書いていれば重ねて足さない
  const liquid = decideVerdict(null, setKind(withName(fx("01"), "水酸化カルシウム液"), "許可")).verdict.keyCautions ?? [];
  assert.ok(liquid.includes(LIME_CAUTION) && liquid.some((t) => /トレ[イー]/.test(t)) && liquid.length <= 6);
  const had = decideVerdict(null, setCautions(setKind(withName(fx("07"), "消石灰"), "許可"), ["ゴーグルを着ける"])).verdict.keyCautions ?? [];
  assert.ok(!had.includes(LIME_CAUTION));
  // 苦土石灰・かき殻石灰・有機石灰は対象外
  for (const name of ["苦土石灰", "かき殻石灰", "有機石灰"]) {
    const c = decideVerdict(null, setKind(withName(fx("07"), name), "許可")).verdict.keyCautions ?? [];
    assert.ok(!c.includes(LIME_CAUTION), name);
  }
});

test("第8版: 薄めて使う・粒固形は使用OKで、必須の注意が入る。非公表・防除不明は使用NG", () => {
  const liq = decideVerdict(null, setKind(setMaterial(fx("01"), { dilution: "薄めて使う", origin: "肥料の登録・届出あり" }), "許可"));
  assert.equal(liq.verdict.verdict, "許可");
  for (const t of MATERIAL_DILUTION_CAUTIONS) assert.ok((liq.verdict.keyCautions ?? []).includes(t));
  const solid = decideVerdict(null, setCautions(setKind(setMaterial(fx("07"), { dilution: "粒・固形・粉" }), "許可"), ["規定の量を守る"]));
  assert.equal(solid.verdict.verdict, "許可");
  for (const t of MATERIAL_SOLID_CAUTIONS) assert.ok((solid.verdict.keyCautions ?? []).includes(t));
  assert.ok(MATERIAL_SOLID_CAUTIONS[0].includes("犬や猫が掘り返して食べる"));
  assert.equal(decideVerdict(null, setKind(setMaterial(fx("01"), { disclosure: "非公表" }), "許可")).verdict.verdict, "不可");
  const unk = decideVerdict(null, setKind(setMaterial(fx("01"), { controlClaim: "不明" }), "許可"));
  assert.equal(unk.verdict.verdict, "不可");
  assert.equal(unk.override?.reason, MATERIAL_CLAIM_UNKNOWN_REASON);
  // AIが条件付きOKなら、使用OKに上げない
  assert.equal(decideVerdict(null, setKind(fx("07"), "条件付き許可")).verdict.verdict, "条件付き許可");
});

test("ひまし油かす・消石灰の「含まない」という記載では、使用NGや石灰の注意にしない（HB-101 の誤判定の再発防止）", () => {
  const base = fx("01");
  const neg = {
    ...base,
    product: { ...base.product, activeIngredients: ["スギ抽出液 ヒノキ抽出液（濃度は非公表） ひまし油かす（トウゴマ）：含まない 消石灰・生石灰：含まない"] },
    materialAssessment: { ...base.materialAssessment!, detail: "ひまし油かすは含まれていません。消石灰も使用していない。" },
  };
  assert.equal(containsCastor(neg), false);
  assert.equal(containsSlakedLime(neg), false);
  assert.notEqual(materialRuleOutcome(neg).reason, R_CASTOR);
  // 含む場合は、否定の語が別の語句にあっても検出する
  const pos = { ...neg, product: { ...neg.product, activeIngredients: ["ひまし油かす", "毒物・劇物は含まない"] } };
  assert.equal(containsCastor(pos), true);
  assert.equal(materialRuleOutcome(pos).reason, R_CASTOR);
});

test("評価の詳細の文章では、ひまし油かすを判定しない（「含まれず」「記載は確認されませんでした」などの誤検出を防ぐ）", () => {
  for (const detail of ["ひまし油かすを含むという記載は確認されませんでした", "毒物・劇物にあたる成分やひまし油かすは原料に含まれず", "ひまし油かすを含む製品は使用NG", "原料に蓖麻粕を含む"]) {
    const c = clone(fx("07"));
    c.materialAssessment!.detail = detail;
    assert.equal(containsCastor(c), false, detail);
  }
  assert.equal(containsCastor(withName(fx("07"), "有機肥料", ["油かす", "ひまし油かすは含まれず"])), false);
});
