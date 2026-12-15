# 運用マニュアル

菜園で使える？資材チェックを日々運用するための手順書です。
仕組みの概要とセットアップは [README](../README.md) を参照してください。

- サイト: https://keganokami.github.io/soil-safe-pesticide/
- リクエストフォーム（回答用）: https://docs.google.com/forms/d/e/1FAIpQLSdmxSPLwoT2VNAiS7wTBRIcDK2OZK2aiZKPwjD6V2Ah_dDK5A/viewform
- フォームの編集・回答一覧: Google フォームのマイフォーム（フォームのタイトルは「菜園で使える？資材チェック 判定リクエスト」。`updateForm` を実行すると変わる）
- 連携スクリプト: https://script.google.com のプロジェクト「農薬チェッカー フォーム連携」（既存の Apps Script プロジェクトの名前は旧名のまま。変える場合は script.google.com で手動で変更する）

---

## 1. ふだんの流れ（基本は放置でOK）

```
利用者 ─ Googleフォーム送信
          │  Apps Script が回数制限・入力の掃除をして Issue を作成（ラベル: 判定リクエスト, フォーム経由）
          ▼
GitHub Issue ─ Actions「判定リクエストの受付」が自動起動
          │  ① 入力ゲート → 農水省DB検索 → ② 対象判定ゲート → AI判定 → ③ 出力ゲート
          ▼
   ┌ 公開できた ……… 判定ファイルをコミット → Issue に結果を返信してクローズ → 数分後サイトに反映
   ├ 対象外 ……………「対象外」ラベルでクローズ。サイトには何も載らない（NGワード等は題名・本文も消してロック）
   ├ 上限 …………… 回数制限で保留。Issue は開いたまま「上限」ラベル ← ★ 管理者が確認（3章）
   ├ 候補が複数 ……「要確認」ラベルで保留  ← ★ 管理者の対応が必要（2章）
   └ 失敗 ……………「要確認」ラベルで保留  ← ★ 管理者の対応が必要（5章）

毎週月曜 3:00 ─ Actions「判定JSONの生成」が未判定・90日以上前の判定を最大10件作り直す
```

利用者は Issue を見られないので、結果は「数分後にサイトで商品名を検索」してもらう運用です。

---

## 2. 定期的にやること

| 頻度 | やること | 手順 |
|---|---|---|
| 週1回くらい | 「要確認」Issue の対応 | 3章 |
| 週1回くらい | 週次の生成が成功しているか確認 | Actions タブで「判定JSONの生成」が緑か見る。赤なら 6章 |
| 年1回（期限前） | GitHub トークン（フォーム用）の更新 | 7章 |
| 年1回（期限前） | Claude Code トークンの更新 | 7章 |
| 年1回 | 指定保留資材（木酢液など）の国の扱いの確認 | 10章 |
| 週1回くらい | Renovate の更新PR（手動マージ分）の確認 | 12章 |

「要確認」Issue の一覧:
https://github.com/keganokami/soil-safe-pesticide/issues?q=is%3Aopen+label%3A要確認

GitHub の Watch 設定を「All Activity」にしておくと、Issue 作成・返信がメールで届きます。

---

## 3. 「要確認」Issue の対応

### 3-1. 候補が複数ある（いちばん多いケース）

例: 「スミチオン乳剤」は農水省DBに10件以上あり、どれか決められない。

1. Issue の最後のコメントに候補一覧（製品名と登録番号）が出ているので、内容を確認する
   - リクエストの「メーカー名」「使いたい作物」に手がかりがあればそれで選ぶ
   - 手がかりが無ければ、家庭園芸向けによく売られている製品（例: 住化スミチオン乳剤）を選ぶ
2. Issue 右上の「…」→「Edit」で本文を開き、`### 登録番号` の下の行を数字に書き換えて保存
   ```
   ### 登録番号

   4962
   ```
3. 保存すると自動で再判定が始まる（Actions タブで確認できる）。公開されると Issue は自動でクローズされる

