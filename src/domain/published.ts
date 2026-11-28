// 公開データ（public/data）の型と、画面側の検査: 配信データを信用せず、型が合わないものは表示しない
import type { PesticideDetail } from "./registration";
import { LABEL_WARNINGS, LEVELS, RISK_AXIS_KEYS, USAGE_LIST_KEYS, USAGE_TEXT_KEYS, VERDICT_KINDS, type Verdict, type VerdictKind } from "./verdict";

/** public/data/index.json の1行 */
export type IndexEntry = {
  id: string; // 登録番号 or "q-<hash>"（未登録品）
  query: string; // products.txt に書かれた名前
  name: string; // 正式な農薬の名称
  registrationNumber: string;
  pesticideType: string;
  verdict: VerdictKind;
  generatedAt: string; // ISO8601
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

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
export const ID_RE = /^(\d{1,6}|q-[0-9a-f]{10})$/;

export const isSafeId = (id: unknown): id is string => isStr(id) && ID_RE.test(id);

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

export function isIndexEntry(e: unknown): e is IndexEntry {
  return (
    isObj(e) && isSafeId(e.id) && isStr(e.name) && isStr(e.query) && isStr(e.pesticideType) &&
    isStr(e.registrationNumber) && isStr(e.generatedAt) && (VERDICT_KINDS as readonly string[]).includes(e.verdict as string)
  );
}

export function isVerdictFile(d: unknown): d is VerdictFile {
  if (!isObj(d) || !isSafeId(d.id) || !isStr(d.generatedAt) || !isObj(d.verdict)) return false;
  const v = d.verdict;
  const p = v.product, u = v.usage, sa = v.soilAssessment;
  if (!(VERDICT_KINDS as readonly string[]).includes(v.verdict as string) || !isStr(v.summary) || !isObj(p) || !isObj(u) || !isObj(sa)) return false;
  if (!isStr(p.name) || !isStrArr(p.activeIngredients) || !isStrArr(v.reasons) || !isStrArr(v.alternatives)) return false;
  if (v.keyCautions !== undefined && !isStrArr(v.keyCautions)) return false;
  for (const k of RISK_AXIS_KEYS) {
    const a = sa[k];
    if (!isObj(a) || !(LEVELS as readonly string[]).includes(a.level as string) || !isStr(a.detail)) return false;
  }
  for (const k of USAGE_TEXT_KEYS) {
    if (!isStr(u[k])) return false;
  }
  const lw = (sa.aquaticRiskOnSpill as Record<string, unknown>).labelWarning;
  if (lw !== undefined && !(LABEL_WARNINGS as readonly string[]).includes(lw as string)) return false;
  if (!USAGE_LIST_KEYS.every((k) => isStrArr(u[k])) || !Array.isArray(v.sources)) return false;
  if (d.detail !== null && d.detail !== undefined && !(isObj(d.detail) && isStr(d.detail.url))) return false;
  return true;
}
