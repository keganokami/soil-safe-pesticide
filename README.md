# 菜園で使える？資材チェック

> 日々の運用（要確認Issueの対応・再判定・取り下げ・トークン更新・トラブル対応）は **[運用マニュアル](docs/OPERATIONS.md)** を参照。

## リンク

| 用途 | URL |
|---|---|
| **アプリ** | https://keganokami.github.io/soil-safe-pesticide/ |
| 判定リクエストフォーム（利用者向け） | https://docs.google.com/forms/d/e/1FAIpQLSdmxSPLwoT2VNAiS7wTBRIcDK2OZK2aiZKPwjD6V2Ah_dDK5A/viewform |
| フォームの編集画面（管理者のみ開ける） | https://docs.google.com/forms/d/166_UDz4ltHQwpovw8ZCOB9rcsyEO06c6IStXnQ3VTIw/edit |
| 「要確認」Issue 一覧 | https://github.com/keganokami/soil-safe-pesticide/issues?q=is%3Aopen+label%3A要確認 |
| 運用マニュアル | [docs/OPERATIONS.md](docs/OPERATIONS.md) |

個別の判定結果は `?id=登録番号` で直接開けます（例: ロハピ https://keganokami.github.io/soil-safe-pesticide/?id=24181）。

農薬・園芸資材（活力剤・液体肥料・土壌改良材など）の**商品名**から、150cm×150cm（土の高さ約60cm）の区画で土壌の活性を損なわずに使えるかを判定し、
結果を GitHub Pages で公開する静的サイトです。資材は、農薬・特定防除資材・防除をうたう未登録品・指定保留資材・農薬以外の資材に分けて、区分ごとの基準で判定します（農薬以外の基準は、公的機関の資料などをもとに決めた基準です。根拠: docs/EXPERT_QUESTIONS.md）。判定は **週1回の GitHub Actions** で Claude Code が生成します（API従量課金なし）。

- **出力**: 判定（使用OK / 条件付きOK / 使用NG / 判定不能）と資材の区分の目印、
  農薬は土壌影響評価（残留性・移動性・土壌生物・流出時リスク）、農薬以外の資材は成分の公開状況・防除をうたっていないか・薄め方とこぼれの注意、
  使用OK・条件付きOKのときは区画あたりの使用量・使い方・こぼれ対策、使用NGのときは理由と代替案、参照URL

## 仕組み

```
data/products.txt ──(週1 Actions: npm run generate)──▶ public/data/*.json ──(Pages デプロイ)──▶ 静的サイト
   ▲                     │
   │                     ├─ 1. 農林水産省 農薬登録情報提供システムで登録番号・有効成分・適用表を取得
   │                     └─ 2. Claude Code (claude -p, WebSearch/WebFetch) が環境データを調査し JSON スキーマで判定
   └── Googleフォーム / Issue「判定リクエスト」→ 自動で受付・判定・返信
```

| パス | 役割 |
|---|---|
| `data/products.txt` | 判定対象の商品名リスト（`商品名` または `商品名,登録番号`） |
| `src/domain/` | ドメイン（純粋なルールと型）。判定基準 `criteria/text.ts`（文章）・`criteria/policy.ts`（プログラムによる確認）・`criteria/version.ts`（版）、入力検査 `text.ts`・`request.ts`、公開データの契約 `published.ts` |
| `src/application/` | ユースケースとポート。`generate-verdicts.ts`（判定の生成）、`publish-index.ts`、`issue-reply.ts`、`sanitize-verdict.ts`（出力ゲート）、`research/`（プロンプト・JSONスキーマ） |
| `src/infrastructure/` | アダプタ。`famic.ts`（農薬登録情報の検索・詳細取得）、`claude-cli.ts`（Claude Code の起動）、ファイル入出力、GitHub Actions 出力 |
| `src/presentation/` `src/app/` | 画面（React / Next.js） |
| `scripts/*.mts` | 実行の入口（`generate` `build-index` `add-request` `issue-reply` `request-limit`）。依存の組み立てだけを行う |
| `test/` | テスト（`npm test`）。`fixtures/` は凍結した判定データ |
| `public/data/` | 生成された判定データ |
| `.github/workflows/generate.yml` | 週1回（月曜 3:00 JST）の生成 |
| `.github/workflows/deploy.yml` | GitHub Pages へのデプロイ |
| `.github/workflows/request.yml` | Issue からの判定リクエスト受付（自動判定・返信） |
| `.github/workflows/test.yml` | テスト・lint・ビルド |
| `gas/form-to-issue.gs` | Googleフォーム → Issue 連携（Apps Script） |
| `gas/sheet-sync.gs` | 判定記録のスプレッドシート同期（Apps Script。公開サイトの判定データを読んで記録する） |
| `docs/ARCHITECTURE.md` | 設計（層の構成と依存の向き） |
| `docs/CRITERIA.md` | 判定基準の根拠と経緯 |
| `docs/EXPERT_QUESTIONS.md` | 判定基準の確認事項と根拠（農薬以外の資材の基準など） |

## 安全対策（ハーネス）

いたずら・攻撃的な入力で不適切な結果が公開されたり、画面が壊れたりしないよう、多層で防御しています。