> どうしても決められない／判定する価値がないときは、コメントで理由を書いて「Close as not planned」で閉じる。

### 3-2. 判定に失敗した（failed）

コメントに「判定中にエラーが発生しました」と出るケース。多くは一時的なもの（農水省サイトの応答なし、AIの混雑）。

1. Issue に `approved` ラベルを付ける → 同じ内容で再実行される（所有者が付けた `approved` は回数制限の対象外）
2. 2回続けて失敗するなら Actions のログを見る（6章）

### 3-2b. 「対象外のリクエスト」でロックされた Issue（NGワード・対象外）

Actions が題名を「対象外のリクエスト」に、本文を空にしてクローズ・ロックしたもの。

- 元の題名は Issue のタイムライン（題名変更の履歴）に、元の本文は本文の編集履歴に残る。不適切な語句を含む場合は、所有者が編集履歴（「…」→ Edit history）から該当リビジョンを削除するか、Issue 自体を削除する。
- 本物の農薬が誤って「対象外」になった場合は、本文が空になっているため `approved` を付けるだけでは再判定できない。本文の「商品名」欄を入れ直す（Issue を編集して `### 商品名` の下に書く）か、4-3 の方法で `data/products.txt` に追加する。

### 3-3. 回数制限で止まった（「上限」ラベル）

コメントに「回数制限のため、今回は判定を行いませんでした」と出るケース。Issue は開いたまま残ります（NGワードを含む入力は、制限中でも先に「対象外」として処理されます）。

1. 内容を確認し、問題なければ所有者が `approved` ラベルを付ける（回数制限を無視して判定される）
2. 判定する必要が無ければ、コメントを書いて「Close as not planned」で閉じる

---

## 4. 判定結果の手直し

### 4-1. 本物の農薬なのに「対象外」で閉じられた

AIの対象判定ゲート（②）が誤って弾いたケース。

- **Issue から再実行**: 閉じた Issue を Reopen し、`approved` ラベルを付ける（所有者の `approved` は回数制限を無視する）
  - それでも弾かれる場合は、本文の「商品名」をラベル表記どおりに直すか、「登録番号」を入れてから `approved`
- **確実に載せたい**: 4-3 の方法で `data/products.txt` に `商品名,登録番号` で追加する

### 4-2. 判定内容がおかしい・古いので作り直したい

1. Actions →「判定JSONの生成」→「Run workflow」
2. `only` に商品名を入れて実行（カンマ区切りで複数可）。リクエスト時の名前・products.txt の名前と同じ表記にする。「force」にチェック（既定でオン）を入れると、期限内の判定も作り直す。チェックを外すと、期限切れ・古い判定基準のものだけを処理する
   - Issue からのリクエスト処理は強制の再実行をしない（すでに最新の判定があれば「すでにあります」と返信する）
3. 数分〜十数分で再生成・デプロイされる

すべての判定は 90 日たつと週次の処理で自動的に作り直されます（`generate.yml` の `STALE_DAYS`）。

### 4-3. 商品を手動で追加する（リクエストを待たずに載せる）

`data/products.txt` に1行ずつ追記して push する。

```
ロハピ
住化スミチオン乳剤,4962     ← 同名製品が多いものは登録番号を付ける
```

次の週次実行で判定されます。すぐ判定したい場合は 4-2 の手順で `only` に名前を入れて実行。

### 4-4. 掲載を取り下げる

判定ファイルを消すだけだと、週次処理が「未判定」とみなして作り直してしまうので、**元データも一緒に消す**。

1. `public/data/verdicts/<ID>.json` を削除（ID はサイトの URL `?id=` の値）
2. 元データを削除
   - リクエスト由来: `data/requests/<Issue番号>.json`（中に `"name"` があるので grep で探せる）
   - 手動追加: `data/products.txt` の該当行
3. commit・push → 自動でデプロイされ、サイトから消える

```bash
grep -l "スミチオン" data/requests/*.json
git rm public/data/verdicts/4962.json data/requests/4.json
git commit -m "掲載取り下げ: 住化スミチオン乳剤" && git push
```

