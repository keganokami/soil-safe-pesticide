import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_ORIGINAL_PREFIX, decideVerdict, ruleOutcome, syncLabelLevel } from "../../src/domain/criteria/policy";
import { DILUTION_CAUTIONS, MATERIAL_UNDISCLOSED_REASON, R_PENDING } from "../../src/domain/criteria/text";
import { EMPTY_USAGE, type AgentKind, type Verdict } from "../../src/domain/verdict";
import { clone, loadFixture, makeDetail, setAgentKind, setCautions, setKind, setLabelWarning, setLevel } from "../helpers";

const AGENT: Record<string, AgentKind> = {
  "21501": "化学剤", "22506": "化学剤", "22801": "物理的に作用する剤", "23478": "化学剤",
  "24181": "物理的に作用する剤", "24213": "化学剤", "4962": "化学剤",
};
const fx = (id: string) => {
  const f = loadFixture(id);
  return { detail: f.detail, v: setAgentKind(f.verdict, AGENT[id]) };
};

const TABLE: [string, string, string, string | null][] = [
  ["21501", "data-ng", "不可", null],
  ["22506", "conditional", "条件付き許可", null],
  ["22801", "permit", "条件付き許可", null],
  ["23478", "categorical-ng", "不可", null],
  ["24181", "conditional", "条件付き許可", null],
  ["24213", "data-ng", "不可", null],
  ["4962", "data-ng", "不可", null],
];

test("the 7 products under v6", () => {
  for (const [id, rule, final, override] of TABLE) {
    const { detail, v } = fx(id);
    const d = decideVerdict(detail, v);
    assert.equal(ruleOutcome(detail, syncLabelLevel(v)).rule, rule, `${id} rule`);
    assert.equal(d.verdict.verdict, final, `${id} final`);
    assert.equal(d.override, override, `${id} override`);
  }
  // 22801 is not upgraded and keeps its cautions (already mentions the tray)
  const { detail, v } = fx("22801");
  assert.deepEqual(decideVerdict(detail, v).verdict.keyCautions, v.keyCautions);
});

test("1: 22506 AI 許可 → 条件付き許可 with RTU reason", () => {
  const { detail, v } = fx("22506");
  const d = decideVerdict(detail, setKind(v, "許可"));
  assert.equal(d.verdict.verdict, "条件付き許可");
  assert.equal(d.override?.rule, "conditional");
  assert.ok(d.verdict.reasons[0].includes("そのまま使えるスプレー"));
  assert.ok(d.verdict.reasons[1].startsWith(AI_ORIGINAL_PREFIX));
});

test("2: AI 不可 is never upgraded", () => {
  const { detail, v } = fx("22506");
  assert.equal(decideVerdict(detail, setKind(v, "不可")).verdict.verdict, "不可");
});

test("3: label 強い影響 → aq 高, categorical NG", () => {
  const { detail, v } = fx("22506");
  const d = decideVerdict(detail, setLabelWarning(v, "強い影響"));
  assert.equal(d.verdict.verdict, "不可");
  assert.equal(d.override?.rule, "categorical-ng");
  assert.equal(d.verdict.soilAssessment.aquaticRiskOnSpill.level, "高");
});

test("4: RTU with unknown label and aq 高 stays 条件付き許可", () => {
  const { detail, v } = fx("22506");
  const w = setLevel(setLabelWarning(v, "確認できず"), "aquaticRiskOnSpill", "高");
  const d = decideVerdict(detail, w);
  assert.equal(d.verdict.verdict, "条件付き許可");
  assert.equal(ruleOutcome(detail, w).rule, "conditional");
});

test("5: low-concern 24181 with aq 低 and AI 許可 stays 許可", () => {
  const { detail, v } = fx("24181");
  const w = setKind(setLevel(setLabelWarning(v, "記載なし"), "aquaticRiskOnSpill", "低"), "許可");
  // 24181 is a ready-to-use spray; any 中/高 would make it conditional, so clear them
  for (const k of ["persistence", "mobility", "soilOrganisms"] as const) w.soilAssessment[k].level = "不明";
  const d = decideVerdict(detail, w);
  assert.equal(ruleOutcome(detail, w).rule, "permit");
  assert.equal(d.verdict.verdict, "許可");
  assert.equal(d.override, null);
});

