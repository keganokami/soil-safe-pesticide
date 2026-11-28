import { REGISTRATION_NUMBER_RE, normalizeName } from "../domain/registration";
import type { RequestInfo } from "../domain/request";
import type { RequestSource } from "./ports";
import type { Entry } from "./resolve-registration";

/**
 * products.txt と data/requests の依頼をまとめ、重複を除く。only があればその商品名だけ。
 * requestIssue があれば、その Issue の依頼だけを処理する（Issue 起点の実行）。
 */
export async function collectEntries(src: RequestSource, cfg: { only: string[]; requestIssue: number | null }): Promise<Entry[]> {
  if (cfg.requestIssue !== null) {
    const r = await src.request(cfg.requestIssue);
    if (!r) return [];
    const regNo = r.reg && REGISTRATION_NUMBER_RE.test(r.reg) ? r.reg : null;
    return [{ query: normalizeName(r.name), regNo, req: { ...r, issue: cfg.requestIssue } }];
  }
  const seen = new Map<string, Entry>();
  const out: Entry[] = [];
  const push = (name: string, reg: string | undefined, req?: RequestInfo) => {
    const regNo = reg && REGISTRATION_NUMBER_RE.test(reg) ? reg : null;
    const key = `${name}|${regNo ?? ""}`;
    if (!name) return;
    const kept = seen.get(key);
    if (kept) {
      if (req && !kept.req) kept.req = req;
      return;
    }
    const entry: Entry = { query: name, regNo, req };
    seen.set(key, entry);
    out.push(entry);
  };
  for (const p of await src.products()) push(p.name, p.reg);
  for (const r of await src.requests()) push(normalizeName(r.name), r.reg, r);
  return cfg.only.length ? out.filter((e) => cfg.only.includes(e.query)) : out;
}
