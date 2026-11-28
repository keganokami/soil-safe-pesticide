import {
  AXES, CONTACT_AGENT_GUIDE, DILUTION_CAUTIONS, GOAL, PESTICIDE_KINDS, PESTICIDE_KINDS_NOTE, PREREQUISITES, READY_TO_USE_CAUTIONS,
  READY_TO_USE_DEF, REQUIRED_CAUTIONS, SCENE, SOURCE_RULES, VERDICT_RULES,
} from "../../domain/criteria/text";

const LABEL_GUIDE = `川への影響は、メーカーのラベル・製品ページ・SDSで「水産動植物」の注意事項の有無と文言を必ず確認し、その文言を detail に引用する。文言の区分は aquaticRiskOnSpill.labelWarning に入れる。
- 「強い影響」: 「水産動植物（魚類）に強い影響を及ぼすおそれ…」「養殖池周辺での使用はさけること」がある
- 「影響」: 「水産動植物（○○）に影響を及ぼすおそれがあるので、河川、養殖池等に飛散、流入しないよう注意して使用すること」がある場合だけ
- 「記載なし」: ラベルの注意事項を確認でき、上の2つの文言が無い。「空容器は…適切に処理する」「散布器具・容器の洗浄水は河川等に流さない」のような一般的な処理の注意しか無い場合も「記載なし」
- 「確認できず」: ラベルの文言を確認できなかった
labelWarning が「記載なし」「影響」「強い影響」なら、aquaticRiskOnSpill.level はそれぞれ「低」「中」「高」にする（成分の値より優先する。プログラムもこの対応で補正する）。`;

const LOW_CONCERN_GUIDE = `低懸念の資材は、PPDB等に数値が無いことが多い。
- 川への影響: 環境省（中央環境審議会 農薬小委員会）で「水産動植物の被害防止に係る農薬登録基準（登録保留基準）の設定を不要とする農薬」とされた成分であること、またはラベルの注意事項が「記載なし」であることを確認できれば「低」とする（数値が無いことを理由に「不明」にしない）
- 土の項目: 食品安全委員会・環境省の評価や成分の性質（例: 脂肪酸エステルは微生物に速やかに分解される）を根拠に detail を書き、level は「不明」のままでよい`;

/** プロンプト用のテキスト表現 */
export function criteriaForPrompt(): string {
  const axes = AXES.map(
    (a, i) =>
      `${i + 1}. ${a.name}${a.reference ? "【参考項目】" : "【必須】"}（soilAssessment.${a.key}）: ${a.question}\n   指標: ${a.metric}\n   低: ${a.low}\n   中: ${a.mid}\n   高: ${a.high}${a.note ? `\n   ※ ${a.note}` : ""}`,
  ).join("\n");
  const rules = VERDICT_RULES.map(
    (r, i) =>
      `${i + 1}. "${r.verdict}"${r.scope ? `（${r.scope}）` : ""}:\n${r.when
        .map((w) => [`  - ${w.text}`, ...(w.sub ?? []).map((t) => `    - ${t}`)].join("\n"))
        .join("\n")}`,
  ).join("\n");
  return `# 目的
${GOAL}

# 使用場面
${SCENE.map((t) => `- ${t}`).join("\n")}

# 有効成分による農薬の分け方
${PESTICIDE_KINDS.map((k) => `- ${k.name}: ${k.desc}`).join("\n")}
- ${PESTICIDE_KINDS_NOTE}
- product.agentKind には「化学剤」「物理的に作用する剤」「生物農薬」「特定防除資材」のどれかを入れる。化学剤を1つでも含むものは「化学剤」。判断できなければ「化学剤」。化学剤以外の3つを「低懸念の資材」と呼ぶ

# そのまま使えるスプレー
${READY_TO_USE_DEF}。該当するかはユーザーメッセージの「使い方の型」に記載する（プログラムが適用表から判定済み）。

# 前提（満たさなければ "不可"）
${PREREQUISITES.map((t) => `- ${t}`).join("\n")}

# 評価項目としきい値（soilAssessment の level はこの区分で決める）
有効成分が複数ある場合は、各項目で最もリスクの高い成分の値を採用する。値が見つからない項目は「不明」。
detail には根拠（例: 「ラベルに『水産動植物（魚類）に影響を及ぼすおそれ…』と記載」「DT50 12日（PPDB）」）を必ず書く。
${LABEL_GUIDE}
${LOW_CONCERN_GUIDE}
${axes}

# 判定区分の決め方（上から順に当てはめ、最初に当てはまったものにする。プログラムも同じ順で確認し、AIの判定より厳しい区分になる場合はプログラムの結果を採用する）
${rules}
- 展着剤は、その製品自身のラベル（水産動植物の注意事項など）で判定する。混ぜる相手の農薬では判定しない
- 育てたい作物が適用表に無いことだけを理由に "不可" にしない（注意点として書く）

# 「必ず守ること」（keyCautions）に必ず含める観点
"許可"・"条件付き許可" では、以下を製品に合わせて具体的に書く（3〜5個。製品特有の注意を優先し、以下と重複してよい）。
${REQUIRED_CAUTIONS.map((t) => `- ${t}`).join("\n")}
薄めて使う製品では、さらに次の観点も入れる。
${DILUTION_CAUTIONS.map((t) => `- ${t}`).join("\n")}
そのまま使えるスプレーでは、さらに次の観点も入れる。
${READY_TO_USE_CAUTIONS.map((t) => `- ${t}`).join("\n")}

# 効き方に合わせた使い方
${CONTACT_AGENT_GUIDE}。usage・keyCautions でもこの使い方を書き、「控えめに」「かけ過ぎない」など効果を損なう書き方はしない。

# 情報源
${SOURCE_RULES.map((s) => `- ${s}`).join("\n")}`;
}
