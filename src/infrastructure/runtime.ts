import { createHash } from "node:crypto";
import type { Clock, Logger } from "../application/ports";

export const systemClock: Clock = { now: () => new Date() };

export const sha1Hex = (s: string): string => createHash("sha1").update(s).digest("hex");

/** report は画面と実行サマリー用の行を溜める。progress は画面のみ */
export function createConsoleLogger(): Logger & { lines: string[] } {
  const lines: string[] = [];
  return {
    lines,
    report(line) {
      console.log(line);
      lines.push(line);
    },
    progress(line) {
      console.log(line);
    },
  };
}