---

## 5. 設定を変える

| 変えたいもの | 場所 | 反映方法 |
|---|---|---|
| フォームの説明文・ヘルプ文 | `gas/form-to-issue.gs` の `TEXT` | 5-1 |
| フォームの1日の受付上限（全体） | `gas/form-to-issue.gs` の `DAILY_LIMIT`（既定30） | 5-1 の push のみ |
| GitHub 側の回数制限 | `.github/workflows/request.yml` の `PER_USER_PER_DAY`（3）・`TOTAL_PER_DAY`（30）・`RUNS_PER_ISSUE`（1つのIssueで判定できる回数。3） | push |
| 週次の生成件数・作り直し間隔 | `.github/workflows/generate.yml` の `MAX_PER_RUN`（10）・`STALE_DAYS`（90） | push |
| 週次の実行日時 | `generate.yml` の `cron`（UTC表記。`0 18 * * 0` = 月曜3:00 JST） | push |
| 判定基準 | `src/domain/criteria/text.ts`（文章）と `src/domain/criteria/policy.ts`（プログラムの確認）。変えたら `version.ts` の版を上げる | push 後、版が上がると週次処理が古い判定を順に作り直す。急ぐ商品は 4-2 |
| 調査方針（プロンプト） | `src/application/research/verdict-prompt.ts` `criteria-prompt.ts` | push 後、4-2 で必要な商品を作り直す |
| NGワード | `src/domain/text.ts` の `NG_INPUT`（入力用）・`NG_OUTPUT`（出力用） | push |
| 判定に使うモデル | 環境変数 `CLAUDE_MODEL`・`GATE_MODEL`（既定値は `src/application/config.ts`） | push |

NGワードの注意: 出力用（`NG_OUTPUT`）に「殺す」「毒」など農薬の説明で普通に出る語を入れると、正当な判定まで公開されなくなります。暴力的な語は入力用（`NG_INPUT`）だけに入れてください。

### 5-1. Apps Script を更新する

フォームの URL や回答は変わりません。

```bash
cd gas
npx -y @google/clasp@3 push -f        # コードを送る（初回のみ npx @google/clasp login が必要）
npx -y @google/clasp@3 open-script    # エディタを開く
```

文言（`TEXT`）を変えた場合は、エディタで関数 **`updateForm`** を選んで「実行」する。
※ `setup` を再実行すると**新しいフォームが別に作られる**ので、作り直したいとき以外は実行しない
（作り直した場合は、新しい URL をリポジトリの Variables に登録し直す → 7章の表）。

---

## 6. トラブルシューティング

| 症状 | 確認すること | 対処 |
|---|---|---|
| フォームを送っても Issue ができない | script.google.com → プロジェクト → 左メニュー「実行数」で `onFormSubmit` のエラーを見る | `401 Bad credentials` → GitHub トークン期限切れ（7章）。ログに「1日の上限に達したため」→ 上限到達（日付が変わると回復。急ぐなら `DAILY_LIMIT` を上げる） |
| フォームを開くとログイン画面になる | フォームの編集画面の「公開」状態 | 「公開」→ 回答者を「リンクを知っている全員」に |
| Issue はできたが判定が動かない | Actions タブの「判定リクエストの受付」が skipped か | Issue に「判定リクエスト」ラベルが付いているか確認。付け直す（外して付ける）と起動する |
| 判定が「回数制限」で止まった（Issue が開いたまま「上限」ラベル） | Issue のコメント | 24時間の上限、または1つのIssueで3回まで。所有者が `approved` を付ければ再実行できる（付けると「上限」ラベルは外れる） |
| Actions が `401` / `authentication` で失敗 | ログの「判定」ステップ | Claude Code トークン期限切れ（7章） |
| Actions が農水省サイトのエラーで失敗 | ログに `FAMIC` / `HTTP 5xx` | 一時的ならしばらくして `approved` で再実行。続く場合はサイト側の構造変更の可能性 → `src/infrastructure/famic.ts` の修正が必要 |
| 判定は公開されたのにサイトに出ない | Actions の「GitHub Pages へデプロイ」が成功しているか | 失敗していれば手動で再実行。成功していればブラウザを再読み込み（キャッシュ） |
| サイトが「読み込み中」のまま／エラー表示 | `https://keganokami.github.io/soil-safe-pesticide/data/index.json` が開けるか | 開けなければデプロイを再実行 |
| 週次の生成が「上限に達したため残りは次回」 | 正常動作 | 急ぐなら手動実行で `max_per_run` を増やす |
| Max の利用枠を使い切った | Actions が rate limit 系で失敗 | 枠の回復を待つ。`MAX_PER_RUN` を減らす |

