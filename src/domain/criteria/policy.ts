// 決定的ルール（AIの判定より優先）。登録情報と AI の評価から機械的に決められるものだけ。
// 判定区分の決め方は text.ts の VERDICT_RULES と同じ順（categorical-ng → undeterminable → data-ng → permit → conditional）。
import { isPesticideSide } from "../display";
import { NON_SPRAY_FORMULATION_RE, formulationOf, isDilutedProduct, isReadyToUseSpray, type PesticideDetail } from "../registration";
import { EMPTY_USAGE, REQUIRED_AXIS_KEYS, isUsable, type Verdict, type VerdictKind } from "../verdict";
import { classifyMaterial, SPECIFIC_MATERIAL_RE } from "./material";
import {
  DILUTION_CAUTIONS, MATERIAL_DILUTION_CAUTIONS, MATERIAL_DILUTION_REASON, MATERIAL_SOLID_CAUTIONS, MATERIAL_SOLID_REASON,
  MATERIAL_CLAIM_UNKNOWN_REASON, MATERIAL_UNKNOWN_REASON, NON_PESTICIDE_PEST_CAUTION, PENDING_SOIL_CAUTION, R_CLAIM, R_PENDING, R_UNCLASSIFIED, R_UNREGISTERED_CLAIMED, type RuleId,
} from "./text";

export type RuleOutcome = { rule: RuleId; verdict: VerdictKind; reason: string | null };
export type Override = { from: VerdictKind; to: VerdictKind; rule: RuleId; reason: string };
export type Decision = { verdict: Verdict; override: Override | null };

export const AI_ORIGINAL_PREFIX = "（AIの当初の見立て）";
export const FUMIGANT_RE = /ダゾメット|クロルピクリン|ジクロロプロペン|D-D|カーバム|メタム|臭化メチル|ヨウ化メチル|メチルイソチオシアネート|くん蒸|燻蒸|土壌消毒/;
export const METALDEHYDE_RE = /メタアルデヒド/;
export { SPECIFIC_MATERIAL_RE };
export const LABEL_LEVEL = { 記載なし: "低", 影響: "中", 強い影響: "高" } as const;

/** ラベルの区分が分かれば、川への影響の level をそれに合わせる（成分値より優先） */
export function syncLabelLevel(v: Verdict): Verdict {
  const aq = v.soilAssessment.aquaticRiskOnSpill;
  const lw = aq.labelWarning;
  if (lw === undefined || !(lw in LABEL_LEVEL)) return v;
  const to = LABEL_LEVEL[lw as keyof typeof LABEL_LEVEL];
  if (aq.level === to) return v;
  return {
    ...v,
    soilAssessment: {
      ...v.soilAssessment,
      aquaticRiskOnSpill: { ...aq, level: to, detail: `${aq.detail}（ラベルの記載「${lw}」に合わせて区分を「${to}」にしています）` },
    },
  };
}

/** 低懸念の資材（化学剤以外）か。agentKind が無い古いデータは false */
export const isLowConcern = (v: Verdict): boolean => v.product.agentKind !== undefined && v.product.agentKind !== "化学剤";

/** 製品の種類だけで使用NGになる理由（無ければ null） */
export function categoricalNgReason(detail: PesticideDetail | null, v: Verdict): string | null {
  const b = detail?.basic ?? {};
  const kind = [b["用途"], b["農薬の種類"], b["剤型"], ...(detail?.ingredients ?? []).map((i) => i.name), ...v.product.activeIngredients, v.product.pesticideType]
    .filter(Boolean)
    .join(" ");
  if (/毒|劇/.test(b["製剤毒性"] ?? "")) return `製剤毒性が「${b["製剤毒性"]}」（毒物・劇物）のため。共用スペースでは普通物に限る基準です`;
  if (/除草/.test(`${b["用途"] ?? ""} ${b["農薬の種類"] ?? ""} ${v.product.pesticideType}`))
    return "除草剤のため。マンションの植栽に飛散・移行するおそれがあり、この基準では使いません";
  if (FUMIGANT_RE.test(kind)) return "土壌くん蒸剤・土壌消毒剤のため。区画外へガスが広がり、土の生き物も大きく損なうおそれがあります";
  if (METALDEHYDE_RE.test(kind))
    return "メタアルデヒドを含むナメクジ駆除剤のため。犬・猫が食べると中毒を起こすおそれがあります（リン酸第二鉄の製品を検討してください）";
  if (v.soilAssessment.aquaticRiskOnSpill.labelWarning === "強い影響")
    return "ラベルに「水産動植物に強い影響を及ぼすおそれ」とあるため。雨水が直接川へ流れる場所では使いません";
  return null;
}

