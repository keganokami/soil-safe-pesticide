import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { RequestSource } from "../application/ports";
import { parseProductsTxt, parseRequestJson, type RequestInfo } from "../domain/request";

export function createFsRequestSource(opts: { productsFile: string; requestsDir: string }): RequestSource {
  const listFiles = async (): Promise<string[]> => {
    try {
      return (await readdir(opts.requestsDir)).filter((f) => /^\d+\.json$/.test(f)).sort();
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
  };
  const readOne = async (f: string): Promise<RequestInfo | null> => {
    try {
      return parseRequestJson(JSON.parse(await readFile(path.join(opts.requestsDir, f), "utf8")));
    } catch {
      console.warn(`壊れた依頼ファイルを無視: ${f}`);
      return null;
    }
  };
  return {
    async products() {
      return parseProductsTxt(await readFile(opts.productsFile, "utf8"));
    },
    async requests() {
      const out: RequestInfo[] = [];
      for (const f of await listFiles()) {
        const r = await readOne(f);
        if (r) out.push(r);
      }
      return out;
    },
    async request(issue) {
      return (await listFiles()).includes(`${issue}.json`) ? readOne(`${issue}.json`) : null;
    },
    async save(info) {
      await mkdir(opts.requestsDir, { recursive: true });
      await writeFile(path.join(opts.requestsDir, `${info.issue}.json`), JSON.stringify(info, null, 2) + "\n");
    },
  };
}
