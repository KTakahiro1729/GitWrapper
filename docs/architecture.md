# 技術アーキテクチャ（v0.2 ステートレス構成）

対象: フェーズ1 MVP（[requirements.md](requirements.md) の F-01〜F-08）。
UI↔クライアントライブラリ↔外部の契約は [client-contract.md](client-contract.md) と `lib/types.ts` を正とする。

v0.1 からの主な変更: サーバーAPI（app/api）・SQLite・Webhook受信・メール通知を全廃し、
「静的エクスポートSPA + ステートレスWorker 1本 + GitHub API直接呼び出し」の構成に移行した。

## 1. 設計原則: ステートレス（保存データゼロ）— 要件§4.5

- **データベースを持たない**: ユーザー情報・トークン・サイト情報を一切サーバーに永続化しない。表示に必要な情報（サイト一覧、PR一覧、履歴、デプロイ状態）はすべて GitHub API からその都度取得する（Single Source of Truth = GitHub）
- **トークンはクライアントのみに保持**: GitHubトークンはブラウザの localStorage に保存する（`lib/storage.ts` が唯一の窓口）。サーバーは交換処理で経由するのみで保存しない
- **サーバーはステートレスWorker 1本のみ**: client_secret を要する OAuth 認可コード交換／リフレッシュと、F-08 サマリー生成だけを Cloudflare Worker（`worker/`）で行う。Worker は結果をブラウザへ返すだけで何も記録しない
- **トークン消失時は再ログインで復元**: localStorage が消えても「GitHubでログイン」の再実行で即時復元（認可済み App の再認証は追加同意なしの1クリック）。外部バックアップは持たない
- **Cloudflare の認証情報は預からない**: デプロイは公式 Cloudflare GitHub App 連携に委譲する

この帰結として、本サービスが扱う秘密情報は「対象リポジトリに限定された GitHub トークン1種類・クライアント側のみ」となり、サーバー侵害・データ漏洩リスクを構造的に排除する。

## 2. 構成図と技術スタック

```
┌────────────────────── ブラウザ ──────────────────────┐
│  静的エクスポートSPA（Next.js output:"export" + React 19 + TS）│
│  ・localStorage: トークン / AIサービス選択 / ウィザード進捗       │
│  ・lib/github-client.ts / lib/auth.ts / lib/polling.ts       │
└───────┬──────────────────────────────┬───────────────┘
        │ (a) GitHub API 直接呼び出し       │ (b) Worker 呼び出し
        │     Authorization: Bearer        │     OAuthコード交換 /
        │     <user-to-server token>       │     リフレッシュ / サマリーのみ
        ▼                                  ▼
  GitHub API（api.github.com）      ステートレスWorker（worker/）
  リポジトリ作成・PR操作・履歴・        Cloudflare Worker 1本。
  デプロイ状態のポーリング              client_secret / ANTHROPIC_API_KEY
                                       は wrangler secret。何も保存しない

ユーザーのGitHubリポジトリ（topic "jibun-site"）
  │ 公式 Cloudflare GitHub App による Git 連携
  ▼
Cloudflare Pages（マージ→自動デプロイ、PRごとのプレビューURL）
```

| レイヤ | 採用技術 | 補足 |
|---|---|---|
| フロントエンド | Next.js（App Router, `output: "export"`）+ React 19 + TypeScript | 全ページ "use client" の静的エクスポートSPA。APIルートなし。ホスティングは Cloudflare Pages を想定 |
| サーバー | Cloudflare Worker 1本（`worker/`） | `POST /oauth/token` / `POST /oauth/refresh` / `POST /summary` のみ。CORS は `ALLOWED_ORIGIN` のみ許可 |
| GitHub 連携 | GitHub API をブラウザから直接呼ぶ（`lib/github-client.ts`） | user-to-server トークン。Octokit 等の依存は持たず fetch 直（NFR-1b 依存最小化） |
| ホスティング（ユーザーサイト） | Cloudflare Pages | 公式 Cloudflare GitHub App による Git 連携。本サービスは Cloudflare の認証情報を預からない |
| サマリー生成 | Anthropic Messages API（Worker 経由・都度処理） | F-08 のみ。キー未設定時は 501 → クライアントがタイトルへフォールバック |
| データベース | **なし** | v0.2 で廃止。状態は GitHub（リポジトリ・PR・デプロイ）と localStorage のみ |