/** 判定不能になる理由（必須3項目のうち2つ以上が不明。低懸念の資材は除く） */
export function undeterminableReason(v: Verdict): string | null {
  const unknown = REQUIRED_AXIS_KEYS.filter((k) => v.soilAssessment[k].level === "不明").length;
  if (unknown >= 2 && !isLowConcern(v)) return "必須の評価項目（川への影響・土壌移動性・土壌残留性）のうち2つ以上で、信頼できる情報が見つからないため";
  return null;
}

/** 評価の結果で使用NGになる理由。そのまま使えるスプレーは成分値だけでは使用NGにしない */
export function dataNgReason(detail: PesticideDetail | null, v: Verdict): string | null {
  if (isReadyToUseSpray(detail)) return null;
  const { aquaticRiskOnSpill: aq, mobility, persistence } = v.soilAssessment;
  if (aq.level === "高") return "川への影響が「高」のため。雨水が直接川へ流れる場所では使いません";
  if (aq.level === "中" && mobility.level === "高") return "川への影響が「中」で、土の中を移動しやすい（土壌移動性「高」）ため";
  if (aq.level === "中" && !NON_SPRAY_FORMULATION_RE.test(formulationOf(detail)))
    return "薄めて散布する製品で、川への影響が「中」のため（川への影響が「中」の製品は、粒剤・粉剤・ペースト・塗布剤など飛び散らない剤型に限る基準です）";
  if (persistence.level === "高" && mobility.level === "高") return "土に長く残り（土壌残留性「高」）、土の中を移動しやすい（土壌移動性「高」）ため";
  return null;
}

/** 使用OKにできない理由（無ければ null＝使用OK）。理由があれば条件付きOK */
export function permitBlocker(detail: PesticideDetail | null, v: Verdict): string | null {
  const sa = v.soilAssessment;
  const levels = [sa.persistence.level, sa.mobility.level, sa.soilOrganisms.level, sa.aquaticRiskOnSpill.level];
  const lw = sa.aquaticRiskOnSpill.labelWarning;
  const allRequiredLow = REQUIRED_AXIS_KEYS.every((k) => sa[k].level === "低");
  if (isReadyToUseSpray(detail) && levels.some((l) => l === "中" || l === "高"))
    return "そのまま使えるスプレーで、評価項目に「中」または「高」があるため、こぼれ対策を守ることを条件に条件付きOKとしています";
  if (allRequiredLow && sa.soilOrganisms.level !== "高") return null;
  if (isLowConcern(v) && sa.aquaticRiskOnSpill.level === "低" && !levels.includes("高") && lw !== "影響" && lw !== "強い影響") return null;
  if (allRequiredLow) return "ミミズなど土の生き物への影響が大きいという報告がある（参考項目「高」）ため、条件付きOKにしています";
  if (isLowConcern(v)) return "低懸念の資材ですが、川への影響が「低」と確認できない、または「高」の項目があるため、条件付きOKにしています";
  return "必須3項目（川への影響・土壌移動性・土壌残留性）がすべて「低」ではないため、条件付きOKにしています";
}

/** 農薬・特定防除資材の、ルールを上から順に当てはめた結果。v はラベル補正（syncLabelLevel）済みであること */
export function pesticideRuleOutcome(detail: PesticideDetail | null, v: Verdict): RuleOutcome {
  const cat = categoricalNgReason(detail, v);
  if (cat) return { rule: "categorical-ng", verdict: "不可", reason: cat };
  const und = undeterminableReason(v);
  if (und) return { rule: "undeterminable", verdict: "判定不能", reason: und };
  const data = dataNgReason(detail, v);
  if (data) return { rule: "data-ng", verdict: "不可", reason: data };
  const blocker = permitBlocker(detail, v);
  if (blocker) return { rule: "conditional", verdict: "条件付き許可", reason: blocker };
  return { rule: "permit", verdict: "許可", reason: null };
}

const ng = (reason: string): RuleOutcome => ({ rule: "categorical-ng", verdict: "不可", reason });