ログの見方: GitHub → Actions → 該当の実行 → ジョブ → 各ステップを開く。
判定の各段階の結果は「判定」ステップのログ（と実行ページの Summary）に、`✅` 公開 / `⚠️` 候補複数・取得失敗 / `🚫` ゲートで除外 / `⚖️` 基準によるプログラムの補正 / `❌` エラー の印付きで出ます。

---

## 7. 秘密情報・設定の一覧と更新

| 名前 | 置き場所 | 用途 | 期限・更新方法 |
|---|---|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | GitHub → Settings → Secrets and variables → Actions → **Secrets** | Actions から Claude Code（Max プラン）を使う | 約1年。ローカルで `claude setup-token` を実行し、出たトークンで Secret を上書き |
| `GITHUB_TOKEN` | Apps Script → プロジェクトの設定 → **スクリプト プロパティ** | フォームから Issue を作る | 作成時に選んだ期限（既定約1年）。下の手順で作り直す |
| `REQUEST_FORM_URL` | GitHub → … → Actions → **Variables** | サイトのリクエストボタンの飛び先 | フォームを作り直したときだけ変更 → デプロイ再実行 |
| `REQUEST_FORM_NAME_ENTRY` | 同上 | 検索語をフォームに引き継ぐ（`entry.671073678`） | 同上 |
| `FEEDBACK_FORM_URL` | 同上 | フッターの「ご意見・ご要望」リンク（未設定なら非表示） | 変更したらデプロイ再実行 |

**GitHub トークン（フォーム用）の作り直し**

1. 入力済みリンクを開く:
   https://github.com/settings/personal-access-tokens/new?name=soil-safe-form&target_name=keganokami&expires_in=366&issues=write
2. Repository access → Only select repositories → `soil-safe-pesticide`、権限が **Issues: Read and write** だけであることを確認 →「Generate token」
3. Apps Script のスクリプト プロパティ `GITHUB_TOKEN` の値を新しいトークンに置き換えて保存
4. 古いトークンを GitHub の設定画面で削除

トークンはチャット・Issue・コードに貼らないこと。漏れた場合はすぐ GitHub の設定画面で削除して作り直す。

---

## 8. ラベル一覧

| ラベル | 意味 | 誰が付けるか |
|---|---|---|
| `判定リクエスト` | 判定リクエストの Issue。**付与されると判定が起動する** | テンプレート／フォームが自動で |
| `フォーム経由` | Google フォームから作られた Issue（所有者の回数制限免除を適用しない） | フォームが自動で |
| `要確認` | 候補が複数・失敗などで保留。この状態で本文を編集すると再判定 | Actions が自動で |
| `対象外` | 農薬と無関係・不適切な入力として却下済み | Actions が自動で |
| `上限` | 回数制限で保留中（Issue は開いたまま）。確認後に `approved` で再実行、または手で外す | Actions が自動で（ラベルが無ければ作る） |
| `approved` | 付けると同じ内容で再判定（所有者が付けたときは回数制限の手動解除にもなる） | **管理者が手動で** |
| `依存関係の更新` | Renovate が作った更新PR | Renovate が自動で |
| `脆弱性` | 既知の脆弱性を直す更新PR（優先して確認） | Renovate が自動で |

---

## 9. 費用

