// 公開データ（public/data）の型と、画面側の検査: 配信データを信用せず、型が合わないものは表示しない
import { CRITERIA_VERSION } from "./criteria/version";
import { isObj, isPositiveInt, isStr, isStrArr } from "./guards";
import { keywordsOf } from "./keywords";
import { isPurpose, purposeOf, type Purpose } from "./purpose";
import { REGISTRATION_NUMBER_PATTERN, type PesticideDetail } from "./registration";
import { normalizeSeasons } from "./season";
import { cleanText } from "./text";
import {
  LABEL_WARNINGS, isAgentKind, isAquaticNotice, isControlClaim, isMaker, isQualityMark, isDilution, isDisclosure, isMaterialCategory, isMaterialType, isOrigin,
  isPoisonStatus, isSeason, isUseIntent, LEVELS, RISK_AXIS_KEYS, USAGE_LIST_KEYS, USAGE_TEXT_KEYS, VERDICT_KINDS, type MaterialCategory, type MaterialType, type SeasonNote, type Verdict, type VerdictKind } from "./verdict";

/** public/data/index.json の1行 */
export type IndexEntry = {
  id: string; // 登録番号 or "q-<hash>"（未登録品）
  query: string; // products.txt に書かれた名前
  name: string; // 正式な農薬の名称
  registrationNumber: string;
  pesticideType: string;
  verdict: VerdictKind;
  generatedAt: string; // ISO8601
  criteriaVersion?: number; // 判定に使った基準の版。古いデータには無い
  materialCategory?: MaterialCategory; // 資材の区分。古いデータには無い（農薬として扱う）
  materialType?: MaterialType; // 農薬以外の資材の種類。あるときだけ
  seasons?: SeasonNote[]; // おすすめの時期（季節と一言）。古いデータには無い
  keywords?: string[]; // 検索用の語（有効成分・作物・病害虫・資材の種類など）。古いデータには無い
  purposes?: Purpose[]; // 用途の区分（虫・病気など）。古いデータには無く、その場合は表示時に導く
};

/** public/data/verdicts/<id>.json */
export type VerdictFile = {
  id: string;
  query: string;
  generatedAt: string;
  model: string;
  /** 判定に使った基準の版（CRITERIA_VERSION）。古いデータには無い */
  criteriaVersion?: number;
  detail: PesticideDetail | null;
  verdict: Verdict;
};

export const ID_RE = new RegExp(`^(${REGISTRATION_NUMBER_PATTERN}|q-[0-9a-f]{10})$`);

export const isSafeId = (id: unknown): id is string => isStr(id) && ID_RE.test(id);

/** FAMICに登録の無い名前の id（クエリの SHA-1 の先頭10桁） */
export const unregisteredId = (sha1HexDigest: string): string => `q-${sha1HexDigest.slice(0, 10)}`;


export const criteriaVersionOf = (f: { criteriaVersion?: number }): number => f.criteriaVersion ?? 1;

/** 期限内かつ現行の判定基準で作られた判定か（そうなら作り直さない） */
export function isFreshVerdict(f: { generatedAt: string; criteriaVersion?: number }, nowMs: number, staleDays: number): boolean {
  return nowMs - Date.parse(f.generatedAt) < staleDays * 86400_000 && criteriaVersionOf(f) >= CRITERIA_VERSION;
}

/** index.json の1行を作る（判定ファイルから） */
export function toIndexEntry(
  id: string,
  data: { query: unknown; generatedAt: string; criteriaVersion?: number; detail?: PesticideDetail | null },
  v: Verdict,
): IndexEntry {
  const pesticideType = cleanText(data.detail?.basic?.["農薬の種類"] ?? v.product.pesticideType, 120);
  const detail = data.detail ?? null;
  const keywords = keywordsOf(detail, v).map((w) => cleanText(w, 40)).filter(Boolean);
  return {
    id,
    query: cleanText(data.query, 60),
    name: cleanText(data.detail?.name ?? v.product.name, 80),
    registrationNumber: cleanText(data.detail?.registrationNumber ?? v.product.registrationNumber, 10),
    pesticideType,
    verdict: v.verdict,
    generatedAt: data.generatedAt,
    criteriaVersion: criteriaVersionOf(data),
    ...(v.product.materialCategory ? { materialCategory: v.product.materialCategory } : {}),
    ...(v.materialAssessment ? { materialType: v.materialAssessment.materialType } : {}),
    ...(v.seasons ? { seasons: normalizeSeasons(v.seasons) } : {}),
    ...(keywords.length > 0 ? { keywords } : {}),
    purposes: purposeOf({ materialCategory: v.product.materialCategory, pesticideType, usage: detail?.basic?.["用途"] }),
  };
}