/** 農薬以外の資材の簡易基準（川・土の3軸は使わない。成分の公開状況・防除をうたっていないか・薄め方とこぼれの注意で決める） */
export function materialRuleOutcome(v: Verdict): RuleOutcome {
  const m = v.materialAssessment;
  if (m?.poisonous === "毒物・劇物に該当") return ng("毒物・劇物に当たる成分を含むため。住民が通る共用スペースでは使いません");
  if (m?.aquaticNotice === "強い注意あり") return ng("ラベルに水生生物への強い注意書きがあるため。雨水が直接川へ流れる場所では使いません");
  if (!m || m.disclosure === "非公表") return { rule: "undeterminable", verdict: "判定不能", reason: "成分がまったく公表されていないため" };
  const known = m.origin === "植物・食品由来" || m.origin === "肥料の登録・届出あり";
  if (known && m.dilution === "そのまま使う" && m.poisonous === "該当しない" && m.controlClaim === "うたっていない")
    return { rule: "permit", verdict: "許可", reason: null };
  const cond = (reason: string): RuleOutcome => ({ rule: "conditional", verdict: "条件付き許可", reason });
  // 防除をうたっていないことを確認できないときは、使用OKにしない
  if (m.controlClaim === "不明") return cond(MATERIAL_CLAIM_UNKNOWN_REASON);
  if (m.dilution === "粒・固形・粉") return cond(MATERIAL_SOLID_REASON);
  if (m.dilution === "薄めて使う") return cond(MATERIAL_DILUTION_REASON);
  return cond(MATERIAL_UNKNOWN_REASON);
}

/** 区分ごとにルールを振り分ける。crops は利用者の補足（使いたい作物・困っている虫や病気） */
export function ruleOutcome(detail: PesticideDetail | null, v: Verdict, crops?: string): RuleOutcome {
  const { category, useIntent, unclassified, claimedPesticide } = classifyMaterial(detail, v, crops);
  if (isPesticideSide(category)) return pesticideRuleOutcome(detail, v);
  if (category === "防除をうたう未登録品") return ng(claimedPesticide ? R_UNREGISTERED_CLAIMED : unclassified ? R_UNCLASSIFIED : R_CLAIM);
  if (category === "指定保留資材" && useIntent === "病害虫対策") return ng(R_PENDING);
  return materialRuleOutcome(v);
}

/** 薄めて使う製品を使用OK・条件付きOKにするときは、希釈作業の注意を必ず入れる */
export function ensureDilutionCaution(detail: PesticideDetail | null, v: Verdict): Verdict {
  if (isUsable(v.verdict) && isDilutedProduct(detail) && !isReadyToUseSpray(detail) && !(v.keyCautions ?? []).some((c) => /トレ[イー]/.test(c))) {
    return { ...v, keyCautions: [...(v.keyCautions ?? []).slice(0, 5), DILUTION_CAUTIONS[0]] };
  }
  return v;
}

function applyOverride(v: Verdict, o: Override): Verdict {
  const labelled = v.reasons.map((r) => (AI_ORIGINAL_PREFIX + r).slice(0, 400));
  const base = { ...v, verdict: o.to, reasons: [o.reason, ...labelled].slice(0, 10) };
  if (o.to === "不可") {
    return { ...base, summary: `判定基準により、この区画では使えません（使用NG）。${o.reason}。`, keyCautions: [o.reason.slice(0, 120)], usage: EMPTY_USAGE };
  }
  if (o.to === "判定不能") {
    return { ...base, summary: `判定基準により、判定不能としました。${o.reason}。`, keyCautions: [o.reason.slice(0, 120)], usage: EMPTY_USAGE };
  }
  return { ...base, summary: `判定基準により、条件付きOKとしています。${o.reason}。` };
}

const PEST_CAUTION_RE = /病害虫対策には使わない/;

type CautionNeed = { ok: (c: string) => boolean; text: string };
const lacksAll = (list: string[], n: CautionNeed) => !list.some(n.ok);

/** 使用OK・条件付きOKの農薬以外の資材で、必ず入れる観点（既にあるかは観点ごとに確かめ、無い観点は決まった文言を足す） */
function materialNeeds(dilution: string | undefined): CautionNeed[] {
  if (dilution === "薄めて使う") {
    return [
      { ok: (c) => /トレ[イー]/.test(c), text: MATERIAL_DILUTION_CAUTIONS[0] },
      { ok: (c) => /濃くしない/.test(c), text: MATERIAL_DILUTION_CAUTIONS[1] },
      { ok: (c) => /(側溝|雨水桝).*流さない|流さない.*(側溝|雨水桝)/.test(c), text: MATERIAL_DILUTION_CAUTIONS[1] },
    ];
  }
  if (dilution === "粒・固形・粉") {
    return [
      { ok: (c) => /混ぜ込|地表.*残さない/.test(c), text: MATERIAL_SOLID_CAUTIONS[0] },
      { ok: (c) => /大雨|雨の(直)?前|雨が降る前|降雨の前/.test(c), text: MATERIAL_SOLID_CAUTIONS[1] },
      { ok: (c) => /側溝|雨水桝/.test(c), text: MATERIAL_SOLID_CAUTIONS[1] },
    ];
  }
  return [];
}

