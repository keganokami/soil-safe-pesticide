// 資材の区分の決定（純粋関数）。区分はラベル・メーカーのうたい文句でコードが決め直す。
// 安全側のルール（緩めない）:
//  - FAMIC の登録情報があれば必ず「農薬」
//  - うたい文句・語があれば「防除をうたう未登録品」
//  - 特定防除資材の申告は、成分や種類が合わなければ認めない
//  - 目的は、どちらかが「病害虫対策」なら「病害虫対策」
//  - 区分が分からなければ「防除をうたう未登録品」
import { type PesticideDetail } from "../registration";
import type { MaterialCategory, UseIntent, Verdict } from "../verdict";

export const SPECIFIC_MATERIAL_RE = /食酢|穀物酢|醸造酢|米酢|重曹|炭酸水素ナトリウム|次亜塩素酸水|エチレン|天敵/;
/** 木酢液など、特定防除資材の指定が国で保留されている資材 */
export const PENDING_MATERIAL_RE = /木酢|竹酢|籾殻酢|もみ殻酢|もみがら酢/;
/** 製品名・種類に防除・成長調整をうたう語がある */
export const CONTROL_CLAIM_TEXT_RE = /殺虫|殺菌|殺ダニ|防虫|虫よけ|虫除け|虫よせ付けない|忌避|防除|除草|草枯|雑草|病害虫|害虫|病気予防|病気を防|防カビ|植物成長調整/;
/** 利用者の「使いたい作物・困っている虫や病気」欄に、防除の目的が読み取れる */
export const CONTROL_INTENT_RE = /虫|病|カビ|かび|アブラムシ|ダニ|ナメクジ|ヨトウ|うどんこ|べと|さび病|防除|予防|よけ|除け|忌避|退治|駆除|殺|雑草|除草|草取り|草むしり|草を枯|草枯|枯らしたい|枯らす|防草|草対策|草を(抜|取|減|なく)|草が生え|生えないように/;

/** 使いたい目的。AI の読み取りか、リクエストの補足のどちらかが病害虫対策なら病害虫対策 */
export function resolveIntent(ai: UseIntent | undefined, crops?: string): UseIntent {
  if (ai === "病害虫対策" || (crops && CONTROL_INTENT_RE.test(crops))) return "病害虫対策";
  if (ai === "土づくり・生育" || (crops && crops.trim())) return "土づくり・生育";
  return "読み取れない";
}

export function classifyMaterial(
  detail: PesticideDetail | null,
  v: Verdict,
  crops?: string,
): { category: MaterialCategory; useIntent: UseIntent; unclassified?: boolean; claimedPesticide?: boolean } {
  const useIntent = resolveIntent(v.product.useIntent, crops);
  const result = (category: MaterialCategory, flags: { unclassified?: boolean; claimedPesticide?: boolean } = {}) => ({ category, useIntent, ...flags });
  if (detail) return result("農薬"); // ① 登録情報（FAMIC）を優先
  const p = v.product;
  const ai = p.materialCategory;
  const kindText = [p.pesticideType, ...p.activeIngredients].join(" ");
  const nameText = [p.name, p.pesticideType].join(" ");
  const claims = v.materialAssessment?.controlClaim === "うたっている" || CONTROL_CLAIM_TEXT_RE.test(nameText);
  const specific = SPECIFIC_MATERIAL_RE.test(kindText);
  const pending = PENDING_MATERIAL_RE.test([p.name, kindText].join(" "));
  // ② 登録農薬と確認されている（AI の区分がどうでも農薬）。番号があるだけでは農薬にしない（登録の確認は FAMIC の引き直しで行う）
  if (p.isRegisteredPesticide) return result("農薬");
  if (specific && !pending && (ai === "特定防除資材" || ai === "農薬" || ai === undefined)) return result("特定防除資材"); // ③
  if (claims) return result("防除をうたう未登録品"); // ④
  if (pending || ai === "指定保留資材") return result("指定保留資材"); // ⑤
  if (ai === "農薬以外の資材") return result("農薬以外の資材"); // ⑥
  // ⑦ 区分が分からないものは厳しいほう。AI が農薬と申告したのに登録を確認できないものは、その旨の理由にする
  return result("防除をうたう未登録品", ai === "農薬" ? { claimedPesticide: true } : { unclassified: true });
}

/** 判定済みの指定保留資材について、今回のリクエストが病害虫対策か（そうなら、既存の判定は使えない） */
export const isPendingPestRequest = (category: MaterialCategory, crops?: string): boolean =>
  category === "指定保留資材" && resolveIntent(undefined, crops) === "病害虫対策";
