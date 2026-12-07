import {
  AGENT_KINDS, AQUATIC_NOTICES, CONTROL_CLAIMS, MAKERS, QUALITY_MARKS, DILUTIONS, DISCLOSURES, LABEL_WARNINGS, LEVELS, MATERIAL_CATEGORIES, MATERIAL_TYPES, ORIGINS,
  POISON_STATUSES, SEASONS, SEASON_NOTE_MAX, USE_INTENTS, VERDICT_KINDS,
} from "../../domain/verdict";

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
  required: ["verdict", "summary", "keyCautions", "product", "materialAssessment", "soilAssessment", "reasons", "seasons", "usage", "alternatives", "sources"],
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
      required: [
        "name", "registrationNumber", "registrant", "pesticideType", "activeIngredients", "isRegisteredPesticide", "agentKind",
        "materialCategory", "useIntent", "identified",
      ],
      properties: {
        name: str,
        registrationNumber: { type: "string", description: "農林水産省登録番号。見つかれば必ず入れる。無ければ空文字" },
        registrant: str,
        pesticideType: { type: "string", description: "農薬の種類・用途（例: 殺虫剤 乳剤）。農薬以外は資材の種類（例: 植物活力剤、液体肥料）" },
        activeIngredients: { ...strArr, description: "有効成分名と濃度" },
        isRegisteredPesticide: { type: "boolean" },
        agentKind: {
          type: "string",
          enum: [...AGENT_KINDS],
          description: "有効成分による分け方。化学剤を1つでも含むものは「化学剤」。判断できなければ「化学剤」。農薬以外の資材も「化学剤」でよい",
        },
        materialCategory: {
          type: "string",
          enum: [...MATERIAL_CATEGORIES],
          description: "資材の区分。ラベル・メーカーのうたい文句で決める。迷ったら厳しいほう（防除をうたう未登録品）",
        },
        useIntent: {
          type: "string",
          enum: [...USE_INTENTS],
          description: "利用者が使いたい目的。利用者からの補足（作物・困りごと）だけから読み取る。補足が無ければ「読み取れない」",
        },
        identified: { type: "boolean", description: "製品を実在の特定の製品として確認できたか。確認できなければ false" },
      },
    },
    materialAssessment: {
      type: "object",
      additionalProperties: false,
      description: "農薬以外の資材の評価。農薬・特定防除資材・防除をうたう未登録品でも、分かる範囲で埋める（分からない項目は「不明」「確認できず」「非公表」）",
      required: ["materialType", "disclosure", "origin", "dilution", "poisonous", "aquaticNotice", "controlClaim", "maker", "qualityMark", "detail"],
      properties: {
        materialType: { type: "string", enum: [...MATERIAL_TYPES], description: "資材の種類。当てはまらなければ「その他」" },
        disclosure: { type: "string", enum: [...DISCLOSURES], description: "成分の公開状況" },
        origin: { type: "string", enum: [...ORIGINS], description: "成分の由来" },
        dilution: { type: "string", enum: [...DILUTIONS], description: "使い方の型。粒・固形・粉は「粒・固形・粉」" },
        poisonous: { type: "string", enum: [...POISON_STATUSES], description: "毒物及び劇物取締法の毒物・劇物に該当するか" },
        aquaticNotice: { type: "string", enum: [...AQUATIC_NOTICES], description: "ラベルの水生生物への注意書き" },
        controlClaim: { type: "string", enum: [...CONTROL_CLAIMS], description: "ラベル・メーカーのうたい文句。殺す・駆除する・成長調整は「殺虫・殺菌などをうたう」、防虫・虫よけ・抗菌・免疫程度は「虫よけ・抗菌などのみ」" },
        maker: { type: "string", enum: [...MAKERS], description: "日本のメーカー・販売元の公式サイト、または国内の正規の販売を確認できるか" },
        qualityMark: { type: "string", enum: [...QUALITY_MARKS], description: "肥料の登録・届出、有機JAS適合資材など品質を保証するマークの有無" },
        detail: { type: "string", description: "根拠（成分表示・ラベルの文言・肥料の登録番号など）" },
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
    seasons: {
      type: "array",
      description: `おすすめの時期。家庭菜園で一般的に、この資材を使う（使うことが多い）季節と一言。使う時期が無い季節は入れない。同じ季節は1回だけ。使用NG・判定不能なら空配列`,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["season", "note"],
        properties: {
          season: { type: "string", enum: [...SEASONS] },
          note: { type: "string", description: `その季節の使い方の一言（1行、${SEASON_NOTE_MAX}字以内）` },
        },
      },
    },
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
