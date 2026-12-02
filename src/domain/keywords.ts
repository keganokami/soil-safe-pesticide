// 検索用の語（index.json の keywords）。「何に使えるか」を登録情報・判定から決定的に集める（AIを使わない）
import type { PesticideDetail } from "./registration";
import type { Verdict } from "./verdict";

/** 1件あたりの語の最大数（index.json が大きくなりすぎないように） */
export const KEYWORDS_MAX = 40;
/** 1語の最大文字数。これより長いものは捨てる */
export const KEYWORD_MAX_LEN = 24;

/** 括弧書き（全角・半角。入れ子も）を落とす。例「花き類・観葉植物(バラ、ラン類を除く)」→「花き類・観葉植物」 */
export function stripParens(s: string): string {
  let cur = s;
  for (let i = 0; i < 5; i++) {
    const next = cur.replace(/[（(][^（()）]*[）)]/g, "");
    if (next === cur) break;
    cur = next;
  }
  return cur.replace(/[（(].*$/, "").trim();
}

/** 成分名から濃度を落とす。例「アシノナピル 20.0%」→「アシノナピル」 */
const stripConcentration = (s: string): string => s.replace(/\s*[0-9０-９][0-9０-９.．]*\s*[%％].*$/, "").trim();

/** 適用表のセル（作物名・適用病害虫名）を短い語に分ける */
function cellWords(cell: string | undefined): string[] {
  if (!cell) return [];
  return stripParens(cell)
    .split(/[、,，／/]/)
    .map((w) => w.trim())
    .filter(Boolean);
}

const unique = (a: string[]): string[] => [...new Set(a)];

/**
 * 検索用の語。優先順: 有効成分 → 資材の種類 → 用途 → 適用表の病害虫名と作物名（交互に）。
 * 重複を除き、短い語だけを最大 KEYWORDS_MAX 件
 */
export function keywordsOf(detail: PesticideDetail | null, v: Verdict): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (w: string): void => {
    const t = w.trim();
    if (!t || t.length > KEYWORD_MAX_LEN || seen.has(t) || out.length >= KEYWORDS_MAX) return;
    seen.add(t);
    out.push(t);
  };

  for (const a of v.product.activeIngredients) add(stripConcentration(stripParens(a)));
  const mt = v.materialAssessment?.materialType;
  if (mt && mt !== "その他") add(mt);
  add(detail?.basic["用途"] ?? "");

  const rows = detail?.applicationTable ?? [];
  const crops = unique(rows.flatMap((r) => cellWords(r["作物名"])));
  const pests = unique(rows.flatMap((r) => cellWords(r["適用病害虫名"])));
  for (let i = 0; i < Math.max(crops.length, pests.length); i++) {
    add(pests[i] ?? "");
    add(crops[i] ?? "");
  }
  return out;
}