/**
 * 農薬以外の資材を使用OK・条件付きOKにするときの「必ず守ること」。上限は6件。
 * 必須の観点（先頭の「病害虫対策には使わない」と、薄め方・粒固形の注意）は、AIの注意を削ってでも必ず残す。
 * 足すかどうかは、6件に収めた後の配列で判定する
 */
export function ensureMaterialCautions(v: Verdict): Verdict {
  if (!isUsable(v.verdict)) return v;
  const base = v.keyCautions ?? [];
  const category = v.product.materialCategory;
  const frontText =
    category === "指定保留資材"
      ? PENDING_SOIL_CAUTION
      : category === "農薬以外の資材" && v.product.useIntent === "病害虫対策"
        ? NON_PESTICIDE_PEST_CAUTION
        : null;
  const needs = materialNeeds(v.materialAssessment?.dilution);
  if (!frontText && needs.length === 0) return v;

  const missingTexts = (list: string[]) => [...new Set(needs.filter((n) => lacksAll(list, n)).map((n) => n.text))];
  const missingFront = (list: string[]) => frontText !== null && !list.some((c) => PEST_CAUTION_RE.test(c));
  const isProtected = (c: string) => (frontText !== null && PEST_CAUTION_RE.test(c)) || needs.some((n) => n.ok(c));

  const kept = [...base];
  while (kept.length + (missingFront(kept) ? 1 : 0) + missingTexts(kept).length > 6) {
    let drop = -1;
    for (let i = kept.length - 1; i >= 0; i--) {
      if (!isProtected(kept[i])) {
        drop = i;
        break;
      }
    }
    kept.splice(drop < 0 ? kept.length - 1 : drop, 1);
  }
  const front = missingFront(kept) && frontText ? [frontText] : [];
  const back = missingTexts(kept);
  // 「病害虫対策には使わない」は先頭に並べる（AI が書いたものも）
  const ordered = frontText !== null ? [...kept.filter((c) => PEST_CAUTION_RE.test(c)), ...kept.filter((c) => !PEST_CAUTION_RE.test(c))] : kept;
  const result = [...front, ...ordered, ...back];
  if (result.length === base.length && result.every((c, i) => c === base[i])) return v;
  return { ...v, keyCautions: result };
}

/** AI の判定にルールを当てはめる。コードは AI より厳しい区分にだけ直し、緩めることはしない */
export function decideVerdict(detail: PesticideDetail | null, ai: Verdict, ctx?: { crops?: string }): Decision {
  // 区分と目的はコードが決め直す（AIの申告は参考。決定はコードの値で上書きする）
  const { category, useIntent } = classifyMaterial(detail, ai, ctx?.crops);
  const pesticideSide = isPesticideSide(category);
  // ルールは AI の申告のまま（区分の理由を正しく選ぶため）に当てはめ、結果にはコードが決めた区分を入れる
  const aiSynced = pesticideSide ? syncLabelLevel(ai) : ai;
  const o = ruleOutcome(detail, aiSynced, ctx?.crops);
  const v0: Verdict = { ...aiSynced, product: { ...aiSynced.product, materialCategory: category, useIntent } };
  const k = v0.verdict;
  let to: VerdictKind | null = null;
  if (o.rule === "categorical-ng") {
    if (k !== "不可") to = "不可"; // 判定不能にも優先する
  } else if (k === "許可" || k === "条件付き許可") {
    if (o.rule === "undeterminable" || o.rule === "data-ng") to = o.verdict;
    else if (o.rule === "conditional" && k === "許可") to = "条件付き許可";
  }
  const override: Override | null = to ? { from: k, to, rule: o.rule, reason: o.reason ?? "" } : null;
  const v1 = override ? applyOverride(v0, override) : v0;
  if (!pesticideSide) return { verdict: ensureMaterialCautions(v1), override };
  // 農薬・特定防除資材には農薬以外の資材の評価を残さない（区分の記録を混ぜない）
  const { materialAssessment, ...rest } = ensureDilutionCaution(detail, v1);
  void materialAssessment;
  return { verdict: rest, override };
}
