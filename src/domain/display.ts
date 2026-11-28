import { CRITERIA_VERSION } from "./criteria/version";
import { criteriaVersionOf } from "./published";
import { isUsable, type VerdictKind } from "./verdict";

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
  return s
    .replace(/条件付き許可/g, "条件付きOK")
    .replace(/[「『]許可[」』]/g, "「使用OK」")
    .replace(/[「『]不可[」』]/g, "「使用NG」")
    .replace(/(?<![使不])許可(?=(です|とし|と判定|。|、|）|\)))/g, "使用OK")
    .replace(/不可(?=(です|とし|と判定|。|、|：|:|）|\)))/g, "使用NG");
}
