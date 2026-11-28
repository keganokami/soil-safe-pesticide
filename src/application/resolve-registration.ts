import { unregisteredId } from "../domain/published";
import { normalizeName, type PesticideDetail } from "../domain/registration";
import type { RequestInfo } from "../domain/request";
import type { RegistrationRepository } from "./ports";

export type Entry = { query: string; regNo: string | null; req?: RequestInfo };

export type Resolution =
  | { kind: "found"; id: string; detail: PesticideDetail }
  | { kind: "unregistered"; id: string }
  | { kind: "ambiguous"; candidates: string[] };

/** 商品名 → 登録番号の解決。曖昧なら候補を返す。メーカー名があれば登録者名で絞り込む */
export async function resolveRegistration(
  e: Entry,
  repo: RegistrationRepository,
  sha1Hex: (s: string) => string,
): Promise<Resolution> {
  if (e.regNo) return { kind: "found", id: e.regNo, detail: await repo.getDetail(e.regNo) };
  const cands = await repo.search(e.query);
  const exact = cands.filter((c) => c.name === e.query);
  const pick = exact.length === 1 ? exact[0] : cands.length === 1 ? cands[0] : null;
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
  if (cands.length === 0) return { kind: "unregistered", id: unregisteredId(sha1Hex(e.query)) };
  return { kind: "ambiguous", candidates: cands.slice(0, 10).map((c) => `${c.name},${c.registrationNumber}`) };
}
