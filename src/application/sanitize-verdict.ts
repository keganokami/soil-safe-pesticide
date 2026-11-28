// 出力ゲート: AI が出力した判定（信頼できない入力）を検査・無害化する。
import { cleanText, findNgWord, isSafeUrl } from "../domain/text";
import {
  RISK_AXIS_KEYS, isLabelWarning, isLevel, isVerdictKind,
  type Assessment, type RiskAxisKey, type Verdict,
} from "../domain/verdict";

export type SanitizeMode = "generated" | "published";
export type SanitizeResult = { ok: true; verdict: Verdict } | { ok: false; reason: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

/**
 * 不合格なら { ok:false, reason }、合格なら長さ制限・URL除外済みの判定を返す。
 * mode: "generated"（生成直後）は欠けた値を補う。"published"（公開前の再検査）は古いデータの形を変えない
 * （keyCautions・labelWarning が無いものは無いまま）。
 */
export function sanitizeVerdict(raw: unknown, mode: SanitizeMode): SanitizeResult {
  if (!isObj(raw)) return { ok: false, reason: "判定が空です" };
  const v = raw;
  if (!isVerdictKind(v.verdict)) return { ok: false, reason: "判定区分が不正です" };
  const sa = isObj(v.soilAssessment) ? v.soilAssessment : {};
  for (const k of RISK_AXIS_KEYS) {
    const a = sa[k];
    if (!isObj(a) || !isLevel(a.level) || !isStr(a.detail)) return { ok: false, reason: `土壌評価(${k})が不正です` };
  }
  const p = isObj(v.product) ? v.product : {};
  const u = isObj(v.usage) ? v.usage : {};
  if (!isStr(v.summary) || !isStr(p.name) || !isStrArr(p.activeIngredients) || !isStrArr(v.reasons)) {
    return { ok: false, reason: "必須項目の型が不正です" };
  }
  const t = (s: unknown, n: number) => cleanText(s, n);
  const arr = (a: unknown, n: number, len: number): string[] => (isStrArr(a) ? a.map((s) => t(s, len)).filter(Boolean).slice(0, n) : []);

  const axis = (k: RiskAxisKey): Assessment => {
    const a = sa[k] as Record<string, unknown>;
    return { level: a.level as Assessment["level"], detail: t(a.detail, 800) };
  };
  const aqRaw = sa.aquaticRiskOnSpill as Record<string, unknown>;
  const out: Verdict = {
    verdict: v.verdict,
    summary: t(v.summary, 600),
    ...(mode === "generated" || v.keyCautions !== undefined ? { keyCautions: arr(v.keyCautions, 6, 120) } : {}),
    product: {
      name: t(p.name, 80),
      registrationNumber: t(p.registrationNumber, 10).replace(/\D/g, ""),
      registrant: t(p.registrant, 120),
      pesticideType: t(p.pesticideType, 120),
      activeIngredients: arr(p.activeIngredients, 10, 120),
      isRegisteredPesticide: p.isRegisteredPesticide === true,
    },
    soilAssessment: {
      persistence: axis("persistence"),
      mobility: axis("mobility"),
      soilOrganisms: axis("soilOrganisms"),
      aquaticRiskOnSpill: axis("aquaticRiskOnSpill"),
    },
    reasons: arr(v.reasons, 10, 400),
    usage: {
      targetCropsAndPests: t(u.targetCropsAndPests, 800),
      dilution: t(u.dilution, 300),
      amountForPlot: t(u.amountForPlot, 800),
      timing: t(u.timing, 300),
      maxApplications: t(u.maxApplications, 300),
      method: t(u.method, 800),
      soilProtectionTips: arr(u.soilProtectionTips, 8, 300),
      spillPrevention: arr(u.spillPrevention, 8, 300),
    },
    alternatives: arr(v.alternatives, 8, 300),
    sources: (Array.isArray(v.sources) ? (v.sources as unknown[]) : [])
      .filter((s): s is Record<string, unknown> => isObj(s) && isSafeUrl(s.url))
      .slice(0, 20)
      .map((s) => ({ title: t(s.title, 200), url: s.url as string })),
  };
  if (!out.summary || !out.product.name) return { ok: false, reason: "要旨または製品名が空です" };
  const ng = findNgWord(JSON.stringify(out), "output");
  if (ng) return { ok: false, reason: `出力に不適切な語句が含まれています（${ng}）` };
  // ラベルの水産動植物注意の区分。不正・欠落は、生成直後なら「確認できず」、公開前の再検査なら付けない
  if (isLabelWarning(aqRaw.labelWarning)) out.soilAssessment.aquaticRiskOnSpill.labelWarning = aqRaw.labelWarning;
  else if (mode === "generated") out.soilAssessment.aquaticRiskOnSpill.labelWarning = "確認できず";
  return { ok: true, verdict: out };
}
