import {
  AXES, CONTACT_AGENT_GUIDE, GOAL, PESTICIDE_KINDS, PESTICIDE_KINDS_NOTE, PREREQUISITES, READY_TO_USE_CAUTIONS,
  READY_TO_USE_DEF, REQUIRED_CAUTIONS, SCENE, SOURCE_RULES, VERDICT_RULES,
} from "../../domain/criteria/text";

/** プロンプト用のテキスト表現 */
export function criteriaForPrompt(): string {
  const axes = AXES.map(
    (a, i) =>
      `${i + 1}. ${a.name}${a.reference ? "【参考項目】" : "【必須】"}（soilAssessment.${a.key}）: ${a.question}\n   指標: ${a.metric}\n   低: ${a.low}\n   中: ${a.mid}\n   高: ${a.high}${a.note ? `\n   ※ ${a.note}` : ""}`,
  ).join("\n");
  const rules = VERDICT_RULES.map((r) => `- "${r.verdict}":\n${r.when.map((w) => `  - ${w}`).join("\n")}`).join("\n");
  return `# 目的
${GOAL}

# 使用場面
${SCENE.map((t) => `- ${t}`).join("\n")}

# 有効成分による農薬の分け方
${PESTICIDE_KINDS.map((k) => `- ${k.name}: ${k.desc}`).join("\n")}
- ${PESTICIDE_KINDS_NOTE}

# そのまま使えるスプレー
${READY_TO_USE_DEF}。該当するかはユーザーメッセージの「使い方の型」に記載する（プログラムが適用表から判定済み）。

# 前提（満たさなければ "不可"）
${PREREQUISITES.map((t) => `- ${t}`).join("\n")}

# 評価項目としきい値（soilAssessment の level はこの区分で決める）
有効成分が複数ある場合は、各項目で最もリスクの高い成分の値を採用する。値が見つからない項目は「不明」。
detail には根拠（例: 「ラベルに『水産動植物（魚類）に影響を及ぼすおそれ…』と記載」「DT50 12日（PPDB）」）を必ず書く。
川への影響は、メーカーのラベル・製品ページ・SDSで「水産動植物」の注意事項の有無と文言を必ず確認し、その文言を detail に引用する。文言の区分は aquaticRiskOnSpill.labelWarning に入れる（「強い影響」: 強い影響を及ぼすおそれ・養殖池周辺での使用はさける／「影響」: 影響を及ぼすおそれ／「記載なし」: 注意事項が無いことを確認できた／「確認できず」: ラベルの文言を確認できなかった）。
低懸念の資材（特定防除資材・微生物農薬・食品や食品添加物に由来する成分）は、PPDB等に数値が無いことが多い。その場合は食品安全委員会・環境省（農薬小委員会資料など）の評価や成分の性質（例: 脂肪酸エステルは微生物に速やかに分解される）を根拠に detail を書き、level は「不明」のままでよい。
${axes}

# 判定区分の決め方（上から順に当てはめ、最初に該当したものにする）
${rules}

# 「必ず守ること」（keyCautions）に必ず含める観点
許可・条件付き許可では、以下を製品に合わせて具体的に書く（3〜5個。製品特有の注意を優先し、以下と重複してよい）。
${REQUIRED_CAUTIONS.map((t) => `- ${t}`).join("\n")}
そのまま使えるスプレーでは、さらに次の観点も入れる。
${READY_TO_USE_CAUTIONS.map((t) => `- ${t}`).join("\n")}

# 効き方に合わせた使い方
${CONTACT_AGENT_GUIDE}。usage・keyCautions でもこの使い方を書き、「控えめに」「かけ過ぎない」など効果を損なう書き方はしない。

# 情報源
${SOURCE_RULES.map((s) => `- ${s}`).join("\n")}`;
}
