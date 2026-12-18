// 判定リクエスト（Issue / フォーム / products.txt）の契約と入力検査
import { normalizeName } from "./registration";
import { findPersonalInfo, maskPersonalInfo } from "./personal";
import { cleanText, findNgWord } from "./text";

export const REQUEST_FIELDS = {
  name: "商品名",
  reg: "登録番号",
  maker: "メーカー名",
  crops: "使いたい作物・困っている虫や病気",
} as const;

export const ISSUE_LABELS = {
  request: "判定リクエスト",
  viaForm: "フォーム経由",
  needsReview: "要確認",
  rejected: "対象外",
  limited: "上限",
  approved: "approved",
} as const;

/** Issue 題名の接頭辞（Issue テンプレート・GAS・サイトのリクエストリンクで共通） */
const TITLE_WORD = "判定リクエスト";
export const TITLE_PREFIX = `${TITLE_WORD}: `;

export const ACK_PREFIX = "リクエストを受け付けました";
export const ACK_COMMENT = `${ACK_PREFIX}。判定を始めます（数分〜十数分かかります）。`;
export const BLOCKED_TITLE = "対象外のリクエスト";

export type ProductLine = { name: string; reg?: string };
export type RequestInfo = { name: string; reg?: string; maker?: string; crops?: string; issue?: number };
// personal_info: 商品名に連絡先などの個人情報らしい文字列がある（ng_word と同じく、受付票の題名・本文を消してロックする）
export type RejectKind = "invalid_input" | "ng_word" | "personal_info" | "off_topic" | "output_gate" | "unidentified";

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string; kind: "invalid_input" | "ng_word" | "personal_info" };

const TITLE_PREFIX_RE = new RegExp(`^${TITLE_WORD}[:：]\\s*`);

const invalid = (reason: string): NameCheck => ({ ok: false, reason, kind: "invalid_input" });

