# API契約（フェーズ1 MVP）

UI（クライアントコンポーネント）とサーバー（`app/api/`）の間の契約。
型は `lib/types.ts` を正とする。エラーは常に `ApiError` 形（HTTP 4xx/5xx）。

## 認証・セッション

- セッションは署名付きHTTP-only cookie（`lib/session.ts`）
- `GET  /api/auth/login` — GitHub App の OAuth 認可画面へリダイレクト
- `GET  /api/auth/callback?code=...` — OAuthコールバック。ユーザー作成/ログイン後 `/wizard` か `/dashboard` へ
- `POST /api/auth/logout` — セッション破棄
- `GET  /api/me` — `{ user: User | null }`
- `PATCH /api/me` — body: `{ emailNotifications: boolean }`。設定の更新（F-07）。返り値 `{ user: User }`

## ウィザード（F-02）

- `POST /api/wizard/step` — body: `{ step: WizardStep | "done" }`。進捗保存（中断・再開/離脱計測用）
- `POST /api/wizard/ai-service` — body: `{ aiService: AiService }`
- `POST /api/wizard/cloudflare-linked` — body: `{ linked: true }`（自己申告。F-02-2）

## サイト（F-03, F-06）

- `GET  /api/templates` — `{ templates: SiteTemplate[] }`
- `GET  /api/sites` — `{ sites: Site[] }`
- `POST /api/sites` — body: `{ displayName: string; templateId: string; visibility?: "private" | "public" }`
  - リポジトリ名は displayName から自動生成（英数字化）。テンプレートから生成し、ブランチ保護を設定
  - 返り値: `{ site: Site }`
- `GET  /api/sites/:id` — `{ site: Site }`
- `DELETE /api/sites/:id` — サービス上の登録を解除（リポジトリ自体は削除しない。資産はユーザーに残す）
- `GET  /api/sites/:id/history` — `{ history: HistoryEntry[] }`（F-06-2）
- `POST /api/sites/:id/revert` — body: `{ sha: string }`。revert PR を自動作成し即マージ（F-06-3）

## 届いた変更（F-05）

- `GET  /api/sites/:id/proposals` — `{ proposals: ChangeProposal[] }`（オープンPR一覧、日本語サマリー・プレビューURL付き）
- `POST /api/sites/:id/proposals/:number/merge` — squash merge（F-05-3）
- `POST /api/sites/:id/proposals/:number/close` — クローズ（F-05-4）
- `GET  /api/sites/:id/proposals/:number/diff` — `{ diff: string }`（詳細画面の任意表示用。F-05-5）

## プロンプト生成（F-04）

- `POST /api/sites/:id/prompt` — body: `{ request: string; templateKey?: string }`
  - 返り値: `{ prompt: string; openUrl: string }`（openUrl は選択済みAIサービスの新規セッションURL）
  - 生成ロジックは `lib/prompt.ts`（純関数。テスト対象）

## Webhook

- `POST /api/webhooks/github` — GitHub App の Webhook（pull_request, deployment_status, installation）。
  署名検証必須（`GITHUB_WEBHOOK_SECRET`）。PR到着/公開完了/失敗でメール通知（F-07）

## 実装上の取り決め

- サーバー側モジュール構成:
  - `lib/db.ts` — SQLite（better-sqlite3）。テーブル: users, sites, operation_logs, wizard_events, summaries_cache
  - `lib/session.ts` — cookieセッション
  - `lib/github.ts` — Octokit ラッパー（installation token、リポジトリ生成、PR操作、revert、ブランチ保護）
  - `lib/prompt.ts` — プロンプト組み立て（純関数）
  - `lib/summary.ts` — F-08。PR本文に日本語要約があればそれを使い、なければ Anthropic API（キー未設定時はタイトルをそのまま使う）
  - `lib/mailer.ts` — SMTP未設定時は console 出力にフォールバック
- UI側は `fetch` でこれらを呼ぶ。エラー時は `ApiError.message` をそのまま表示してよい（平易な日本語保証はサーバー側の責務）
