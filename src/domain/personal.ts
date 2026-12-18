// 個人情報らしい文字列の検出と伏せ字（AIを使わない決定的チェック）。
// リクエストに万一書かれた連絡先などを、受付票・判定データ・判定文に載せないために使う。
// 形の決まったもの（メールアドレス・電話番号・郵便番号・部屋番号）だけを対象にする。名前は形が決まらないため検出しない。
// gas/form-to-issue.gs にも同じ規則がある（test/personal.test.ts で一致を確認する）。

/** 伏せ字にしたところに入れる文字列 */
export const PERSONAL_MASK = "（伏せ字）";

const D = "[0-9０-９]";
// 電話番号の区切り（ハイフン類・空白・括弧）
const SEP = "[-‐‑–—−ー－ｰ \\u3000()（）]";

type Rule = { kind: string; re: () => RegExp; accept?: (m: string) => boolean };

const digitCount = (s: string) => (s.match(/[0-9０-９]/g) ?? []).length;

const RULES: Rule[] = [
  { kind: "メールアドレス", re: () => /[A-Za-z0-9Ａ-Ｚａ-ｚ０-９._%+\-．＿]+\s*[@＠]\s*[A-Za-z0-9Ａ-Ｚａ-ｚ０-９\-]+(?:[.．][A-Za-z0-9Ａ-Ｚａ-ｚ０-９\-]+)+/g },
  {
    kind: "電話番号",
    // 0 または +81 で始まり、区切りを挟んで数字が続くもの。数字の数で電話番号らしさを確かめる
    re: () => new RegExp(`(?<![0-9０-９A-Za-z_./=#-])(?:[+＋]81${SEP}?|[0０])${D}(?:${SEP}?${D}){7,10}(?![0-9０-９])`, "g"),
    accept: (m) => {
      const n = /^[+＋]81/.test(m) ? digitCount(m) - 2 + 1 : digitCount(m);
      return n === 10 || n === 11;
    },
  },
  { kind: "郵便番号", re: () => new RegExp(`(?:〒|郵便番号\\s*[:：]?)\\s*${D}{3}${SEP}?${D}{4}(?![0-9０-９])`, "g") },
  {
    kind: "部屋番号",
    re: () => new RegExp(`${D}{1,5}\\s*号(?:室|棟)|部屋番号\\s*[:：は]?\\s*${D}{1,5}`, "g"),
  },
];

/** 個人情報らしい文字列を含むなら、その種類を返す */
export function findPersonalInfo(text: unknown): string | null {
  const s = String(text ?? "");
  for (const r of RULES) {
    for (const m of s.matchAll(r.re())) if (!r.accept || r.accept(m[0])) return r.kind;
  }
  return null;
}

/** 個人情報らしい文字列を伏せ字にする */
export function maskPersonalInfo(text: string): string {
  let s = text;
  for (const r of RULES) s = s.replace(r.re(), (m) => (!r.accept || r.accept(m) ? PERSONAL_MASK : m));
  return s;
}

/** オブジェクトの中の文字列をすべて伏せ字にする（判定結果の出力ゲート用）。URL はそのまま残す */
export function maskPersonalDeep<T>(value: T): T {
  if (typeof value === "string") return (/^https?:\/\//.test(value) ? value : maskPersonalInfo(value)) as T;
  if (Array.isArray(value)) return value.map((v) => maskPersonalDeep(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = maskPersonalDeep(v);
    return out as T;
  }
  return value;
}
