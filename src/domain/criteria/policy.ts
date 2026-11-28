import { isReadyToUseSpray, type PesticideDetail } from "../registration";
import type { Verdict } from "../verdict";

// ── 決定的ルール（AIの判定より優先。登録情報から機械的に分かるものだけ） ──

const FUMIGANTS = /ダゾメット|クロルピクリン|ジクロロプロペン|D-D|カーバム|メタム|臭化メチル|ヨウ化メチル|メチルイソチオシアネート|くん蒸|燻蒸|土壌消毒/;

/** 登録情報と AI の評価から、基準上「不可」になる理由を返す（無ければ null） */
export function hardNgReason(detail: PesticideDetail | null, v: Verdict): string | null {
  const b = detail?.basic ?? {};
  const kind = [b["用途"], b["農薬の種類"], b["剤型"], ...(detail?.ingredients ?? []).map((i) => i.name), ...v.product.activeIngredients]
    .filter(Boolean)
    .join(" ");
  if (/毒|劇/.test(b["製剤毒性"] ?? "")) return `製剤毒性が「${b["製剤毒性"]}」（毒物・劇物）のため。共用スペースでは普通物に限る基準です`;
  if (/除草/.test(`${b["用途"] ?? ""} ${b["農薬の種類"] ?? ""} ${v.product.pesticideType}`))
    return "除草剤のため。マンションの植栽に飛散・移行するおそれがあり、この基準では使用しません";
  if (FUMIGANTS.test(kind)) return "土壌くん蒸剤・土壌消毒剤のため。区画外へガスが広がり、土の生き物も大きく損なうおそれがあります";
  const sa = v.soilAssessment;
  if (sa.aquaticRiskOnSpill.labelWarning === "強い影響")
    return "ラベルに「水産動植物に強い影響を及ぼすおそれ」とあるため。雨水が直接川へ流れる場所では使用しません";
  // そのまま使えるスプレーは、こぼれても流れ出る量が少ないため、成分値だけでは使用NGにしない
  if (isReadyToUseSpray(detail)) return null;
  if (sa.aquaticRiskOnSpill.level === "高") return "川への影響が「高」のため。雨水が直接川へ流れる場所では使用しません";
  if (sa.aquaticRiskOnSpill.level === "中" && sa.mobility.level === "高")
    return "川への影響が「中」で、土の中を移動しやすい（土壌移動性「高」）ため";
  if (sa.persistence.level === "高" && sa.mobility.level === "高")
    return "土に長く残り（土壌残留性「高」）、土の中を移動しやすい（土壌移動性「高」）ため";
  return null;
}

/** 決定的ルールに反する「許可」「条件付き許可」を「不可」に直す */
export function applyHardRules(detail: PesticideDetail | null, v: Verdict): { verdict: Verdict; overridden: string | null } {
  if (v.verdict !== "許可" && v.verdict !== "条件付き許可") return { verdict: v, overridden: null };
  const reason = hardNgReason(detail, v);
  if (!reason) {
    // 参考項目（土壌生物）が「高」なら、使用OKを条件付きOKに1段階下げる
    if (v.verdict === "許可" && v.soilAssessment.soilOrganisms.level === "高") {
      const why = "ミミズなど土の生き物への影響が大きいという報告がある（参考項目「高」）ため、条件付きOKにしています";
      return {
        overridden: why,
        verdict: { ...v, verdict: "条件付き許可", summary: `${v.summary}${why}。`, reasons: [why, ...v.reasons] },
      };
    }
    return { verdict: v, overridden: null };
  }
  return {
    overridden: reason,
    verdict: {
      ...v,
      verdict: "不可",
      summary: `判定基準により、この区画では使用できません。${reason}。`,
      keyCautions: [],
      reasons: [reason, ...v.reasons],
      usage: {
        targetCropsAndPests: "",
        dilution: "",
        amountForPlot: "",
        timing: "",
        maxApplications: "",
        method: "",
        soilProtectionTips: [],
        spillPrevention: [],
      },
    },
  };
}
