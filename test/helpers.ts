import { readFileSync } from "node:fs";
import path from "node:path";
import type { PesticideDetail } from "../src/domain/registration";
import type { VerdictFile } from "../src/domain/published";
import type { Verdict, Level, LabelWarning } from "../src/domain/verdict";

export const FIXTURE_IDS = ["21501", "22506", "22801", "23478", "24181", "24213", "4962"] as const;

export const loadFixture = (id: string): VerdictFile =>
  JSON.parse(readFileSync(path.join(process.cwd(), "test/fixtures/verdicts", `${id}.json`), "utf8")) as VerdictFile;

export const clone = <T>(x: T): T => structuredClone(x);

type AxisKey = keyof Verdict["soilAssessment"];

export function setKind(v: Verdict, k: Verdict["verdict"]): Verdict {
  const c = clone(v);
  c.verdict = k;
  return c;
}

export function setLevel(v: Verdict, key: AxisKey, level: Level): Verdict {
  const c = clone(v);
  c.soilAssessment[key].level = level;
  return c;
}

export function setLabelWarning(v: Verdict, lw: LabelWarning | undefined): Verdict {
  const c = clone(v);
  if (lw === undefined) delete c.soilAssessment.aquaticRiskOnSpill.labelWarning;
  else c.soilAssessment.aquaticRiskOnSpill.labelWarning = lw;
  return c;
}

export function setAgentKind(v: Verdict, k: string | undefined): Verdict {
  const c = clone(v) as Verdict & { product: { agentKind?: string } };
  if (k === undefined) delete c.product.agentKind;
  else c.product.agentKind = k;
  return c;
}

export function setCautions(v: Verdict, list: string[]): Verdict {
  const c = clone(v);
  c.keyCautions = list;
  return c;
}

export function makeDetail(o: { basic?: Record<string, string>; rows?: Record<string, string>[] } = {}): PesticideDetail {
  return {
    registrationNumber: "99999",
    name: "テスト製品",
    url: "https://example.com/",
    basic: o.basic ?? {},
    ingredients: [],
    applicationTable: o.rows ?? [],
  };
}
