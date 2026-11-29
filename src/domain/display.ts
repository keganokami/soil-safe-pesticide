import { CRITERIA_VERSION } from "./criteria/version";
import { criteriaVersionOf, type IndexEntry } from "./published";
import { isUsable, type MaterialCategory, type MaterialType, type Verdict, type VerdictKind } from "./verdict";

/** 住民向けの判定区分の呼び方（JSONの値は 許可／条件付き許可／不可／判定不能 のまま） */
export const VERDICT_LABEL: Record<VerdictKind, string> = {
  許可: "使用OK",
  条件付き許可: "条件付きOK",
  不可: "使用NG",
  判定不能: "判定不能",
};

/** 注意点の見出し。使えない製品では「使わないでください」 */
export const cautionsHeading = (k: VerdictKind): string => (isUsable(k) ? "使う前に必ず守ること" : "この区画では使わないでください");

/** 古い判定基準で作られた判定か（古いデータは criteriaVersion が無く、第1版として扱う） */
export const isStaleCriteria = (f: { criteriaVersion?: number }): boolean => criteriaVersionOf(f) < CRITERIA_VERSION;

/** AIの文章に残った内部の区分名（許可・不可）を、住民向けの呼び方に直す */
export function toResidentWording(s: string): string {
  // 語の後ろに来てよい表現（「不可欠」「不可能」「許可されている」などは対象外にする）
  const end = "(?=(です|とし|と|に|では|ではなく|。|、|：|:|）|\\)|$))";
  return s
    .replace(new RegExp(`使用は?許可${end}`, "g"), "使用OK")
    .replace(new RegExp(`使用は?不可${end}`, "g"), "使用NG")
    .replace(/条件付き許可/g, "条件付きOK")
    .replace(/[「『]許可[」』]/g, "「使用OK」")
    .replace(/[「『]不可[」』]/g, "「使用NG」")
    .replace(new RegExp(`(?<![使不])許可${end}`, "g"), "使用OK")
    .replace(new RegExp(`(?<![使])不可${end}`, "g"), "使用NG");
}

// ── 資材の区分（第7版）の表示 ──

/** 区分が無い古いデータは「農薬」として扱う */
export const categoryOf = (v: Verdict): MaterialCategory => v.product.materialCategory ?? "農薬";
export const entryCategoryOf = (e: IndexEntry): MaterialCategory => e.materialCategory ?? "農薬";
/** 農薬の基準（川・土の評価）で判定する区分か */
export const isPesticideSide = (c: MaterialCategory): boolean => c === "農薬" || c === "特定防除資材";

export type MaterialBadge = { kind: "pesticide" | "nonPesticide"; label: string; sub?: string };

/** 一覧・検索結果・結果ページの見出しの横に出す目印。住民向けの言葉だけを使う */
export function materialBadgeOf(c: MaterialCategory, registrationNumber: string, materialType?: MaterialType): MaterialBadge {
  switch (c) {
    case "農薬":
      return { kind: "pesticide", label: "農薬", ...(/^\d+$/.test(registrationNumber) ? { sub: `登録第${registrationNumber}号` } : {}) };
    case "特定防除資材":
      return { kind: "pesticide", label: "農薬", sub: "特定防除資材" };
    case "防除をうたう未登録品":
      return { kind: "nonPesticide", label: "農薬登録なし" };
    case "指定保留資材":
      return { kind: "nonPesticide", label: "農薬以外", sub: "木酢液など" };
    default:
      return {
        kind: "nonPesticide",
        label: "農薬以外（活力剤・肥料など）",
        ...(materialType && materialType !== "その他" ? { sub: materialType } : {}),
      };
  }
}

export const NON_PESTICIDE_INTRO = "農薬ではありません。川や土への毒性データの代わりに、成分の公開状況と使い方で判定しています";
export const PENDING_RESULT_NOTE = "木酢液などは、病害虫対策としては使えません（国の特定防除資材の指定が保留されています）。この判定は土づくりに使う場合のものです。";