test("6: 24181 without agentKind and AI 許可 → 判定不能", () => {
  const { detail, v } = fx("24181");
  const w = setKind(setAgentKind(v, undefined), "許可");
  const d = decideVerdict(detail, w);
  assert.equal(ruleOutcome(detail, w).rule, "undeterminable");
  assert.equal(d.verdict.verdict, "判定不能");
  assert.deepEqual(d.verdict.usage, EMPTY_USAGE);
  assert.equal(d.verdict.keyCautions?.length, 1);
});

test("7: 22801 with AI 許可 stays 許可", () => {
  const { detail, v } = fx("22801");
  assert.equal(decideVerdict(detail, setKind(v, "許可")).verdict.verdict, "許可");
});

test("8: dilution caution is appended when missing", () => {
  const { detail, v } = fx("22801");
  const w = setCautions(setKind(v, "許可"), ["ラベルを守る", "掲示する"]);
  const kc = decideVerdict(detail, w).verdict.keyCautions ?? [];
  assert.equal(kc[kc.length - 1], DILUTION_CAUTIONS[0]);
  assert.ok(kc.length <= 6);
  const full = setCautions(w, ["a", "b", "c", "d", "e", "f"]);
  assert.ok((decideVerdict(detail, full).verdict.keyCautions ?? []).length <= 6);
});

test("9: 22801 with label 影響 → aq 中, data NG for a spray formulation", () => {
  const { detail, v } = fx("22801");
  const d = decideVerdict(detail, setKind(setLabelWarning(v, "影響"), "許可"));
  assert.equal(d.verdict.soilAssessment.aquaticRiskOnSpill.level, "中");
  assert.equal(d.override?.rule, "data-ng");
  assert.equal(d.verdict.verdict, "不可");
});

test("10: 22801 as 化学剤 → undeterminable", () => {
  const { detail, v } = fx("22801");
  const d = decideVerdict(detail, setAgentKind(v, "化学剤"));
  assert.equal(d.verdict.verdict, "判定不能");
});

test("11, 12: 23478 categorical beats everything", () => {
  const { detail, v } = fx("23478");
  assert.equal(decideVerdict(detail, setKind(v, "判定不能")).verdict.verdict, "不可");
  const d = decideVerdict(detail, setKind(v, "許可"));
  assert.equal(d.verdict.verdict, "不可");
  assert.ok(d.verdict.reasons[0].includes("劇"));
});

test("13, 14: 21501 data NG applies to usable verdicts only", () => {
  const { detail, v } = fx("21501");
  assert.equal(decideVerdict(detail, setKind(v, "条件付き許可")).verdict.verdict, "不可");
  assert.equal(decideVerdict(detail, setKind(v, "判定不能")).verdict.verdict, "判定不能");
});

test("15: 4962 with label 記載なし → aq 低 → permit", () => {
  const { detail, v } = fx("4962");
  const w = setKind(setLabelWarning(v, "記載なし"), "許可");
  const d = decideVerdict(detail, w);
  assert.equal(d.verdict.soilAssessment.aquaticRiskOnSpill.level, "低");
  assert.equal(ruleOutcome(detail, syncLabelLevel(w)).rule, "permit");
  assert.equal(d.verdict.verdict, "許可");
});

const synth = (over: (v: Verdict) => void, verdict: Verdict["verdict"] = "条件付き許可") => {
  const v = clone(loadFixture("22801").verdict);
  v.verdict = verdict;
  for (const k of ["persistence", "mobility", "soilOrganisms", "aquaticRiskOnSpill"] as const) v.soilAssessment[k].level = "低";
  v.product.agentKind = "化学剤";
  over(v);
  return v;
};

test("16, 17: unregistered products", () => {
  const v = synth((x) => {
    x.product.isRegisteredPesticide = false;
    x.product.name = "虫よけハーブスプレー";
    x.product.activeIngredients = [];
    x.product.pesticideType = "忌避剤";
  });
  const d = decideVerdict(null, v);
  assert.equal(d.verdict.verdict, "不可");
  assert.ok(d.override?.reason.includes("農薬登録が無い"));
  const vinegar = synth((x) => {
    x.product.isRegisteredPesticide = false;
    x.product.name = "食酢";
    x.product.activeIngredients = ["食酢（酢酸4%）"];
    x.product.pesticideType = "特定防除資材";
  });
  assert.notEqual(ruleOutcome(null, vinegar).rule, "categorical-ng");
});

