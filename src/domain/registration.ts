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

export const formulationOf = (d: PesticideDetail | null): string => d?.basic["剤型"] ?? "";
/** 粒剤・粉剤・ペースト・塗布剤など、散布液をまかない剤型 */
export const NON_SPRAY_FORMULATION_RE = /ペースト|塗布|粒|粉/;
export const AEROSOL_RE = /エアゾ[ーｰ]?ル/;

/** そのまま使えるスプレーか（適用表の希釈倍数がすべて「原液」で散布する、またはエアゾル剤） */
export function isReadyToUseSpray(detail: PesticideDetail | null): boolean {
  if (!detail) return false;
  const form = formulationOf(detail);
  if (NON_SPRAY_FORMULATION_RE.test(form)) return false;
  if (AEROSOL_RE.test(form)) return true;
  const rows = detail.applicationTable;
  return (
    rows.length > 0 &&
    rows.every((r) => {
      const dil = (r["希釈倍数"] ?? "").trim();
      const method = r["使用方法"] ?? "";
      const undiluted = dil === "原液" || ((dil === "" || dil === "-") && /希釈せず|そのまま/.test(method));
      return undiluted && /散布/.test(method);
    })
  );
}

/** 薄めて使う製品か（適用表に「○倍」がある。粒剤などは除く） */
export function isDilutedProduct(detail: PesticideDetail | null): boolean {
  return (
    detail !== null &&
    !NON_SPRAY_FORMULATION_RE.test(formulationOf(detail)) &&
    detail.applicationTable.some((r) => /倍/.test(r["希釈倍数"] ?? ""))
  );
}
