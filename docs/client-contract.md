# クライアント契約（v0.2 ステートレス構成）

v0.2 ではサーバーAPI（app/api）と DB を廃止した。本書は旧 api-contract.md に代わり、
「UI ↔ クライアントライブラリ（lib/）↔ 外部（GitHub API / OAuth Worker）」の契約を定める。
型は `lib/types.ts`、localStorage は `lib/storage.ts` を正とする。

## 構成

- **フロントエンド**: Next.js 静的エクスポート（`output: "export"`）。全ページ "use client"。ホスティングは Cloudflare Pages を想定
- **OAuth Worker**(`worker/`): Cloudflare Worker 1本。client_secret を要する処理と F-08 サマリー生成のみ。何も保存しない
- **GitHub API**: ブラウザから直接呼ぶ（`Authorization: Bearer <user-to-server token>`）

## 環境変数（ビルド時に埋め込むクライアント公開値）

- `NEXT_PUBLIC_GITHUB_CLIENT_ID` — GitHub App の Client ID（公開情報）
- `NEXT_PUBLIC_GITHUB_APP_SLUG` — インストールページURL組み立て用
- `NEXT_PUBLIC_WORKER_URL` — OAuth Worker のURL（例 https://auth.example.workers.dev）
- `NEXT_PUBLIC_TEMPLATE_REPO_OWNER` — テンプレートリポジトリのオーナー

## OAuth Worker のエンドポイント（worker/ が実装）

すべて JSON。CORS は `ALLOWED_ORIGIN`（Worker環境変数）のみ許可。何も記録しない。

- `POST /oauth/token` — body `{ code: string }`
  - GitHub へ認可コードを client_secret 付きで交換し、そのまま返す:
  - `{ accessToken, expiresIn, refreshToken, refreshTokenExpiresIn }`（expires系は秒。GitHub Appのトークン有効期限設定が無効な場合は null）
- `POST /oauth/refresh` — body `{ refreshToken: string }` → 同上の形
- `POST /summary` — body `{ title: string; body: string; files: string[] }` → `{ summary: string }`
  - F-08-3: ANTHROPIC_API_KEY（Worker環境変数）で Anthropic Messages API を都度呼び出し。入出力は保存しない。キー未設定時は 501 を返しクライアントはタイトルへフォールバック

Worker 環境変数: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ALLOWED_ORIGIN`, `ANTHROPIC_API_KEY`(任意), `SUMMARY_MODEL`(任意)

## クライアントライブラリ（lib/）の公開インターフェース

### lib/auth.ts
- `loginUrl(): string` — GitHub 認可URL（client_id, redirect_uri = `${origin}/callback`）
- `handleCallback(code: string): Promise<void>` — Worker で交換し `storage.setTokens`
- `ensureAccessToken(): Promise<string | null>` — 期限内ならそのまま、期限切れならリフレッシュ、不能なら null（→UIは再ログイン導線）
- `logout(): void`

### lib/github-client.ts（すべてユーザートークンで GitHub API を直接呼ぶ）
- `getViewer(): Promise<Viewer>`
- `listSites(): Promise<Site[]>` — viewer のリポジトリのうち topic `jibun-site` が付いたもの。デプロイ状態は最新 production deployment の status から
- `getSite(repoName: string): Promise<Site>`
- `createSite(input: { displayName; templateId; visibility? }): Promise<Site>` — テンプレートから生成（`NEXT_PUBLIC_TEMPLATE_REPO_OWNER`/`jibun-site-template-<id>`）→ topic `jibun-site` 付与 → description に displayName → ブランチ保護（失敗しても続行）
- `deleteSiteRegistration(repoName): Promise<void>` — topic `jibun-site` を外すだけ（リポジトリは消さない）
- `listProposals(repoName): Promise<ChangeProposal[]>` — オープンPR。サマリーは lib/summary-client 経由。プレビューURLはPRコメント/本文の `*.pages.dev` 抽出
- `mergeProposal(repoName, number): Promise<void>` — squash merge
- `closeProposal(repoName, number): Promise<void>`
- `getProposalDiff(repoName, number): Promise<string>`
- `listHistory(repoName): Promise<HistoryEntry[]>` — main のマージコミット履歴
- `revertTo(repoName, sha): Promise<void>` — 親treeへ戻す revert PR を作成し即マージ（v0.1 の lib/github.ts と同じアルゴリズム。git履歴 fc73983 に実装あり）
- エラーは `AppError` に翻訳して throw（401→再ログイン誘導、403 rate limit→「しばらく待って」等）
- **NFR-7**: GET系は ETag を If-None-Match で送り、304ならメモリキャッシュを返す

### lib/summary-client.ts（F-08）
- `summarize(pr): Promise<string>` — ①PR本文から日本語要約抽出（v0.1 lib/summary.ts の抽出ロジック流用）→ ②Worker `/summary` → ③タイトル。sessionStorage で headSha 単位キャッシュ

### lib/polling.ts（NFR-7 / F-07）
- `usePolling(fn, { intervalMs, fastIntervalMs?, visibleOnly: true })` — document.hidden で停止、`focus`/`visibilitychange` で即時再取得
- F-07-2: プロンプトコピー直後は fast モード（例 10秒、通常 30秒）

## localStorage（lib/storage.ts が唯一の窓口）

| キー | 内容 |
|---|---|
| jibun.accessToken / jibun.accessTokenExpiresAt | user-to-server トークン |
| jibun.refreshToken / jibun.refreshTokenExpiresAt | リフレッシュトークン |
| jibun.aiService | "claude-code" \| "codex" |
| jibun.wizardStep | WizardStep \| "done" |
| jibun.cloudflareLinked | "1" \| "0" |

## ルーティング（静的エクスポート）

- `/` ランディング、`/callback` OAuthコールバック（code→auth.handleCallback→/wizard or /dashboard）
- `/wizard`、`/dashboard`、`/sites/new`、`/sites/[name]`（静的エクスポートのため動的セグメントは使わず `/site?name=<repoName>` のクエリ方式にする）、`/settings`

## セキュリティ（NFR-1b）

- 外部スクリプト・外部フォント禁止。fetch 先は GitHub API と Worker のみ
- `public/_headers` で CSP を配布: `default-src 'self'; connect-src 'self' https://api.github.com <WORKER_URL>; img-src 'self' https://avatars.githubusercontent.com data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'`
- 外部由来テキスト（PRタイトル等）は React の通常レンダリングのみ（dangerouslySetInnerHTML 禁止）。diff表示も `<pre>{text}</pre>`