/** 商品名として受け付けられる入力か */
export function checkProductName(raw: unknown): NameCheck {
  const normalized = normalizeName(String(raw ?? ""));
  if (/[<>]/.test(normalized)) return invalid("HTMLや記号 < > は入力できません"); // 全角＜＞も NFKC で検出される
  const name = cleanText(normalized, 200);
  if (!name) return invalid("商品名が空です");
  // 記号の検査より先に見る（メールアドレスの @ なども、受付票から消す扱いにするため）
  if (findPersonalInfo(name)) return { ok: false, reason: "連絡先などの個人情報らしい内容が含まれています", kind: "personal_info" };
  if (name.length > 60) return invalid("商品名が長すぎます（60文字以内）");
  if (/https?:|www\.|\.(com|net|org|jp|io|xyz|ru|cn)\b/i.test(name)) return invalid("URLは入力できません");
  if (/@|[<>{}[\]`$\\|;&]/.test(name)) return invalid("使用できない記号が含まれています");
  if (!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}A-Za-z]/u.test(name)) return invalid("商品名として読み取れません");
  if (/(.)\1{4,}/u.test(name)) return invalid("同じ文字の繰り返しは受け付けられません");
  if (findNgWord(name)) return { ok: false, reason: "不適切な語句が含まれています", kind: "ng_word" };
  return { ok: true, name: normalizeName(name.replace(/,/g, " ")) };
}

/** "### 見出し" 単位で Issue 本文を分解（HTMLコメント除去、_No response_ は空） */
export function parseIssueSections(body: string): Record<string, string> {
  const sections: Record<string, string> = {};
  for (const part of body.split(/^###\s+/m).slice(1)) {
    const [head, ...rest] = part.split("\n");
    const v = rest.join("\n").replace(/<!--[\s\S]*?-->/g, "").trim();
    sections[head.trim()] = v === "_No response_" ? "" : v;
  }
  return sections;
}

export type IssueIntake =
  // masked: 個人情報らしい文字列を伏せ字にした（受付票の題名・本文を伏せ字の版に書き換える）
  | { ok: true; info: RequestInfo & { issue: number }; masked: boolean }
  | { ok: false; reason: string; kind: "invalid_input" | "ng_word" | "personal_info" };

// 複数行項目: 画像リンク・URL を除き、長さ制限
const multi = (s: string, n: number): string =>
  cleanText(s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/https?:\/\/\S+/g, ""), n).replace(/\s+/g, " ");

/** Issue の本文とタイトルから依頼を取り出して検査する（1 Issue = 1 依頼） */
export function intakeIssue(input: { body: string; title: string; issue: number }): IssueIntake {
  const { issue } = input;
  if (!Number.isInteger(issue) || issue <= 0) return invalid("Issue番号が不正です") as IssueIntake;
  const body = input.body.slice(0, 20000);
  const title = input.title.slice(0, 300);
  const sections = parseIssueSections(body);
  const get = (label: string) => sections[label] ?? "";

  const checked = checkProductName(get(REQUEST_FIELDS.name) || title.replace(TITLE_PREFIX_RE, ""));
  if (!checked.ok) return checked;

  const reg = cleanText(get(REQUEST_FIELDS.reg), 20).replace(/\D/g, "").slice(0, 6);
  const rawMaker = cleanText(get(REQUEST_FIELDS.maker), 60).replace(/[\r\n]/g, " ");
  const rawCrops = multi(get(REQUEST_FIELDS.crops), 200);
  // 連絡先などは伏せ字にしてから保存・AI に渡す（公開のリポジトリと判定文に残さない）
  const maker = maskPersonalInfo(rawMaker);
  const crops = maskPersonalInfo(rawCrops);
  // 受付票のほかの欄（写真の説明など）や題名にあるものも、受付票の書き換えで消す
  const masked = maker !== rawMaker || crops !== rawCrops || findPersonalInfo(body) !== null || findPersonalInfo(title) !== null;
  if (findNgWord([maker, crops].join(" "), "input")) return { ok: false, reason: "不適切な語句が含まれています", kind: "ng_word" };

  // キーの順序は name, reg, maker, crops, issue（空の値は省く）
  const info: RequestInfo = { name: checked.name };
  if (reg) info.reg = reg;
  if (maker) info.maker = maker;
  if (crops) info.crops = crops;
  info.issue = issue;
  return { ok: true, info: { ...info, issue }, masked };
}

/** 受付票（Issue）を書き換えるときの題名と本文（Issue テンプレート・フォームと同じ形。写真の欄は空にする） */
export function issueTextOf(info: RequestInfo): { title: string; body: string } {
  const field = (label: string, v?: string) => `### ${label}\n\n${v || "_No response_"}\n`;
  const body = [
    field(REQUEST_FIELDS.name, info.name),
    field(REQUEST_FIELDS.reg, info.reg),
    field(REQUEST_FIELDS.maker, info.maker),
    field(REQUEST_FIELDS.crops, info.crops),
    field("ラベル写真", ""),
    "<!-- 個人情報らしい内容を伏せ字にして書き換えました -->",
  ].join("\n");
  return { title: `${TITLE_PREFIX}${info.name}`, body };
}

/** data/products.txt の各行（"商品名,登録番号"。# 以降はコメント） */
export function parseProductsTxt(text: string): ProductLine[] {
  const out: ProductLine[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const [name, reg] = line.split(",").map(normalizeName);
    out.push({ name, reg });
  }
  return out;
}

/** data/requests/<issue>.json。想定外のキー（古い notes など）は無視する */
export function parseRequestJson(raw: unknown): RequestInfo | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== "string") return null;
  const info: RequestInfo = { name: r.name };
  if (typeof r.reg === "string") info.reg = r.reg;
  if (typeof r.maker === "string") info.maker = r.maker;
  if (typeof r.crops === "string") info.crops = r.crops;
  if (typeof r.issue === "number" && Number.isInteger(r.issue) && r.issue > 0) info.issue = r.issue;
  return info;
}

export type LimitInput = {
  totalToday: number;
  mineToday: number;
  runsOnIssue: number;
  fromForm: boolean;
  author: string;
  owner: string;
  ownerApproved: boolean;
  limits: { perUserPerDay: number; totalPerDay: number; runsPerIssue: number };
};

/** 回数制限に当たるなら理由を返す（Phase 5 で workflow に接続する） */
export function requestLimitReason(i: LimitInput): string | null {
  if (i.ownerApproved) return null;
  if (i.author === i.owner && !i.fromForm) return null;
  if (i.runsOnIssue >= i.limits.runsPerIssue)
    return `このリクエストで判定できる回数（${i.limits.runsPerIssue}回）を超えました。管理者が確認します`;
  if (!i.fromForm && i.mineToday > i.limits.perUserPerDay)
    return `1人あたりの1日の上限（${i.limits.perUserPerDay}件）を超えました。時間をおいてお試しください`;
  if (i.totalToday > i.limits.totalPerDay) return "本日の受付上限に達しました。時間をおいてお試しください";
  return null;
}
