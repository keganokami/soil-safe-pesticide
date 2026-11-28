// 決定的ルール（AIの判定より優先）。登録情報と AI の評価から機械的に決められるものだけ。
// 判定区分の決め方は text.ts の VERDICT_RULES と同じ順（categorical-ng → undeterminable → data-ng → permit → conditional）。
import { NON_SPRAY_FORMULATION_RE, formulationOf, isDilutedProduct, isReadyToUseSpray, type PesticideDetail } from "../registration";
import { EMPTY_USAGE, REQUIRED_AXIS_KEYS, isUsable, type Verdict, type VerdictKind } from "../verdict";
import { DILUTION_CAUTIONS, type RuleId } from "./text";

export type RuleOutcome = { rule: RuleId; verdict: VerdictKind; reason: string | null };
export type Override = { from: VerdictKind; to: VerdictKind; rule: RuleId; reason: string };
export type Decision = { verdict: Verdict; override: Override | null };

export const AI_ORIGINAL_PREFIX = "（AIの当初の見立て）";
export const FUMIGANT_RE = /ダゾメット|クロルピクリン|ジクロロプロペン|D-D|カーバム|メタム|臭化メチル|ヨウ化メチル|メチルイソチオシアネート|くん蒸|燻蒸|土壌消毒/;
export const METALDEHYDE_RE = /メタアルデヒド/;
export const SPECIFIC_MATERIAL_RE = /食酢|重曹|炭酸水素ナトリウム|次亜塩素酸水|エチレン|天敵/;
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
  if (!detail && !v.product.isRegisteredPesticide && !SPECIFIC_MATERIAL_RE.test([v.product.name, v.product.pesticideType, ...v.product.activeIngredients].join(" ")))
    return "農薬登録が無い製品のため（この基準では、農薬登録のある製品か特定防除資材に限ります）";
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

/** ルールを上から順に当てはめた結果。v はラベル補正（syncLabelLevel）済みであること */
export function ruleOutcome(detail: PesticideDetail | null, v: Verdict): RuleOutcome {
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

/** AI の判定にルールを当てはめる。コードは AI より厳しい区分にだけ直し、緩めることはしない */
export function decideVerdict(detail: PesticideDetail | null, ai: Verdict): Decision {
  const v0 = syncLabelLevel(ai);
  const o = ruleOutcome(detail, v0);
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
  return { verdict: ensureDilutionCaution(detail, v1), override };
}
