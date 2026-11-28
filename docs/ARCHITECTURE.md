# アーキテクチャ

土にやさしい農薬チェッカーの設計です。層の構成・依存の向き・実行の流れを書いています。
判定基準そのものは `src/domain/criteria/text.ts` が正本で、根拠と経緯は [CRITERIA.md](CRITERIA.md) にあります。

## 1. 目標と制約

- オニオン構成: 依存は内向きだけ。外側から順に presentation / scripts → infrastructure → application → domain。
- 普通の関数と型付きのポート（interface）で組む。DIコンテナなし。クラスは React の `ErrorBoundary` と `HttpError` だけ。
- 変えないもの:
  - GitHub Pages の静的エクスポート、URL と basePath
  - `public/data/verdicts/*.json` のパスと読み方（古い形も読める）
  - ワークフロー名とトリガー、Secret・Variable の名前
  - Google フォームの entry ID と Apps Script の関数名
- プライバシー: 実在の場所を書かない。「分流式の地域」「近くの川」のような一般的な言い方だけを使う。

## 2. 層とフォルダ

```
src/
  domain/            純粋。node:・react・next・fetch・process・window・console を使わない
    verdict.ts       判定結果の型と列挙値（唯一の定義元）
    registration.ts  農薬登録情報の型、normalizeName、isReadyToUseSpray、isDilutedProduct
    plot.ts          区画の仕様
    text.ts          cleanText、isSafeUrl、findNgWord、toKatakana
    guards.ts        型ガード（isObj / isStr / isStrArr / isPositiveInt）
    request.ts       リクエストの契約: 項目名・ラベル・受付コメント・商品名検査・Issue本文の取り込み・回数制限
    published.ts     公開JSONの契約: IndexEntry / VerdictFile・ID_RE・検査関数・isFreshVerdict・toIndexEntry
    display.ts       VERDICT_LABEL・cautionsHeading・isStaleCriteria・toResidentWording
    criteria/
      version.ts     CRITERIA_VERSION
      text.ts        判定基準の文章（目的・場面・評価項目・ルール・必ず守ること・出典）
      policy.ts      ルールの当てはめ（decideVerdict など）
  application/       ユースケースとポート。domain だけを import。node:・process・console・Date の直接利用なし
    ports.ts         RegistrationRepository / AgentRunner / VerdictStore / RequestSource / Clock / Logger
    config.ts        parseRunConfig(env)
    sanitize-verdict.ts  出力ゲート（"generated" | "published"）
    resolve-registration.ts, collect-entries.ts
    generate-verdicts.ts  判定の生成（RunResult）
    publish-index.ts      公開ゲートと index.json
    issue-reply.ts        Issue への返信本文
    research/        プロンプト・JSONスキーマ・対象判定ゲート
  infrastructure/    アダプタ。node:* と cheerio を使ってよい
    famic.ts, claude-cli.ts, fs-verdict-store.ts, fs-request-source.ts, github-actions.ts, runtime.ts
  presentation/      React / Next の部品。domain と presentation だけを import
    components/, fetch-json.ts, search.ts, request-url.ts, format.ts
  app/               Next の app router（presentation の一部）
scripts/             実行の入口（composition root）。.mts を tsx で実行
test/                node:test + tsx。何でも import してよい
gas/form-to-issue.gs Apps Script（import できないため test/contracts.test.ts で定数の一致を確認）
```

### どこに何を置くか

- **判定基準の文章と政策 → domain**。プロンプト・判定基準ページ・プログラムによる確認の3か所が同じ定義を読む。
- **プロンプトとJSONスキーマ → application/research**。研究ポート（AgentRunner）への指示の契約で、ドメインの基準をモデルに依存しない文章にしたもの。Claude アダプタは CLI の引数・プロセス・JSON 解析だけを知る。
- **sanitizeVerdict → application**。信頼できないアダプタ出力に対する出力ゲート。生成（"generated"）と公開前の再検査（"published"）の2つのユースケースが使う。
- **画面側の検査（isVerdictFile など） → domain/published.ts**。presentation は application に依存しない。
- **AgentRunner は1つ**。対象判定ゲートも判定本体も「system・prompt・schema・model・turns を渡して structured_output を得る」呼び出しなので、ポートは共通にした。