## 3. 認証フロー（GitHub App user-to-server トークン）

リポジトリ操作はすべて**ユーザーの user-to-server トークン**で行う（v0.1 の installation token 方式から変更）。サーバーが必要なのは client_secret を伴う認可コード交換だけであり、それを Worker が担う。

```
[ログイン]
1. ユーザーが「GitHubでログイン」→ lib/auth.ts の loginUrl()
   （client_id = NEXT_PUBLIC_GITHUB_CLIENT_ID, redirect_uri = ${origin}/callback）
2. GitHub の認可画面 → /callback?code=... に戻る
3. クライアントが Worker へ POST /oauth/token { code }
4. Worker が client_secret 付きで GitHub と交換し、
   { accessToken, expiresIn, refreshToken, refreshTokenExpiresIn } をそのまま返す（保存しない）
5. クライアントが storage.setTokens() で localStorage に保存
6. ウィザード未完了なら /wizard、完了済みなら /dashboard へ

[トークン更新（クライアント主導）]
- API 呼び出し前に lib/auth.ts の ensureAccessToken() が期限を確認し、
  期限切れなら Worker へ POST /oauth/refresh { refreshToken } → 新トークンを localStorage に上書き
- リフレッシュ不能（期限切れ・失効）なら null を返し、UI は再ログイン導線を出す（§4.5 フォールバック）

[インストール（リポジトリ操作権限の付与）]
- ウィザード Step2 で GitHub App のインストール画面
  （https://github.com/apps/<NEXT_PUBLIC_GITHUB_APP_SLUG>/installations/new）へ誘導
- user-to-server トークンで操作できるのは「ユーザーが App をインストールし選択したリポジトリ ∩ App の権限」
  に限定される（F-01-3, NFR-1）。installation token の発行や App 秘密鍵は使わない
```

ポイント:

- cookie セッションは持たない。「ログイン状態」= localStorage にトークンがあること。ユーザー情報（`Viewer`）も `GET /user` から都度取得する
- Worker は交換・更新の中継のみ。トークンが永続化される場所はユーザーのブラウザだけである

## 4. サイト発見方式（DBの代替）

v0.1 の `sites` テーブルの役割は GitHub 上のメタデータで代替する:

| DBが担っていた情報 | v0.2 での置き場所 |
|---|---|
| サイトの登録（どのリポジトリが本サービスのサイトか） | リポジトリの **topic `jibun-site`**。`listSites()` は viewer のリポジトリからこの topic を持つものを列挙する |
| 表示名（日本語可） | リポジトリの **description** に保持 |
| 公開URL・デプロイ状態・最終更新 | GitHub Deployments API（後述§5）から都度取得 |
| サイト削除（登録解除） | topic `jibun-site` を外すだけ。リポジトリは消さない |

サイト作成（F-03）のフロー: テンプレートリポジトリ（`NEXT_PUBLIC_TEMPLATE_REPO_OWNER`/`jibun-site-template-<id>`）から generate → topic `jibun-site` 付与 → description に表示名 → main のブランチ保護を設定（失敗しても続行。要件§12の安全網）。

## 5. デプロイ状態・PRの取得（ポーリング。Webhookなし）

Webhook はサーバー側の受信・保存を要するため v0.2 では使用しない。すべてクライアントからの GitHub API ポーリングで代替する。

- **デプロイ状態（F-06-1）**: Cloudflare GitHub App がリポジトリに作成する **GitHub Deployments** を参照する。最新 production deployment の status から `published / updating / error` を判定し、`environment_url` を公開URL（`*.pages.dev`）として表示する
- **PR一覧（F-05-1）**: オープンPRを一覧取得。プレビューURL（お試しページ）は Cloudflare App が PR に書き込むコメント/本文中の `*.pages.dev` URL を抽出する
- **通知（F-07）**: 新PR到着・公開完了/失敗は画面表示中のポーリングで検知し画面内通知する。メール等のプッシュ通知は持たない（補完として GitHub 標準の通知メールをウィザードで案内する。F-07-3）
- **ポーリング制御（`lib/polling.ts`）**: `document.hidden` で停止、`focus`/`visibilitychange` で即時再取得。プロンプトコピー直後（AIへの依頼直後）は fast モード（例: 10秒。通常30秒）でPR到着を待ち受ける（F-07-2）