- GitHub（Pages・Actions）: 公開リポジトリなので無料
- Google フォーム・Apps Script: 無料
- Claude: Max プランの利用枠を消費（API 従量課金なし）。目安は1件あたり数分の Opus 利用。
  リクエストが急増したら `TOTAL_PER_DAY`・`DAILY_LIMIT`・`MAX_PER_RUN` を下げる

---

## 10. 農薬以外の資材（第7版）の運用

### 10-1. 第7版を出したあとの作業（初回だけ）

1. 変更を main に取り込む（Pages が自動でデプロイされる）
2. Apps Script を更新してフォームの文言を反映する
   ```bash
   cd gas
   npx -y @google/clasp@3 push -f
   npx -y @google/clasp@3 open-script
   ```
   エディタで関数 **`updateForm`** を実行する（フォームの URL・回答・entry ID は変わらない）
3. 判定記録のスプレッドシートを使う場合は、11章の手順で `setupSheetSync` を1回実行する
4. 版が 7 に上がったので、週次の生成（`MAX_PER_RUN`=10）で、全商品が10件ずつ順に再判定される。急ぐ商品は 4-2 の手順で `only` を指定する。再判定が終わるまで、結果ページには「以前の判定基準で作られています」と表示される

### 10-2. 木酢液など指定保留資材は、目的で結果が変わる

- 病害虫対策（リクエストの「使いたい作物・困っている虫や病気」に虫・病気の記載がある）なら使用NG、土づくりなら条件付きOK（農薬以外の資材の基準）。
- 判定ファイルは商品名ごとに1つなので、**先に来たリクエストの目的で決まる**。結果ページには、目的による違いを書いている。目的が違うリクエストが来たときは、4-2 の手順で `only` を指定して作り直す（その Issue のリクエストの内容で判定される）。

### 10-3. 国の扱いの確認（年1回）

指定保留資材の国の扱いは、最新の公式情報で確認する（`docs/CRITERIA.md` の「指定保留資材の国の扱い」と `docs/EXPERT_QUESTIONS.md` の9）。変更があれば `src/domain/criteria/text.ts`（`R_PENDING`・`PENDING_MATERIAL_NOTE`）を直し、版を上げる。

### 10-4. 基準の根拠と、必要に応じた専門家への確認

農薬以外の基準は、公的機関の資料などをもとに決めた基準です（根拠は `docs/EXPERT_QUESTIONS.md`）。必要に応じて専門家にも確認し、結果は「状態」に書きます。基準を変えるときは版を上げます。

---

## 11. 判定記録のスプレッドシート（`gas/sheet-sync.gs`）

このアプリの判定を承認の記録として、Google スプレッドシートにも残します。Apps Script が公開サイトの判定データ（`data/index.json`）を読みに行くので、GitHub 側に新しい秘密情報は要りません。

| シート | 内容 |
|---|---|
| 現在の判定 | 商品ごとに1行（ID が鍵）。ID・商品名・区分・種類・登録番号・判定・状態（掲載中／掲載終了）・判定日（JST）・基準の版・結果ページURL・最終同期日時。掲載が終わった商品は状態が「掲載終了」になる（行は消さず、最後の判定を残す） |
| 履歴 | 前回から変わった行だけを追記。記録日時・ID・商品名・区分・判定・基準の版・判定日・変化（新規・判定変更・再判定・掲載終了） |

手順:

1. `gas/` を `clasp push` する（`form-to-issue.gs` と同じプロジェクトに入る）
2. エディタで関数 **`setupSheetSync`** を1回実行し、権限を許可する。スプレッドシート「菜園で使える？資材チェック 判定記録」が作られ、ID がスクリプト プロパティ `SHEET_ID` に保存され、毎日1回の同期（`syncVerdicts`）のトリガーが登録される（すでにあれば重複して作らない）
3. 実行ログに出るスプレッドシートの URL を開き、**共有は手動で設定する**（閲覧者を限る）
4. すぐ同期したいときは、関数 `syncVerdicts` を実行する（何回実行しても同じ結果。履歴は変化があったときだけ増える）

