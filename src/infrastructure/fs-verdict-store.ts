import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { VerdictStore } from "../application/ports";
import type { IndexEntry } from "../domain/published";

export function createFsVerdictStore(opts: { verdictDir: string; indexFile: string }): VerdictStore {
  const file = (id: string) => path.join(opts.verdictDir, `${id}.json`);
  const json = (data: unknown) => JSON.stringify(data, null, 2) + "\n";
  return {
    async ids() {
      try {
        return (await readdir(opts.verdictDir)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw e;
      }
    },
    async read(id) {
      let text: string;
      try {
        text = await readFile(file(id), "utf8");
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
      }
      return JSON.parse(text) as unknown;
    },
    async write(id, data) {
      await mkdir(opts.verdictDir, { recursive: true });
      await writeFile(file(id), json(data));
    },
    async remove(id) {
      await rm(file(id), { force: true });
    },
    async writeIndex(entries: IndexEntry[]) {
      await mkdir(path.dirname(opts.indexFile), { recursive: true });
      await writeFile(opts.indexFile, json(entries));
    },
  };
}