/** http/https 以外（javascript: など）のリンクは表示しない */
export function safeHref(u: unknown): string | null {
  if (!isStr(u) || u.length > 500) return null;
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const isSeasonNotes = (a: unknown): boolean => Array.isArray(a) && a.every((x) => isObj(x) && isSeason(x.season) && isStr(x.note));

export function isIndexEntry(e: unknown): e is IndexEntry {
  return (
    isObj(e) && isSafeId(e.id) && isStr(e.name) && isStr(e.query) && isStr(e.pesticideType) &&
    isStr(e.registrationNumber) && isStr(e.generatedAt) &&
    (e.criteriaVersion === undefined || isPositiveInt(e.criteriaVersion)) &&
    (e.materialCategory === undefined || isMaterialCategory(e.materialCategory)) &&
    (e.materialType === undefined || isMaterialType(e.materialType)) &&
    (e.seasons === undefined || isSeasonNotes(e.seasons)) &&
    (e.keywords === undefined || isStrArr(e.keywords)) &&
    (e.purposes === undefined || (Array.isArray(e.purposes) && e.purposes.every(isPurpose))) && (VERDICT_KINDS as readonly string[]).includes(e.verdict as string)
  );
}

export function isMaterialAssessment(m: unknown): boolean {
  return (
    isObj(m) && isMaterialType(m.materialType) && isDisclosure(m.disclosure) && isOrigin(m.origin) && isDilution(m.dilution) &&
    isPoisonStatus(m.poisonous) && isAquaticNotice(m.aquaticNotice) && isControlClaim(m.controlClaim) &&
    (m.maker === undefined || isMaker(m.maker)) && (m.qualityMark === undefined || isQualityMark(m.qualityMark)) && isStr(m.detail)
  );
}

export function isVerdictFile(d: unknown): d is VerdictFile {
  if (!isObj(d) || !isSafeId(d.id) || !isStr(d.generatedAt) || !isObj(d.verdict)) return false;
  const v = d.verdict;
  const p = v.product, u = v.usage, sa = v.soilAssessment;
  if (!(VERDICT_KINDS as readonly string[]).includes(v.verdict as string) || !isStr(v.summary) || !isObj(p) || !isObj(u) || !isObj(sa)) return false;
  if (!isStr(p.name) || !isStrArr(p.activeIngredients) || !isStrArr(v.reasons) || !isStrArr(v.alternatives)) return false;
  if (d.criteriaVersion !== undefined && !isPositiveInt(d.criteriaVersion)) return false;
  if (v.keyCautions !== undefined && !isStrArr(v.keyCautions)) return false;
  if (v.seasons !== undefined && !isSeasonNotes(v.seasons)) return false;
  for (const k of RISK_AXIS_KEYS) {
    const a = sa[k];
    if (!isObj(a) || !(LEVELS as readonly string[]).includes(a.level as string) || !isStr(a.detail)) return false;
  }
  for (const k of USAGE_TEXT_KEYS) {
    if (!isStr(u[k])) return false;
  }
  if (p.agentKind !== undefined && !isAgentKind(p.agentKind)) return false;
  if (p.materialCategory !== undefined && !isMaterialCategory(p.materialCategory)) return false;
  if (p.useIntent !== undefined && !isUseIntent(p.useIntent)) return false;
  if (p.identified !== undefined && typeof p.identified !== "boolean") return false;
  if (v.materialAssessment !== undefined && !isMaterialAssessment(v.materialAssessment)) return false;
  const lw = (sa.aquaticRiskOnSpill as Record<string, unknown>).labelWarning;
  if (lw !== undefined && !(LABEL_WARNINGS as readonly string[]).includes(lw as string)) return false;
  if (!USAGE_LIST_KEYS.every((k) => isStrArr(u[k])) || !Array.isArray(v.sources)) return false;
  if (d.detail !== null && d.detail !== undefined && !(isObj(d.detail) && isStr(d.detail.url))) return false;
  return true;
}