注意:
- `SHEET_ID` はリポジトリに書かない（スクリプト プロパティにだけ置く）
- `SHEET_ID` のスプレッドシートが開けないとき（削除した場合など）、`setupSheetSync` は自動では作り直さずエラーにする。作り直すときだけ、関数 **`recreateSheetSync`** を実行する（新しく作って `SHEET_ID` を更新する。履歴は引き継がれない）
- `gas/sheet-sync.gs` の列の並びを変えたときも、既存のシートとずれるため `recreateSheetSync` で作り直す（古いシートは必要なら手動で残す）
- 取得に失敗したときや、判定データが空のときは、全件を「掲載終了」にしないよう同期を中止する（実行ログにエラーが残る）
- `form-to-issue.gs` の `setup` は、送信トリガーだけを作り直す（同期のトリガーは消えない）
- スプレッドシートの名前・列に場所の情報は入れない

---

## 12. ライブラリの自動更新と脆弱性の管理（Renovate）

設定はリポジトリ直下の `renovate.json`。無料の GitHub App「Mend Renovate」が、ライブラリ（npm）と GitHub Actions の更新PRを自動で作る。

### 12-1. 初回だけやること

1. https://github.com/apps/renovate を開き、Install → 「Only select repositories」でこのリポジトリだけを選ぶ
2. （推奨）Settings → Advanced Security（または Code security）で **Dependabot alerts を有効にする**。脆弱性の通知が届くようになる。Renovate は OSV（公開の脆弱性データベース）も見るので、無効でも脆弱性修正PRは作られる
3. **Dependabot security updates は無効のまま**にする（Renovate と同じPRが二重にできるため）
4. 数分後に「依存関係の更新ダッシュボード（Renovate）」という Issue が立てば動いている

### 12-2. いつ・何が来るか

| 種類 | いつ | マージ |
|---|---|---|
| 脆弱性の修正（`脆弱性` ラベル） | 見つかり次第すぐ | テストが通れば**自動** |
| 開発用ツール（eslint・TypeScript・tsx・型定義・Tailwind など）のパッチ・マイナー更新 | 毎週土曜 0〜9時 | テストが通れば**自動** |
| GitHub Actions のパッチ・マイナー更新、ハッシュ固定 | 毎週土曜 0〜9時 | テストが通れば**自動** |
| lockfile の更新（間接的に使っているライブラリの更新） | 毎月1日 0〜9時 | テストが通れば**自動** |
| Next.js・React・cheerio の更新、すべてのメジャー更新 | 毎週土曜 0〜9時 | **手動**（12-3） |

- 公開から3日たっていない版は使わない（乗っ取られた版をすぐ取り込まないため）。脆弱性の修正は待たない
- 自動マージは「テスト」ワークフロー（テスト・lint・ビルド）が緑のときだけ。赤なら PR が開いたまま残る
- main に入るとふつうの push と同じく GitHub Pages に自動デプロイされる
- 同時に開くPRは5本まで。残りはダッシュボード Issue に一覧が出て、チェックを入れるとすぐ作られる

### 12-3. 手動マージのPRの確認のしかた

1. PR の「テスト」が緑か確認する（赤なら 12-4）
2. PR 本文の Release Notes で、破壊的変更（Breaking changes）が無いか見る
3. 心配なときはローカルで確かめる: `gh pr checkout <番号>` → `npm ci` → `export NODE_OPTIONS=` → `npm test` → `npm run dev` で画面を見る
4. 問題なければ PR を Squash merge する

### 12-4. うまくいかないとき

- **テストが赤**: その版で何かが壊れている。直せないときは PR をそのまま閉じる（Renovate は同じ版のPRを作り直さない。次の版が出たらまた来る）
- **特定の版を当面見送りたい**: PR を閉じるか、`renovate.json` の `packageRules` に `"allowedVersions"` を足す
- **PR がコンフリクト**: PR 本文のチェックボックス「rebase/retry」に印を付けると作り直される
- 動作の記録は https://developer.mend.io/ の「Renovate」→ このリポジトリで見られる

