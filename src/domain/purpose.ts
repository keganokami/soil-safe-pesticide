// 用途の区分（トップの絞り込み用）。登録情報の「用途」などから決定的に導く（AIを使わない）
import type { MaterialCategory } from "./verdict";

export const PURPOSES = ["insect", "disease", "weed", "soil", "other"] as const;
export type Purpose = (typeof PURPOSES)[number];
export const isPurpose = (v: unknown): v is Purpose => typeof v === "string" && (PURPOSES as readonly string[]).includes(v);

/** 画面に出す呼び方 */
export const PURPOSE_LABEL: Record<Purpose, string> = {
  insect: "虫",
  disease: "病気",
  weed: "雑草",
  soil: "肥料・土づくり",
  other: "その他",
};

/** 検索で用途の区分に当たる語（「殺虫」「肥料」などで見つかるように） */
export const PURPOSE_SEARCH_WORDS: Record<Purpose, readonly string[]> = {
  insect: ["虫", "殺虫", "害虫"],
  disease: ["病気", "殺菌", "病害"],
  weed: ["雑草", "除草"],
  soil: ["肥料", "土づくり", "土壌", "活力剤"],
  other: ["その他"],
};

export type PurposeSource = {
  materialCategory?: MaterialCategory;
  pesticideType: string;
  /** 登録情報の基本情報の「用途」（殺虫剤・殺菌剤など）。無ければ pesticideType から推定する */
  usage?: string;
};

/** 農薬の用途の語から区分を決める。虫と病気の両方（殺虫殺菌剤）もある。分からなければ空 */
function purposesFromText(text: string): Purpose[] {
  const out: Purpose[] = [];
  if (/殺虫|殺ダニ|殺線虫|天敵|昆虫/.test(text)) out.push("insect");
  if (/殺菌/.test(text)) out.push("disease");
  if (/除草/.test(text)) out.push("weed");
  return out;
}

/**
 * 商品の用途の区分（1つ以上）。
 * 農薬・特定防除資材は登録情報の「用途」から（無ければ農薬の種類の語から）。農薬以外の資材・指定保留資材は「肥料・土づくり」、
 * 防除をうたう未登録品と、語から分からないもの（殺そ剤など）は「その他」
 */
export function purposeOf(src: PurposeSource): Purpose[] {
  const c = src.materialCategory ?? "農薬";
  if (c === "農薬以外の資材" || c === "指定保留資材") return ["soil"];
  if (c === "防除をうたう未登録品") return ["other"];
  const usage = (src.usage ?? "").normalize("NFKC").trim();
  const found = purposesFromText(usage || src.pesticideType.normalize("NFKC"));
  return found.length > 0 ? found : ["other"];
}

/** index の1行から用途を得る。古いデータ（purposes 無し）は表示時に導く */
export const purposesOf = (e: PurposeSource & { purposes?: readonly Purpose[] }): readonly Purpose[] =>
  e.purposes && e.purposes.length > 0 ? e.purposes : purposeOf(e);