## 3. 依存のルール（`test/architecture.test.ts` が検査）

| 呼び出し元 \ import してよいもの | domain | application | infrastructure | presentation | パッケージ |
|---|---|---|---|---|---|
| domain | ○ | – | – | – | なし |
| application | ○ | ○ | – | – | なし |
| infrastructure | ○ | ○ | ○ | – | `node:*` `cheerio` |
| presentation（`src/app` `src/presentation`） | ○ | – | – | ○ | `react` `react-dom` `next` |
| scripts | ○ | ○ | ○ | – | `node:*` |

追加の禁止:
- domain: `process.` `window.` `document.` `fetch(` `console.`
- application: `process.` `fetch(` `console.` `new Date(` `Date.now`（時刻は Clock ポート経由）
- `@/` の別名は presentation だけ。`src/` の直下は上の5フォルダだけ。
- リテラルでない動的 `import()` / `require()` は禁止。

## 4. 実行の流れ

```
Issue / Google フォーム → Issue
  request.yml
    request-limit.mts   requestLimitReason → 「上限」ラベルで保留
    add-request.mts     intakeIssue → data/requests/<n>.json（NGワードは reject_kind=ng_word）
    受付コメント         入力ゲートを通った後だけ
    generate.mts        REQUEST_ISSUE=<n>
      generateVerdicts
        collectEntries → checkProductName → resolveRegistration（FAMIC）
        → 新しさの判定（FORCE かつ ONLY のときだけ強制）→ 対象判定ゲート（登録が無いときだけ）
        → 判定の調査（AgentRunner）→ sanitizeVerdict("generated") → decideVerdict → VerdictStore.write
    issue-reply.mts     buildIssueReply（Issue番号で結果を探す）→ published / ambiguous / rejected / blocked / limited / failed
deploy.yml → npm run build → prebuild: build-index.mts（publishIndex、"published"）→ next build → Pages
generate.yml（週次）→ generate.mts（ONLY / FORCE は任意）
```

## 5. 判定ルール（policy.ts）

判定区分の決め方は `VERDICT_RULES` の順（categorical-ng → undeterminable → data-ng → permit → conditional）。
`decideVerdict(detail, ai)` は、ラベルの区分で川への影響の level を補正し（`syncLabelLevel`）、ルールを当てはめて、AI の判定より厳しい区分のときだけ直す。コードが緩める方向に直すことはない。
「製品の種類で決まる使用NG」（登録なし・毒物劇物・除草剤・くん蒸剤・メタアルデヒド・ラベルの強い影響）は判定不能にも優先する。直した場合は理由を `reasons` の先頭に入れ、AI の当初の見立ては接頭辞付きで残す。
薄めて使う製品には希釈作業の注意（`DILUTION_CAUTIONS`）を必ず入れる。

## 6. スクリプトの実行環境: tsx

- すべての実行スクリプトは `scripts/*.mts` を `tsx` で実行する。テストは `node --import tsx --test`。
- `src/` 内の相対 import は拡張子なし。`scripts/*.mts` から `src/` を読むときは `.ts` 拡張子を付ける。
- `src/` と `test/` は CJS として読まれるため、トップレベル await と `import.meta` は使わない（テストは `process.cwd()` で基準を取る）。
- `any` は使わない。`next build` が `src/` を lint し、`include` 全体を型検査する。
- `tsconfig.json` の `target` は ES2020（後読み・`\p{…}` を使うため）。

ローカルで `node` がユーザー設定の `NODE_OPTIONS` で失敗するときは `NODE_OPTIONS=` を付けて実行する。

## 7. テスト

- `test/fixtures/` は凍結した判定データ（週次の再生成で変わらない）。期待値はこれに対して書く。意図して基準を変えたときだけ更新する。
- `test/live-data.test.ts` だけが、実際に公開されているデータを読む。
- アプリケーション層のテストは `test/fakes.ts` のメモリ上のポートで行う。
