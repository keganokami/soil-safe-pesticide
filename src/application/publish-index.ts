// 公開ゲート: 判定ファイルを検査し、合格したものだけで index.json を作る。
import type { PesticideDetail } from "../domain/registration";
import { ID_RE, toIndexEntry, type IndexEntry } from "../domain/published";
import type { VerdictStore } from "./ports";
import { sanitizeVerdict } from "./sanitize-verdict";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** rewrite: 無害化済みの判定でファイルを上書きし、不合格ファイルを削除する（CI のビルド用） */
export async function publishIndex(
  store: VerdictStore,
  opts: { rewrite: boolean },
): Promise<{ index: IndexEntry[]; rejected: string[] }> {
  const index: IndexEntry[] = [];
  const rejected: string[] = [];
  for (const id of await store.ids()) {
    try {
      if (!ID_RE.test(id)) throw new Error("ファイル名が不正");
      const data = await store.read(id);
      if (!isObj(data)) throw new Error("JSON が不正");
      if (data.id !== id) throw new Error("id がファイル名と一致しない");
      if (typeof data.generatedAt !== "string" || Number.isNaN(Date.parse(data.generatedAt))) throw new Error("generatedAt が不正");
      const checked = sanitizeVerdict(data.verdict, "published");
      if (!checked.ok) throw new Error(checked.reason);
      if (opts.rewrite) await store.write(id, { ...data, verdict: checked.verdict });
      const detail = isObj(data.detail) ? (data.detail as PesticideDetail) : null;
      index.push(
        toIndexEntry(
          id,
          {
            query: data.query,
            generatedAt: data.generatedAt,
            criteriaVersion: typeof data.criteriaVersion === "number" ? data.criteriaVersion : undefined,
            detail,
          },
          checked.verdict,
        ),
      );
    } catch (e) {
      rejected.push(`${id}.json: ${(e as Error).message}`);
      if (opts.rewrite) await store.remove(id);
    }
  }
  index.sort((a, b) => a.name.localeCompare(b.name, "ja"));
  await store.writeIndex(index);
  return { index, rejected };
}
