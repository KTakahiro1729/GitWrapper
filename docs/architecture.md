# 技術アーキテクチャ

対象: フェーズ1 MVP（[requirements.md](requirements.md) の F-01〜F-08）。
API の入出力は [api-contract.md](api-contract.md) と `lib/types.ts` を正とする。

## 1. 技術スタック

| レイヤ | 採用技術 | 補足 |
|---|---|---|
| Web アプリ | Next.js（App Router）+ React 19 + TypeScript | 画面と API ルート（`app/api/`）を単一アプリで提供 |
| データベース | SQLite（better-sqlite3） | 単一ファイル（`DATABASE_PATH`）。クローズドβ規模には十分 |
| GitHub 連携 | GitHub App（Octokit: `@octokit/rest` + `@octokit/auth-app`） | installation token 方式。`lib/github.ts` |
| ホスティング（ユーザーサイト） | Cloudflare Pages | 公式 Cloudflare GitHub App による Git 連携。本サービスは Cloudflare の認証情報を預からない |
| サマリー生成 | Anthropic API（`SUMMARY_MODEL`） | F-08 のみ。キー未設定時はフォールバック動作 |
| メール | SMTP（`lib/mailer.ts`） | 未設定時は console 出力にフォールバック |
| バリデーション | zod | API 入力の検証 |

注: 「Cloudflare Pages」は**ユーザーのサイト**のホスティング先である。本サービス自体のホスティング先はフェーズ1では任意（SQLite を使うため、永続ディスクを持つ Node.js 実行環境を想定）。

## 2. 認証フロー（GitHub App OAuth → cookie セッション）

GitHub App は「アプリとしての認証（installation token）」と「ユーザー認証（OAuth）」の両方を提供する。本サービスは両方を使う。

```
[ログイン]
1. ユーザー → GET /api/auth/login
2. GitHub App の OAuth 認可画面へリダイレクト
3. GitHub → GET /api/auth/callback?code=...
4. code をアクセストークンに交換し、GitHub ユーザー情報を取得
5. users 行を作成/更新し、署名付き HTTP-only cookie セッションを発行（lib/session.ts、鍵は SESSION_SECRET）
6. wizard 未完了なら /wizard、完了済みなら /dashboard へ

[インストール（リポジトリ操作権限の取得）]
1. ウィザード Step2 で GitHub App のインストール画面（リポジトリ選択）へ誘導
2. installation Webhook（または callback の installation_id）で users.installation_id を保存
3. 以後のリポジトリ操作は installation token（App の秘密鍵から都度発行、lib/github.ts）で実行
```

ポイント:

- ユーザーの OAuth アクセストークンには依存せず、リポジトリ操作は installation token で行う。権限はユーザーがインストール時に選択したリポジトリに限定される（F-01-3, NFR-1）
- セッション cookie は HTTP-only + 署名付き。サーバー側にセッションストアは持たない

## 3. データモデル（SQLite）

`lib/db.ts`。テーブルは5つ。TypeScript 上の表現は `lib/types.ts` を参照。

### users
ユーザーとウィザード進捗。`User` 型に対応。

- `id`, `github_login`, `github_user_id`, `email`
- `ai_service`（`claude-code` | `codex`。F-02-4）
- `installation_id`（GitHub App の installation。連携完了後に設定）
- `wizard_step`（`github-account` … `first-site` | `done`。中断・再開用）
- `cloudflare_linked`（F-02-2 の自己申告フラグ）
- `email_notifications`, `created_at`

### sites
サイト = 1 GitHub リポジトリ + 1 Cloudflare Pages プロジェクト。`Site` 型に対応。

- `id`, `user_id`, `display_name`（日本語可）, `repo_name`, `repo_full_name`, `template_id`
- `published_url`（`*.pages.dev` 等。Cloudflare 連携完了までは null）
- `deploy_status`（`published` | `updating` | `error` | `unknown`。F-06-1）
- `last_published_at`, `created_at`

### operation_logs
破壊的操作の監査ログ（NFR-6）。`OperationLog` 型に対応。

- `action`: `merge` | `close` | `revert` | `delete-site` | `create-site`
- `detail`（対象PR番号やSHA等）, `user_id`, `site_id`, `created_at`

### wizard_events
ウィザードの離脱計測（F-02-3）。ステップ到達/完了イベントを追記のみで記録する。

### summaries_cache
F-08 のサマリーキャッシュ。PR（repo + PR番号 + head SHA）単位で生成済みサマリーを保存し、AI API の再呼び出しを防ぐ（NFR-2）。日次上限は `SUMMARY_DAILY_LIMIT`。

