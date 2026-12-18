// 出力ゲート: AI が出力した判定（信頼できない入力）を検査・無害化する。
import { isObj, isStr, isStrArr } from "../domain/guards";
import { maskPersonalDeep } from "../domain/personal";
import { cleanText, findNgWord, isSafeUrl } from "../domain/text";
import {
  RISK_AXIS_KEYS, isAgentKind, isAquaticNotice, isMaker, isQualityMark, normalizeControlClaim, isDilution, isDisclosure, isLabelWarning, isLevel, isMaterialCategory,
  isMaterialType, isOrigin, isPoisonStatus, isSeason, isUseIntent, isVerdictKind, SEASON_NOTE_MAX,
  type Assessment, type MaterialAssessment, type RiskAxisKey, type SeasonNote, type Verdict,
} from "../domain/verdict";
import { finalizeSeasons } from "../domain/season";

export type SanitizeMode = "generated" | "published";
export type SanitizeResult = { ok: true; verdict: Verdict } | { ok: false; reason: string };


/**
 * 農薬以外の資材の評価。無い・オブジェクトでなければ付けない（農薬には無い）。
 * 値が不正・欠落なら安全側の既定値にする（非公表・不明・確認できず。判定不能か条件付きOKになり、使用OKにはならない）
 */
function materialAssessmentOf(raw: unknown, t: (s: unknown, n: number) => string, mode: SanitizeMode): MaterialAssessment | undefined {
  if (!isObj(raw)) return undefined;
  return {
    materialType: isMaterialType(raw.materialType) ? raw.materialType : "その他",
    disclosure: isDisclosure(raw.disclosure) ? raw.disclosure : "非公表",
    origin: isOrigin(raw.origin) ? raw.origin : "その他・不明",
    dilution: isDilution(raw.dilution) ? raw.dilution : "不明",
    poisonous: isPoisonStatus(raw.poisonous) ? raw.poisonous : "不明",
    aquaticNotice: isAquaticNotice(raw.aquaticNotice) ? raw.aquaticNotice : "確認できず",
    controlClaim: normalizeControlClaim(raw.controlClaim),
    // 第10版の項目。生成直後は欠けたら安全側（確認できない・なし）、公開済みの古いデータは無いまま
    ...(isMaker(raw.maker) ? { maker: raw.maker } : mode === "generated" ? { maker: "確認できない" as const } : {}),
    ...(isQualityMark(raw.qualityMark) ? { qualityMark: raw.qualityMark } : mode === "generated" ? { qualityMark: "なし" as const } : {}),
    detail: t(raw.detail, 800),
  };
}

/** おすすめの時期。季節名が不正な項目は捨て、一言は整える。無い・配列でなければ undefined */
function seasonsOf(raw: unknown, t: (s: unknown, n: number) => string): SeasonNote[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list: SeasonNote[] = [];
  for (const x of raw) {
    if (isObj(x) && isSeason(x.season)) list.push({ season: x.season, note: t(x.note, SEASON_NOTE_MAX).replace(/\s+/g, " ") });
  }
  return list;
}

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
      // 有効成分による分け方。不正・欠落は、生成直後なら「化学剤」（厳しい側）、公開前の再検査なら付けない
      ...(isAgentKind(p.agentKind) ? { agentKind: p.agentKind } : mode === "generated" ? { agentKind: "化学剤" as const } : {}),
      // 資材の区分（最終的にはポリシーがコードで決め直す）。不正・欠落は付けない
      ...(isMaterialCategory(p.materialCategory) ? { materialCategory: p.materialCategory } : {}),
      // 使いたい目的。不正・欠落は、生成直後なら「読み取れない」、公開前の再検査なら付けない
      ...(isUseIntent(p.useIntent) ? { useIntent: p.useIntent } : mode === "generated" ? { useIntent: "読み取れない" as const } : {}),
      // 製品を特定できたか。不正・欠落は、生成直後なら false（厳しい側）、公開前の再検査なら付けない
      ...(typeof p.identified === "boolean" ? { identified: p.identified } : mode === "generated" ? { identified: false } : {}),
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
  const ma = materialAssessmentOf(v.materialAssessment, t, mode);
  if (ma) out.materialAssessment = ma;
  // おすすめの時期。生成直後は無ければ空、公開前の再検査は古いデータの形を変えない（使用NG・判定不能では空に）
  const seasons = seasonsOf(v.seasons, t) ?? (mode === "generated" ? [] : undefined);
  if (seasons) out.seasons = seasons;
  if (!out.summary || !out.product.name) return { ok: false, reason: "要旨または製品名が空です" };
  const ng = findNgWord(JSON.stringify(out), "output");
  if (ng) return { ok: false, reason: `出力に不適切な語句が含まれています（${ng}）` };
  // ラベルの水産動植物注意の区分。不正・欠落は、生成直後なら「確認できず」、公開前の再検査なら付けない
  if (isLabelWarning(aqRaw.labelWarning)) out.soilAssessment.aquaticRiskOnSpill.labelWarning = aqRaw.labelWarning;
  else if (mode === "generated") out.soilAssessment.aquaticRiskOnSpill.labelWarning = "確認できず";
  // 判定文に連絡先などの個人情報らしい文字列があれば伏せ字にする（リクエストの文面を引用した場合など）
  return { ok: true, verdict: finalizeSeasons(maskPersonalDeep(out)) };
}
