// 判定結果の型と列挙値（唯一の定義元）。AI出力のスキーマ・公開データの検査・画面表示はここを読む。

export const VERDICT_KINDS = ["許可", "条件付き許可", "不可", "判定不能"] as const;
export type VerdictKind = (typeof VERDICT_KINDS)[number];
export const LEVELS = ["低", "中", "高", "不明"] as const;
export type Level = (typeof LEVELS)[number];
export const LABEL_WARNINGS = ["強い影響", "影響", "記載なし", "確認できず"] as const;
export type LabelWarning = (typeof LABEL_WARNINGS)[number];
export const AGENT_KINDS = ["化学剤", "物理的に作用する剤", "生物農薬", "特定防除資材"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];
// 資材の区分と、農薬以外の資材の評価項目（第7版）。区分はラベル・メーカーのうたい文句でシステムが決める
export const MATERIAL_CATEGORIES = ["農薬", "特定防除資材", "防除をうたう未登録品", "指定保留資材", "農薬以外の資材"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];
export const USE_INTENTS = ["病害虫対策", "土づくり・生育", "読み取れない"] as const;
export type UseIntent = (typeof USE_INTENTS)[number];
export const DISCLOSURES = ["全成分公表", "主な成分のみ公表", "非公表"] as const;
export type Disclosure = (typeof DISCLOSURES)[number];
export const ORIGINS = ["植物・食品由来", "肥料の登録・届出あり", "その他・不明"] as const;
export type Origin = (typeof ORIGINS)[number];
export const DILUTIONS = ["薄めて使う", "そのまま使う", "粒・固形・粉", "不明"] as const;
export type Dilution = (typeof DILUTIONS)[number];
export const POISON_STATUSES = ["毒物・劇物に該当", "該当しない", "不明"] as const;
export type PoisonStatus = (typeof POISON_STATUSES)[number];
export const AQUATIC_NOTICES = ["強い注意あり", "注意なし", "確認できず"] as const;
export type AquaticNotice = (typeof AQUATIC_NOTICES)[number];
// うたい文句は2段階（第10版）。殺す・駆除する・成長を調整する効果は使用NG、殺す効果をうたわない虫よけ・抗菌などは条件付きで可
export const CONTROL_CLAIMS = ["殺虫・殺菌などをうたう", "虫よけ・抗菌などのみ", "うたっていない", "不明"] as const;
export type ControlClaim = (typeof CONTROL_CLAIMS)[number];
/** 第9版までの値。読み込み時に「殺虫・殺菌などをうたう」（安全側）として扱う */
export const LEGACY_CONTROL_CLAIM = "うたっている";
export const MAKERS = ["国内で確認できる", "確認できない"] as const;
export type Maker = (typeof MAKERS)[number];
export const QUALITY_MARKS = ["あり", "なし"] as const;
export type QualityMark = (typeof QUALITY_MARKS)[number];
export const MATERIAL_TYPES = ["化学肥料", "有機肥料", "活力剤", "土壌改良材・用土", "その他"] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

// おすすめの時期（第9版）。月との対応は domain/season.ts
export const SEASONS = ["春", "梅雨前", "夏", "秋", "冬"] as const;
export type Season = (typeof SEASONS)[number];
export type SeasonNote = { season: Season; note: string };
/** 季節ごとの一言の最大文字数 */
export const SEASON_NOTE_MAX = 60;

export type MaterialAssessment = {
  materialType: MaterialType;
  disclosure: Disclosure;
  origin: Origin;
  dilution: Dilution;
  poisonous: PoisonStatus;
  aquaticNotice: AquaticNotice;
  controlClaim: ControlClaim;
  /** 日本のメーカー・販売元の公式サイト、または国内の正規の販売が確認できるか（第10版。古いデータには無く、その場合は「確認できない」扱い） */
  maker?: Maker;
  /** 肥料の登録・届出の番号、有機JAS適合資材の表示など、品質を保証するマークの有無（第10版。古いデータには無く、その場合は「なし」扱い） */
  qualityMark?: QualityMark;
  /** 根拠（成分表示・ラベルの文言・肥料の登録番号など） */
  detail: string;
};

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
    /** 資材の区分（第7版）。古いデータには無く、その場合は「農薬」として扱う */
    materialCategory?: MaterialCategory;
    /** 利用者が使いたい目的（リクエストの補足から読み取る）。古いデータには無い */
    useIntent?: UseIntent;
    /** 製品を特定できたか。古いデータには無い */
    identified?: boolean;
  };
  /** 農薬以外の資材の評価（第7版）。農薬には無い */
  materialAssessment?: MaterialAssessment;
  soilAssessment: {
    persistence: Assessment;
    mobility: Assessment;
    soilOrganisms: Assessment;
    aquaticRiskOnSpill: Assessment & { labelWarning?: LabelWarning };
  };
  reasons: string[];
  /** おすすめの時期（第9版）。使う季節と一言。使用NG・判定不能では空。古いデータには無い */
  seasons?: SeasonNote[];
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
export const isMaterialCategory = oneOf(MATERIAL_CATEGORIES);
export const isUseIntent = oneOf(USE_INTENTS);
export const isDisclosure = oneOf(DISCLOSURES);
export const isOrigin = oneOf(ORIGINS);
export const isDilution = oneOf(DILUTIONS);
export const isPoisonStatus = oneOf(POISON_STATUSES);
export const isAquaticNotice = oneOf(AQUATIC_NOTICES);
const isControlClaimValue = oneOf(CONTROL_CLAIMS);
/** 第10版の4値、または第9版までの「うたっている」 */
export const isControlClaim = (v: unknown): v is ControlClaim => isControlClaimValue(v) || v === LEGACY_CONTROL_CLAIM;
/** 古い「うたっている」を「殺虫・殺菌などをうたう」にそろえる。不正な値は「不明」 */
export const normalizeControlClaim = (v: unknown): ControlClaim => (v === LEGACY_CONTROL_CLAIM ? "殺虫・殺菌などをうたう" : isControlClaimValue(v) ? v : "不明");
export const isMaker = oneOf(MAKERS);
export const isQualityMark = oneOf(QUALITY_MARKS);
export const isMaterialType = oneOf(MATERIAL_TYPES);
export const isSeason = oneOf(SEASONS);
