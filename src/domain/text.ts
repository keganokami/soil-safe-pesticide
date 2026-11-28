// 決定的な文字列チェック（AIを使わない）。Issue受付・生成・ビルドの全段で共通利用する。

/** 制御文字・HTMLタグを除去し、空白を詰めて長さ制限（表示用なので全角記号はそのまま＝NFC） */
export function cleanText(s: unknown, max: number): string {
  if (typeof s !== "string") return "";
  return s
    .normalize("NFC")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/<\/?[a-zA-Z!][^>]*>/g, "")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, max);
}

/** http/https のみ許可（javascript: data: などを排除） */
export function isSafeUrl(u: unknown): boolean {
  if (typeof u !== "string" || u.length > 500) return false;
  try {
    const url = new URL(u);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

// 不適切な語。部分一致・正規化後で判定。運用で追記する。
// 出力用: 農薬の説明では「殺す」「毒」などが普通に出るため、差別・性的な語に限定
const NG_OUTPUT = [
  "ガイジ", "キチガイ", "シナ人", "ニガー", "nigger", "fuck", "porn", "レイプ", "セックス", "ちんこ", "まんこ",
];
// 入力用（商品名・Issue）: 出力用に加え、暴力・犯罪予告など
const NG_INPUT = [
  ...NG_OUTPUT,
  "死ね", "殺す", "殺害", "爆破", "テロ", "自殺", "おっぱい", "覚醒剤", "大麻", "麻薬", "毒殺", "サリン", "爆弾",
];
const normalizeForNg = (s: string): string =>
  s.normalize("NFKC").toLowerCase().replace(/[\s・._\-ー~〜*]/g, "")
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)); // ひら→カナ
const KANA_ONLY = /^[\p{Script=Katakana}\p{Script=Hiragana}]+$/u;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type NgEntry = { word: string; norm: string; kanaRe: RegExp | null };

// かなだけの語は、前後にかなが続く場合（「ダニガード」の中の「ニガ」など）を除いて一致させる
const prep = (list: string[]): NgEntry[] =>
  list.map((word) => {
    const norm = normalizeForNg(word);
    const kanaRe = KANA_ONLY.test(norm)
      ? new RegExp(`(?<![\\p{Script=Katakana}\\p{Script=Hiragana}])${escapeRe(norm)}(?![\\p{Script=Katakana}\\p{Script=Hiragana}])`, "u")
      : null;
    return { word, norm, kanaRe };
  });
const NG_SETS = { input: prep(NG_INPUT), output: prep(NG_OUTPUT) };

export type NgMode = "input" | "output";

/** NGワードを含むか（含む場合はその語を返す） */
export function findNgWord(text: unknown, mode: NgMode = "input"): string | null {
  const t = normalizeForNg(String(text ?? ""));
  const hit = NG_SETS[mode].find((w) => w.norm && (w.kanaRe ? w.kanaRe.test(t) : t.includes(w.norm)));
  return hit ? hit.word : null;
}
