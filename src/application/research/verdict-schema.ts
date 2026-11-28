import { AGENT_KINDS, LABEL_WARNINGS, LEVELS, VERDICT_KINDS } from "../../domain/verdict";

const str = { type: "string" } as const;
const strArr = { type: "array", items: str } as const;
const level = {
  type: "object",
  additionalProperties: false,
  required: ["level", "detail"],
  properties: {
    level: { type: "string", enum: [...LEVELS], description: "リスクの大きさ" },
    detail: { type: "string", description: "根拠となる数値（DT50, Koc, LC50等）と出典の要約" },
  },
} as const;

/** submit_verdict ツールの入力スキーマ（strict tool use 用） */
export const VERDICT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "summary", "keyCautions", "product", "soilAssessment", "reasons", "usage", "alternatives", "sources"],
  properties: {
    verdict: { type: "string", enum: [...VERDICT_KINDS], description: "判定区分（JSONの値。文章では使用OK・条件付きOK・使用NGと書く）" },
    summary: { type: "string", description: "判定の要旨（2〜3文）" },
    keyCautions: {
      ...strArr,
      description:
        "利用者が必ず守るべき最重要の注意点を3〜5個、重要な順に。各40字程度の短い命令形。使用OKでも必ず書く。使用NG・判定不能なら『使わない』とその要点",
    },
    product: {
      type: "object",
      additionalProperties: false,
      required: ["name", "registrationNumber", "registrant", "pesticideType", "activeIngredients", "isRegisteredPesticide", "agentKind"],
      properties: {
        name: str,
        registrationNumber: { type: "string", description: "農林水産省登録番号。無ければ空文字" },
        registrant: str,
        pesticideType: { type: "string", description: "農薬の種類・用途（例: 殺虫剤 乳剤）" },
        activeIngredients: { ...strArr, description: "有効成分名と濃度" },
        isRegisteredPesticide: { type: "boolean" },
        agentKind: {
          type: "string",
          enum: [...AGENT_KINDS],
          description: "有効成分による分け方。化学剤を1つでも含むものは「化学剤」。判断できなければ「化学剤」",
        },
      },
    },
    soilAssessment: {
      type: "object",
      additionalProperties: false,
      required: ["persistence", "mobility", "soilOrganisms", "aquaticRiskOnSpill"],
      properties: {
        persistence: { ...level, description: "土壌残留性" },
        mobility: { ...level, description: "土壌移動性・溶脱" },
        soilOrganisms: { ...level, description: "ミミズ・土壌微生物への影響" },
        aquaticRiskOnSpill: {
          ...level,
          required: ["level", "detail", "labelWarning"],
          properties: {
            ...level.properties,
            labelWarning: {
              type: "string",
              enum: [...LABEL_WARNINGS],
              description: "製品ラベルの「水産動植物」の注意事項の区分。ラベルの文言を確認できなければ「確認できず」",
            },
          },
          description: "区画外にこぼれた場合の水生生物等への影響",
        },
      },
    },
    reasons: { ...strArr, description: "判定理由（使用NGの場合は特に具体的に）" },
    usage: {
      type: "object",
      additionalProperties: false,
      description: "使用OK・条件付きOKの場合の区画での使い方。使用NG・判定不能なら各項目は空文字/空配列",
      required: ["targetCropsAndPests", "dilution", "amountForPlot", "timing", "maxApplications", "method", "soilProtectionTips", "spillPrevention"],
      properties: {
        targetCropsAndPests: str,
        dilution: str,
        amountForPlot: { type: "string", description: "区画(2.25m²)全体に作物がある場合の上限量（散布液量・薬量）と計算過程。実際は作物のある部分だけに使う" },
        timing: str,
        maxApplications: str,
        method: str,
        soilProtectionTips: strArr,
        spillPrevention: strArr,
      },
    },
    alternatives: { ...strArr, description: "土壌に優しい代替手段（不要なら空配列）" },
    sources: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "url"],
        properties: { title: str, url: str },
      },
    },
  },
} as const;
