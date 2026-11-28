// 農薬登録情報（FAMIC）の型と、登録情報から機械的に分かる判定

export type Candidate = {
  registrationNumber: string;
  type: string; // 農薬の種類
  name: string; // 農薬の名称
  toxicity: string; // 製剤毒性
  url: string;
};

export type PesticideDetail = {
  registrationNumber: string;
  name: string;
  url: string;
  basic: Record<string, string>;
  ingredients: { kind: string; name: string; concentration: string }[];
  applicationTable: Record<string, string>[];
};

/** 登録番号（数字1〜6桁）。ID_RE など他の正規表現もここから組み立てる */
export const REGISTRATION_NUMBER_PATTERN = "\\d{1,6}";
export const REGISTRATION_NUMBER_RE = new RegExp(`^${REGISTRATION_NUMBER_PATTERN}$`);

export const normalizeName = (s: string): string => s.normalize("NFKC").replace(/\s+/g, " ").trim();

/** そのまま使えるスプレーか（適用表の希釈倍数がすべて「原液」、またはエアゾル剤） */
export function isReadyToUseSpray(detail: PesticideDetail | null): boolean {
  if (!detail) return false;
  if (/エアゾ[ーｰ]?ル/.test(detail.basic["剤型"] ?? "")) return true;
  const rows = detail.applicationTable;
  return rows.length > 0 && rows.every((r) => /原液/.test(r["希釈倍数"] ?? ""));
}