## 4. Webhook フロー

`POST /api/webhooks/github`（GitHub App の Webhook。署名検証必須: `GITHUB_WEBHOOK_SECRET`、`@octokit/webhooks-methods`）。

| イベント | 処理 |
|---|---|
| `installation` | `users.installation_id` の保存/削除。ウィザード Step2 の完了検知 |
| `pull_request` (opened) | 「届いた変更」の到着。サマリー生成（F-08: PR本文に日本語要約があればそれを使用、なければ Anthropic API、それも不可なら PR タイトル）→ メール通知（F-07） |
| `pull_request` (closed) | 一覧の更新（マージ/クローズの反映） |
| `deployment_status` | Cloudflare Pages のデプロイ結果を受信。成功→ `deploy_status=published`・`published_url` 更新・公開完了メール。失敗→ `deploy_status=error`・復旧プロンプト付き通知（F-06-4） |

Webhook が受信できない環境（ローカル開発等）向けに、PR 一覧はオンデマンド取得（`GET /api/sites/:id/proposals` が GitHub API を直接参照）でも成立する設計とする（F-05-1 の「なければポーリング」に対応）。

プレビューURL（お試しページ）は、Cloudflare GitHub App が PR に作成する deployment / コミットステータスから取得する。取得方法の確実性はフェーズ0で検証する（[phase0-verification.md](phase0-verification.md)）。

## 5. 主要フロー

### サイト作成（F-03）
1. `POST /api/sites` — displayName から英数字のリポジトリ名を生成
2. テンプレートリポジトリ（`TEMPLATE_REPO_OWNER` 配下、generate from template）からユーザーアカウント配下にリポジトリ作成
3. main へのブランチ保護（直接 push 禁止）を自動設定 — AI がプロンプト制約を破っても main を守る（要件§12）
4. ユーザーを Cloudflare 連携手順（[cloudflare-setup.md](cloudflare-setup.md)）へ案内

### 変更の反映（F-05）/ 巻き戻し（F-06-3）
- 反映 = squash merge。取り下げ = PR クローズ。いずれも operation_logs に記録
- 巻き戻し = 対象マージコミットの revert PR を自動作成して即マージ（履歴が残り、Cloudflare 側は通常のデプロイとして処理される）

## 6. NFR-1〜6 への対応方針

| NFR | 対応 |
|---|---|
| NFR-1 セキュリティ | installation token は都度発行し永続保存しない（保存するのは installation_id のみ）。App の秘密鍵・各種シークレットは環境変数管理。権限は App インストール時に対象リポジトリへ限定。Cloudflare の認証情報は預からない（公式App連携方式）。Webhook は署名検証必須。セッションは署名付き HTTP-only cookie |
| NFR-2 コスト | GitHub API・Cloudflare とも無料枠内。AI API 呼び出しは F-08 のみで、PR本文の日本語要約を優先して呼び出し自体を省略（F-08-2）＋ summaries_cache ＋ `SUMMARY_DAILY_LIMIT` で上限管理 |
| NFR-3 可用性 | 下記「本サービス停止時」参照 |
| NFR-4 言語 | 全UI・メール・エラーメッセージを日本語のみで実装 |
| NFR-5 UX | Git 用語は UI に出さない（`lib/terms.ts` に対応表を集約し、そこからのみ参照）。エラーは `ApiError.message` に「次にやること」を必ず含める。復旧プロンプト（`recoveryPrompt`）を添付できる |
| NFR-6 監査性 | merge / close / revert / create-site / delete-site を operation_logs に記録 |

## 7. 本サービス停止時もユーザーサイトは無事（NFR-3）

本サービスは公開経路上に存在しない。データと配信の実体はすべてユーザー自身のアカウント側にある。

```
公開経路:  GitHub リポジトリ（ユーザー所有） → Cloudflare GitHub App → Cloudflare Pages（配信）
本サービス: 上記に対する「操作UI」でしかない（経路外）
```

- コードはユーザーの GitHub アカウント配下のリポジトリにある（サイト削除もサービス上の登録解除のみで、リポジトリは消さない）
- デプロイは Cloudflare と GitHub の直接連携（公式 Cloudflare GitHub App）で動く。本サービスのサーバーはデプロイに関与しない
- 本サービスが停止しても: 公開中のサイトは配信され続ける。GitHub 上で直接 PR をマージすれば更新もできる（= GitHub の本格利用へ「卒業」できる）
- 失われるのは本サービスの UI（プロンプト生成、日本語サマリー、履歴表示等）のみ