## 6. 主要フロー

### 変更の反映（F-05）/ 巻き戻し（F-06-3）
- 反映 = squash merge（`mergeProposal`）。取り下げ = PR クローズ（`closeProposal`）
- 巻き戻し = 対象マージコミットの revert PR を自動作成して即マージ（`revertTo`。親treeへ戻す方式）。履歴が残り、Cloudflare 側は通常のデプロイとして処理される
- 操作ログは保存しない。これらの操作は GitHub のコミット履歴・PR履歴に本質的に記録される（NFR-6）

### サマリー生成（F-08）
`lib/summary-client.ts`: ①PR本文の日本語要約を抽出（API呼び出し省略。F-08-2）→ ②Worker `POST /summary`（Anthropic API・都度処理・入出力保存なし）→ ③PRタイトルへフォールバック。sessionStorage で headSha 単位にキャッシュし再呼び出しを防ぐ。

## 7. NFR への対応表

| NFR | 対応 |
|---|---|
| NFR-1 トークン管理 | トークンは localStorage のみ（`lib/storage.ts`）。サーバー（Worker）は交換の中継のみで保存しない。権限は GitHub App のインストール対象リポジトリに限定。client_secret / ANTHROPIC_API_KEY は wrangler secret で Worker にのみ置く。Cloudflare の認証情報は預からない |
| NFR-1b XSS対策 | localStorage 保持の前提条件。①外部スクリプト・外部フォント禁止（fetch 先は GitHub API と Worker のみ）②`public/_headers` で厳格CSP配布（`connect-src 'self' https://api.github.com <WORKER_URL>` 等。詳細は [client-contract.md](client-contract.md)）③外部由来テキスト（PRタイトル・説明文等）は React の通常レンダリングのみ、`dangerouslySetInnerHTML` 禁止、diff も `<pre>{text}</pre>` ④依存は next/react/react-dom のみに最小化 |
| NFR-2 コスト | 静的ホスティング＋Worker 無料枠で固定費ほぼゼロ（DBレス）。GitHub API はユーザー自身のトークンで無料枠。AI API は F-08 のみで、PR本文要約の優先（F-08-2）＋sessionStorage キャッシュで呼び出し自体を例外ケースに抑える |
| NFR-3 可用性 | 本サービスは公開経路（GitHub → Cloudflare App → Pages）の外にある操作UIにすぎず、停止してもユーザーサイトは配信され続ける。さらにDBレスのため、本サービス復旧＝ユーザー状態の完全復元（失われる状態が存在しない）。GitHub 上で直接PRをマージすれば更新も可能（「卒業」経路） |
| NFR-6 監査性 | 操作ログを保存しない。マージ・リバート等の履歴は GitHub 側（コミット・PR履歴）に本質的に記録されるため、監査は GitHub に委譲する |
| NFR-7 レート制限 | 下記§8 参照 |

（NFR-4 言語: 全UI・エラーメッセージを日本語のみで実装。NFR-5 UX: Git用語は `lib/terms.ts` の対応表からのみ参照、エラーは `AppError.message` に「次にやること」を必ず含め、復旧プロンプト `recoveryPrompt` を添付できる）

## 8. GitHub API レート制限設計（NFR-7）

クライアント直接呼び出しはユーザー自身のトークンを使うため、レート制限枠は**ユーザー単位**（認証済み 5,000 req/時）であり、サービス全体で共有枠を食い合わない。その上で:

- **条件付きリクエスト（ETag）**: GET系は前回応答の ETag を `If-None-Match` で送る。`304 Not Modified` はレート制限を消費せず、クライアントはメモリキャッシュを返す（`lib/github-client.ts`）
- **画面非表示時のポーリング停止**: `document.hidden` の間はポーリングを止め、`visibilitychange`/`focus` で即時再取得する（`lib/polling.ts`）
- **間隔の使い分け**: 通常30秒、AIへの依頼直後のみ fast（例:10秒）に短縮（F-07-2）
- 403（rate limit）時は `AppError` に翻訳し「しばらく待ってからお試しください」を案内する

通常利用（1ユーザー・数サイト・30秒間隔）では消費は枠の数%に収まり、余裕が大きい（要件§12）。
