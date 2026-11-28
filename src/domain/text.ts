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
export type NgMode = "input" | "output";

/** ひらがな→カタカナ（「ろはぴ」でも「ロハピ」に当たるように） */
export const toKatakana = (s: string): string => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

const baseNg = (s: string): string => toKatakana(s.normalize("NFKC").toLowerCase().replace(/[\s・._\-~〜*]/g, ""));
/** 長音「ー」まで取り除いた形（語の部分一致用） */
const normalizeForNg = (s: string): string => baseNg(s).replace(/ー/g, "");

const prep = (list: string[]): [string, string][] => list.map((w) => [w, normalizeForNg(w)]);
const NG_SETS = { input: prep(NG_INPUT), output: prep(NG_OUTPUT) };

// NGワードに部分一致してしまう、農薬名・園芸用語の例外（先に取り除いてから判定する）。
// 「マンコゼブ」（殺菌剤の成分。ジマンダイセン等）、「ミニガーデン」「ダニガード」（マダニガード等も含む）など。
const BENIGN = ["マンコゼブ", "ミニガーデン", "ミニガーベラ", "ダニガード"];
const BENIGN_RE_DASH = new RegExp(BENIGN.map(baseNg).join("|"), "g");
const BENIGN_RE_STRIPPED = new RegExp(BENIGN.map(normalizeForNg).join("|"), "g");

// 「ー」を取り除くと「ダニガ…」の中の「ニガ」に当たってしまうため、この語だけは「ー」を残して判定する
const NIGGER = "ニガー";
// 「ハダニ ガーベラ」「コナダニ ガーデン」など、ダニの直後に続く語は対象外
const NIGGER_RE = /(?<!ダ)ニガー/;

/** NGワードを含むか（含む場合はその語を返す）。基本は正規化後の部分一致 */
export function findNgWord(text: unknown, mode: NgMode = "input"): string | null {
  const raw = String(text ?? "");
  const stripped = normalizeForNg(raw).replace(BENIGN_RE_STRIPPED, " ");
  const withDash = baseNg(raw).replace(BENIGN_RE_DASH, " ");
  const hit = NG_SETS[mode].find(([word, norm]) => (word === NIGGER ? NIGGER_RE.test(withDash) : norm && stripped.includes(norm)));
  return hit ? hit[0] : null;
}
