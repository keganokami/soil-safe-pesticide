import type { VerdictKind } from "./verdict";

/** 住民向けの判定区分の呼び方（JSONの値は 許可／条件付き許可／不可／判定不能 のまま） */
export const VERDICT_LABEL: Record<VerdictKind, string> = {
  許可: "使用OK",
  条件付き許可: "条件付きOK",
  不可: "使用NG",
  判定不能: "判定不能",
};