| 層 | 内容 | 実装 |
|---|---|---|
| ① 入力ゲート | URL・HTML・記号のみ・同一文字の連続・NGワード・長さを決定的に拒否。1人3件/日・全体30件/日・1つのIssueで3回までの回数制限（所有者の `approved` は対象外）。フォームはメールアドレスを収集しないため人単位の制限は無く、全体30件/日。NGワード・対象外は題名と本文を消してロック | `src/domain/text.ts` `src/domain/request.ts` `scripts/add-request.mts` `scripts/request-limit.mts` `request.yml` |
| ② 対象判定ゲート | 農薬登録が見つからない名前は軽量モデル（Haiku）で「実在する農薬・園芸資材か」を判定。人の肌に使う虫よけ・家庭用の殺虫剤など植物に使わないものは対象外として打ち切り | `src/application/research/relevance-gate.ts` |
| ③ 出力ゲート | AI出力の型・列挙値・長さ・URL（http/https のみ）・NGワードを検査し無害化。不合格は公開しない | `src/application/sanitize-verdict.ts` |
| ④ 公開ゲート | ビルド時に検査済みの判定ファイルだけから一覧を作る。壊れた/改ざんされたファイルは除外 | `src/application/publish-index.ts` `scripts/build-index.mts` |
| ⑤ 画面 | 配信データを型検査し不正なものは表示しない。危険なリンクを無効化。描画エラーは部分的に隔離 | `src/domain/published.ts` `ErrorBoundary` |

対象外と判定したリクエストは公開データに何も残さず、Issue に「対象外」ラベルを付けてクローズします。
AI は WebSearch / WebFetch 以外のツールを使えず、空ディレクトリで実行されます。

## Googleフォーム連携（GitHubアカウントが無い利用者向け）

利用者は Google フォームから送信 → Apps Script が GitHub Issue を作成 → 上記の自動判定が動きます。

1. GitHub で **fine-grained personal access token** を作成（対象リポジトリはこのリポジトリのみ、権限は **Issues: Read and write** のみ）。
   入力済みリンク: https://github.com/settings/personal-access-tokens/new?name=soil-safe-form&target_name=keganokami&expires_in=366&issues=write
2. Apps Script プロジェクトを作ってコードを送る（[clasp](https://github.com/google/clasp)。初回は https://script.google.com/home/usersettings で Apps Script API をオン）
   ```bash
   npx -y @google/clasp@3 login
   cd gas && npx -y @google/clasp@3 create-script --type standalone --title "菜園で使える？資材チェック フォーム連携" --rootDir .
   npx -y @google/clasp@3 push -f && npx -y @google/clasp@3 open-script
   ```
   （clasp を使わない場合は script.google.com で新規プロジェクトを作り `gas/form-to-issue.gs` を貼り付け）
3. プロジェクトの設定 → スクリプト プロパティに `GITHUB_TOKEN` = 1 のトークンを追加
4. エディタで関数 `setup` を実行（権限を承認）。フォームが公開状態で作成され、送信トリガーが登録される
   - フォームを開いてログインを求められる場合は、編集画面の「公開」→ 回答者「リンクを知っている全員」
5. 実行ログに出る URL を、リポジトリの Settings → Secrets and variables → Actions → **Variables** に設定
   - `REQUEST_FORM_URL` = 回答用URL
   - `REQUEST_FORM_NAME_ENTRY` = 事前入力URL中の `entry.数字`（サイトで検索した語をフォームに引き継ぐ）
6. Actions →「GitHub Pages へデプロイ」を実行すると、サイトの「判定をリクエストする」がフォームに切り替わる

フォーム経由の Issue には「フォーム経由」ラベルが付き、回数制限はフォーム側（全体30件/日）と Actions 側の両方でかかります。
フォームの文言を変えるときは `gas/form-to-issue.gs` の `TEXT` を編集 → `clasp push` → エディタで `updateForm` を実行（`setup` の再実行は新しいフォームを作るので不要）。

### 判定記録のスプレッドシート（任意）

判定を承認の記録としてスプレッドシートにも残せます（`gas/sheet-sync.gs`）。公開サイトの判定データを読みに行くだけで、GitHub 側に新しい秘密情報は要りません。
同じ Apps Script プロジェクトに `clasp push` したあと、エディタで関数 `setupSheetSync` を1回実行します（手順は [運用マニュアル](docs/OPERATIONS.md) の「判定記録のスプレッドシート」）。

## セットアップ

1. ローカルで `claude setup-token` を実行し、表示されたトークンをリポジトリの Secret `CLAUDE_CODE_OAUTH_TOKEN` に登録
2. Settings → Pages → Source を **GitHub Actions** に設定
3. Issues で `approved` と `上限` ラベルを作成（リクエスト受付を使う場合。`上限` は回数制限に当たったとき Actions が自動でも作る）
4. Actions → 「判定JSONの生成」を手動実行して動作確認
5. GitHub App「Mend Renovate」をこのリポジトリに入れる（ライブラリの自動更新と脆弱性の管理。設定は `renovate.json`、運用は [docs/OPERATIONS.md](docs/OPERATIONS.md) の12章）

## ローカル

```bash
npm install
npm run generate   # ローカルの Claude Code ログインで判定を生成
npm run dev        # http://localhost:3000
npm test           # テスト
npm run typecheck  # 型検査
npm run lint       # lint
```

## 注意

- 判定は参考情報です。使用前に必ず製品ラベルを確認し、農薬取締法（適用作物以外への使用禁止など）に従ってください。
- 生成は Claude の Max/Pro プランの利用枠を消費します。件数は `MAX_PER_RUN` で調整できます。
