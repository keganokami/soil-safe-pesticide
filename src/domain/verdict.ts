// 判定結果の型と列挙値（唯一の定義元）。AI出力のスキーマ・公開データの検査・画面表示はここを読む。

export const VERDICT_KINDS = ["許可", "条件付き許可", "不可", "判定不能"] as const;
export type VerdictKind = (typeof VERDICT_KINDS)[number];
export const LEVELS = ["低", "中", "高", "不明"] as const;
export type Level = (typeof LEVELS)[number];
export const LABEL_WARNINGS = ["強い影響", "影響", "記載なし", "確認できず"] as const;
export type LabelWarning = (typeof LABEL_WARNINGS)[number];
export const AGENT_KINDS = ["化学剤", "物理的に作用する剤", "生物農薬", "特定防除資材"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];
export const RISK_AXIS_KEYS = ["persistence", "mobility", "soilOrganisms", "aquaticRiskOnSpill"] as const;
export type RiskAxisKey = (typeof RISK_AXIS_KEYS)[number];
export const REQUIRED_AXIS_KEYS = ["aquaticRiskOnSpill", "mobility", "persistence"] as const;
export const USAGE_TEXT_KEYS = ["targetCropsAndPests", "dilution", "amountForPlot", "timing", "maxApplications", "method"] as const;
export const USAGE_LIST_KEYS = ["soilProtectionTips", "spillPrevention"] as const;

export type Assessment = { level: Level; detail: string };

export type Verdict = {
  verdict: VerdictKind;
  summary: string;
  /** 利用者が必ず守るべき最重要の注意点（ファーストビューに表示）。古いデータには無い */
  keyCautions?: string[];
  product: {
    name: string;
    registrationNumber: string;
    registrant: string;
    pesticideType: string;
    activeIngredients: string[];
    isRegisteredPesticide: boolean;
    /** 有効成分による分け方。古いデータには無い */
    agentKind?: AgentKind;
  };
  soilAssessment: {
    persistence: Assessment;
    mobility: Assessment;
    soilOrganisms: Assessment;
    aquaticRiskOnSpill: Assessment & { labelWarning?: LabelWarning };
  };
  reasons: string[];
  usage: {
    targetCropsAndPests: string;
    dilution: string;
    amountForPlot: string;
    timing: string;
    maxApplications: string;
    method: string;
    soilProtectionTips: string[];
    spillPrevention: string[];
  };
  alternatives: string[];
  sources: { title: string; url: string }[];
};

export const EMPTY_USAGE: Verdict["usage"] = {
  targetCropsAndPests: "",
  dilution: "",
  amountForPlot: "",
  timing: "",
  maxApplications: "",
  method: "",
  soilProtectionTips: [],
  spillPrevention: [],
};

export const isUsable = (k: VerdictKind): boolean => k === "許可" || k === "条件付き許可";

const oneOf = <T extends string>(list: readonly T[]) => (v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
export const isVerdictKind = oneOf(VERDICT_KINDS);
export const isLevel = oneOf(LEVELS);
export const isLabelWarning = oneOf(LABEL_WARNINGS);
export const isAgentKind = oneOf(AGENT_KINDS);
