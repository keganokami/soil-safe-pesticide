import { unregisteredId } from "../domain/published";
import { normalizeName, type PesticideDetail } from "../domain/registration";
import type { RequestInfo } from "../domain/request";
import type { RegistrationRepository } from "./ports";

export type Entry = { query: string; regNo: string | null; req?: RequestInfo };

export type Resolution =
  | { kind: "found"; id: string; detail: PesticideDetail }
  | { kind: "unregistered"; id: string }
  | { kind: "ambiguous"; candidates: string[] };

/** 農薬を含む別の製品であることを示す語（肥料・活力剤の「殺虫剤入り」版など） */
const VARIANT_WORD_RE = /殺虫|殺菌|除草|殺ダニ|入り|配合/g;

/** 候補の名前に、依頼の名前に無い VARIANT_WORD_RE の語が付いている */
export function isDifferentVariant(query: string, candidateName: string): boolean {
  const q = normalizeName(query);
  const words = normalizeName(candidateName).match(VARIANT_WORD_RE) ?? [];
  return words.some((w) => !q.includes(w));
}

/** 商品名 → 登録番号の解決。曖昧なら候補を返す。メーカー名があれば登録者名で絞り込む */
export async function resolveRegistration(
  e: Entry,
  repo: RegistrationRepository,
  sha1Hex: (s: string) => string,
): Promise<Resolution> {
  if (e.regNo) return { kind: "found", id: e.regNo, detail: await repo.getDetail(e.regNo) };
  const cands = await repo.search(e.query);
  const exact = cands.filter((c) => c.name === e.query);
  // 候補が1件でも、名前に依頼に無い「殺虫剤入り」などの別の製品を示す語が付いていれば選ばない（例: 「ハイポネックス原液」→「ハイポネックス原液 殺虫剤入り」）
  const single = cands.length === 1 && !isDifferentVariant(e.query, cands[0].name) ? cands[0] : null;
  const pick = exact.length === 1 ? exact[0] : single;
  if (pick) return { kind: "found", id: pick.registrationNumber, detail: await repo.getDetail(pick.registrationNumber) };
  const maker = e.req?.maker;
  if (maker && cands.length > 1) {
    const pool = (exact.length ? exact : cands).slice(0, 10);
    const m = normalizeName(maker).replace(/株式会社|\(株\)|㈱/g, "");
    const details = await Promise.all(pool.map((c) => repo.getDetail(c.registrationNumber)));
    const hit = details.filter((d) => normalizeName(Object.values(d.basic).join(" ")).includes(m));
    if (hit.length === 1) return { kind: "found", id: hit[0].registrationNumber, detail: hit[0] };
    // メーカーで絞り切れなくても、候補はメーカー一致分だけに減らして提示する
    if (hit.length > 1) {
      const nums = new Set(hit.map((d) => d.registrationNumber));
      return { kind: "ambiguous", candidates: pool.filter((c) => nums.has(c.registrationNumber)).map((c) => `${c.name},${c.registrationNumber}`) };
    }
  }
  // 候補が無い、または別の製品（殺虫剤入りなど）1件だけなら、農薬登録の無い資材として扱う
  if (cands.length === 0 || (cands.length === 1 && exact.length === 0 && isDifferentVariant(e.query, cands[0].name)))
    return { kind: "unregistered", id: unregisteredId(sha1Hex(e.query)) };
  return { kind: "ambiguous", candidates: cands.slice(0, 10).map((c) => `${c.name},${c.registrationNumber}`) };
}
