import {
  AXES, CONTACT_AGENT_GUIDE, DILUTION_CAUTIONS, GOAL, MATERIAL_ASSESSMENT_NOTE, MATERIAL_CATEGORY_DEFS, MATERIAL_CATEGORY_NOTE,
  LIME_CAUTION, MATERIAL_DILUTION_CAUTIONS, MATERIAL_SOLID_CAUTIONS, MATERIAL_TYPE_DEFS, NON_PESTICIDE_BASES, NON_PESTICIDE_PEST_CAUTION, NON_PESTICIDE_REPEL_CAUTION, MATERIAL_REPEL_UNVERIFIED_REASON, NON_PESTICIDE_RULES,
  PENDING_MATERIAL_NOTE, PENDING_SOIL_CAUTION, PESTICIDE_KINDS, PESTICIDE_KINDS_NOTE, PREREQUISITES, R_CLAIM, R_PENDING, READY_TO_USE_CAUTIONS,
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

const MATERIAL_GUIDE = `# 資材の区分（product.materialCategory。最初に決める）
${MATERIAL_CATEGORY_DEFS.map((c) => `- ${c.name}: ${c.desc}`).join("\n")}
- ${MATERIAL_CATEGORY_NOTE}
- 区分はラベル・メーカーのうたい文句で決める。迷ったら厳しいほう（防除をうたう未登録品）にする
- 農林水産省の登録情報が添付されていれば「農薬」。添付が無くても、農薬登録が確認でき登録番号が分かるなら「農薬」とし、登録番号は必ず product.registrationNumber に入れる
- 人の肌に使う虫よけ・家庭用の殺虫剤など、植物に使わないものは、判定の対象外。製品を特定できなければ identified を false にし、区分は分かる範囲で選ぶ（"判定不能" としてよい）

# 農薬以外の資材の判定（materialAssessment）
${MATERIAL_ASSESSMENT_NOTE}代わりに、次の3つの観点で判定する。
${NON_PESTICIDE_BASES.map((t) => `- ${t}`).join("\n")}
各項目の値の付け方:
- materialType: ${MATERIAL_TYPE_DEFS.map((t) => `「${t.name}」=${t.desc}`).join("／")}。当てはまらなければ「その他」
- disclosure: 成分表示・保証票・メーカーの説明で成分が分かる範囲。全成分が分かれば「全成分公表」、主な成分だけなら「主な成分のみ公表」、まったく公表されていなければ「非公表」
- origin: 成分が植物抽出液・食品・食品添加物・天然の土や鉱物（腐葉土・ピートモス・赤玉土・パーライト・苦土石灰など）由来なら「植物・食品由来」、国内で肥料として登録・届出（保証票・登録番号・届出番号）があれば「肥料の登録・届出あり」、それ以外・不明は「その他・不明」（「その他・不明」でも、maker が「国内で確認できる」か qualityMark が「あり」なら使用NGにならない。どれも無い成分や由来のよく分からない海外製品は使用NGになる）
- dilution: 薄めて使うなら「薄めて使う」、そのまま使えるなら「そのまま使う」、粒・固形・粉なら「粒・固形・粉」、不明は「不明」
- poisonous: 毒物・劇物に当たる成分を含むか。確認できなければ「不明」
- aquaticNotice: ラベルに水生生物への強い注意書き（「水産動植物に強い影響」など）があれば「強い注意あり」。ラベルを確認できなければ「確認できず」
- controlClaim: ラベル・メーカーの説明のうたい文句を4つに分ける
  - 「殺虫・殺菌などをうたう」: 殺虫・殺菌・殺ダニ・除草・駆除・退治・植物成長調整など、虫や病原菌・草を殺す・駆除する・成長を調整する効果をうたう（例:「殺虫効果」「病原菌を殺す」）。この場合 materialCategory は「防除をうたう未登録品」で使用NG
  - 「虫よけ・抗菌などのみ」: 防虫・虫よけ・忌避・寄せ付けにくい・抗菌・防カビ・病気に強くする・免疫・丈夫にするなどにとどまり、殺す効果はうたわない（例: HB-101 の「害虫を寄り付きにくくする効果はあるが殺虫剤ではない」）。materialCategory は「農薬以外の資材」。殺す効果を少しでもうたっていれば「殺虫・殺菌などをうたう」にする
  - 「うたっていない」: 防除に関するうたい文句が無い
  - 「不明」: ラベルやメーカーの説明を確認できず、判断できない（使用NGになる）
- maker: 日本のメーカー・販売元の公式サイト、または国内の正規の販売（大手通販・ホームセンターなど）を確認できれば「国内で確認できる」、確認できなければ「確認できない」
- qualityMark: 肥料の登録・届出の番号、有機JAS適合資材の表示、そのほか公的機関・業界団体の認証マークがあれば「あり」、無ければ「なし」。何のマークかを detail に書く
- detail: 根拠（成分表示・ラベルの文言・肥料の登録番号など）を書く
農薬以外の資材でも soilAssessment は必須項目なので、4項目とも level を「不明」、detail を「農薬以外の資材のため、この項目は判定に使いません」にする（aquaticRiskOnSpill.labelWarning は「確認できず」でよい）。
判定区分の決め方（農薬以外の資材。上から順に当てはめる）:
${NON_PESTICIDE_RULES.map((r, i) => `${i + 1}. "${r.verdict}":\n${r.when.map((t) => `  - ${t}`).join("\n")}`).join("\n")}
- 農薬以外の資材の「必ず守ること」では、薄めて使うなら次の観点を入れる。
${MATERIAL_DILUTION_CAUTIONS.map((t) => `  - ${t}`).join("\n")}
- 粒・固形・粉なら次の観点を入れる。
${MATERIAL_SOLID_CAUTIONS.map((t) => `  - ${t}`).join("\n")}
- 消石灰・生石灰（水酸化カルシウム・酸化カルシウム）を含むなら、次の観点を入れる（苦土石灰・有機石灰・かき殻石灰は対象外）。
  - ${LIME_CAUTION}
- 方針: 農薬以外の資材は「実在し、有毒でなければ使用OK」。使用OKにするときも、使い方（薄め方・撒き方・保護具など）を keyCautions に具体的に書く。AI が毒性の懸念を見つけたら、使用NGの項目（poisonous・aquaticNotice）に反映する
- activeIngredients には、含む成分を省略せず書く（ひまし油かす（トウゴマ）・消石灰・生石灰を含むなら必ず書く。ひまし油かすを含む資材は使用NGになる）。ひまし油かすの危険に触れるときは「重い中毒になった例」と書き、「死亡」「死んだ」などの強い表現は使わない。含まない成分（「ひまし油かす：含まない」など）は activeIngredients に書かない
- 判定の理由には「農薬ではないため、成分の公開状況と使い方で判定した」ことを書く

# 防除をうたう未登録品・指定保留資材
- 防除をうたう未登録品（殺虫・殺菌などをうたうもの）は使用NG。reasons の先頭に「${R_CLAIM}」と書く
- 指定保留資材（木酢液・竹酢液など）: ${PENDING_MATERIAL_NOTE}
  - 利用者の目的が病害虫対策なら使用NG（目的が読み取れないときは推測しない）。reasons の先頭に「${R_PENDING}」と書く
  - 土づくりが目的なら農薬以外の資材の基準で判定し、keyCautions の先頭に「${PENDING_SOIL_CAUTION}」を入れる
- 農薬以外の資材を病害虫対策に使いたいという依頼でも使用NGにはしないが、keyCautions の先頭に「${NON_PESTICIDE_PEST_CAUTION}」を入れる
- controlClaim が「虫よけ・抗菌などのみ」の資材は、国内のメーカー・販売元か品質を保証する表示が確認できれば使用OK、確認できなければ使用NG（reasons の先頭に「${MATERIAL_REPEL_UNVERIFIED_REASON}」）。使用OKのときは keyCautions の先頭に「${NON_PESTICIDE_REPEL_CAUTION}」を入れる（上の「病害虫対策には使わない」は重複させない）

# 使いたい目的（product.useIntent）
利用者からの補足（作物・困っている虫や病気）の記載だけから読み取る。虫・病気への対策なら「病害虫対策」、土づくり・生育促進なら「土づくり・生育」。補足が無ければ「読み取れない」。製品の一般的な使われ方から推測しない。`;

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

${MATERIAL_GUIDE}

# 前提（満たさなければ "不可"）
${PREREQUISITES.map((t) => `- ${t}`).join("\n")}

# 評価項目としきい値（農薬・特定防除資材。soilAssessment の level はこの区分で決める）
有効成分が複数ある場合は、各項目で最もリスクの高い成分の値を採用する。値が見つからない項目は「不明」。
detail には根拠（例: 「ラベルに『水産動植物（魚類）に影響を及ぼすおそれ…』と記載」「DT50 12日（PPDB）」）を必ず書く。
${LABEL_GUIDE}
${LOW_CONCERN_GUIDE}
${axes}

# 判定区分の決め方（農薬・特定防除資材。上から順に当てはめ、最初に当てはまったものにする。プログラムも同じ順で確認し、AIの判定より厳しい区分になる場合はプログラムの結果を採用する）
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