test("18, 19: metaldehyde and herbicide", () => {
  const m = decideVerdict(makeDetail({ basic: { 農薬の種類: "メタアルデヒド粒剤" } }), synth(() => {}));
  assert.equal(m.verdict.verdict, "不可");
  const h = decideVerdict(makeDetail({ basic: { 用途: "除草剤" } }), synth(() => {}));
  assert.equal(h.verdict.verdict, "不可");
});

test("20, 21: aq 中 on spray formulation vs granule", () => {
  const w = synth((x) => {
    x.soilAssessment.aquaticRiskOnSpill.level = "中";
  });
  const spray = makeDetail({ basic: { 剤型: "水和剤" }, rows: [{ 希釈倍数: "1000倍", 使用方法: "散布" }] });
  assert.equal(decideVerdict(spray, w).verdict.verdict, "不可");
  const granule = makeDetail({ basic: { 剤型: "粒剤" }, rows: [{ 希釈倍数: "", 使用方法: "散布" }] });
  const d = decideVerdict(granule, w);
  assert.equal(ruleOutcome(granule, w).rule, "conditional");
  assert.equal(d.verdict.verdict, "条件付き許可");
});

test("22: 毒 beats 判定不能", () => {
  const w = synth((x) => {
    x.soilAssessment.mobility.level = "不明";
    x.soilAssessment.persistence.level = "不明";
  }, "判定不能");
  assert.equal(decideVerdict(makeDetail({ basic: { 製剤毒性: "毒物" } }), w).verdict.verdict, "不可");
});

test("23: policy reasons use resident wording", () => {
  const reasons: string[] = [];
  for (const [id] of TABLE) {
    const { detail, v } = fx(id);
    for (const k of ["許可", "条件付き許可"] as const) {
      const d = decideVerdict(detail, setKind(v, k));
      if (d.override) reasons.push(d.override.reason);
      const o = ruleOutcome(detail, syncLabelLevel(v));
      if (o.reason) reasons.push(o.reason);
    }
  }
  assert.ok(reasons.length > 0);
  for (const r of reasons) assert.ok(!/許可|不可/.test(r), r);
});

test("specific materials are recognised by ingredient/type only, not by product name", () => {
  const mk = (name: string, type: string, ings: string[]) =>
    synth((x) => {
      x.product.isRegisteredPesticide = false;
      x.product.name = name;
      x.product.pesticideType = type;
      x.product.activeIngredients = ings;
    });
  // name alone does not make it a specific material
  assert.equal(ruleOutcome(null, mk("食酢入り虫よけ", "忌避剤", [])).rule, "categorical-ng");
  assert.equal(ruleOutcome(null, mk("重曹スプレー", "雑貨", [])).rule, "categorical-ng");
  // ingredient / type does
  for (const ing of ["穀物酢", "醸造酢", "米酢", "重曹", "炭酸水素ナトリウム", "次亜塩素酸水"]) {
    assert.notEqual(ruleOutcome(null, mk("調味料のような名前", "特定防除資材", [ing])).rule, "categorical-ng", ing);
  }
  assert.notEqual(ruleOutcome(null, mk("なにか", "天敵", [])).rule, "categorical-ng");
  // 木酢液は特定防除資材ではない（「酢酸を含む」と書かれても除外しない）。第7版では、病害虫の目的が無ければ使用NGにはならない
  const moku = mk("木酢液", "雑貨", ["酢酸を含む"]);
  assert.notEqual(ruleOutcome(null, moku).reason, R_PENDING);
  assert.equal(ruleOutcome(null, moku, "ミニトマトのアブラムシ").reason, R_PENDING);
  const soil = ruleOutcome(null, moku, "プランターの土づくり");
  assert.equal(soil.verdict, "不可"); // 農薬以外の評価が無く、有毒でないことを確かめられないため使用NG（第8版）
  assert.equal(soil.reason, MATERIAL_UNDISCLOSED_REASON);
});
