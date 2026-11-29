import { readFileSync } from "node:fs";
import path from "node:path";
import type { PesticideDetail } from "../src/domain/registration";
import type { VerdictFile } from "../src/domain/published";
import type { Verdict, Level, LabelWarning, AgentKind, MaterialAssessment, MaterialCategory, UseIntent } from "../src/domain/verdict";

export const PESTICIDE_FIXTURE_IDS = ["21501", "22506", "22801", "23478", "24181", "24213", "4962"] as const;
/** 農薬以外の資材（架空の製品。第7版） */
export const MATERIAL_FIXTURE_IDS = ["q-0000000101", "q-0000000102", "q-0000000103", "q-0000000104", "q-0000000105", "q-0000000106", "q-0000000107"] as const;
export const FIXTURE_IDS = [...PESTICIDE_FIXTURE_IDS, ...MATERIAL_FIXTURE_IDS] as const;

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

export function setAgentKind(v: Verdict, k: AgentKind | undefined): Verdict {
  const c = clone(v);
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

/** 農薬以外の資材のフィクスチャの評価項目を書き換える */
export function setMaterial(v: Verdict, o: Partial<MaterialAssessment>): Verdict {
  const c = clone(v);
  if (!c.materialAssessment) throw new Error("materialAssessment が無い");
  Object.assign(c.materialAssessment, o);
  return c;
}

export function setCategory(v: Verdict, category: MaterialCategory | undefined, intent?: UseIntent): Verdict {
  const c = clone(v);
  if (category === undefined) delete c.product.materialCategory;
  else c.product.materialCategory = category;
  if (intent !== undefined) c.product.useIntent = intent;
  return c;
}
