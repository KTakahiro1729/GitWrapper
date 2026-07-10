# じぶんサイト（仮称）

**AIコーディング利用者向け GitHub/デプロイ簡略化サービス（MVP・v0.2 ステートレス構成）**

Claude Code / Codex などのAIコーディングサービスでWebサイトを作りたい非エンジニアのために、GitHub用語を一切見せないUIで「作る場所の用意」「変更の承認」「公開」の3点だけを提供するサービスです。コード編集機能は持たず、コード生成はユーザー自身のAIサブスク（BYO-LLM）に委譲します。ユーザーの資産（コード）はユーザー自身のGitHubアカウントに残ります。

詳細は [docs/requirements.md](docs/requirements.md)（要件定義書 v0.2）を参照してください。

## アーキテクチャ概略（v0.2: ステートレス・DBレス）

本サービスは**保存データゼロ**を設計原則とします（要件§4.5）。データベースはなく、サーバーは Cloudflare Worker 1本のみです。

```
ブラウザ（静的エクスポートSPA。Next.js output: "export"）
  │
  ├─(1) GitHub API を直接呼ぶ（Authorization: Bearer <user-to-server token>）
  │      リポジトリ作成・PR一覧/マージ/クローズ・履歴・デプロイ状態の取得すべて
  │
  └─(2) ステートレスWorker（worker/。Cloudflare Worker 1本）
         OAuth認可コード交換・トークンリフレッシュ・サマリー生成（F-08）のみ。
         client_secret を要する処理だけを中継し、何も保存しない

ユーザーのGitHubリポジトリ（= サイト）
  │  公式 Cloudflare GitHub App によるGit連携
  ▼
Cloudflare Pages（マージ→自動デプロイ、PRごとのプレビュー）

AIコーディングサービス（Claude Code Web / Codex）
  ← ユーザーが本サービス生成のプロンプトを貼り付け → PRを作成
```

- **DBなし**: サイト一覧・PR一覧・履歴はすべて GitHub API からその都度取得します（Single Source of Truth = GitHub）
- **トークンは localStorage のみ**: GitHubのアクセストークン/リフレッシュトークンはブラウザの localStorage にだけ保持し、サーバーには保存しません。消えても「GitHubでログイン」1クリックで復元できます
- **Webhook・メール通知なし**: PR到着やデプロイ結果は、画面表示中のクライアントからのポーリング（ETag活用・非表示時停止）で検知します（F-07, NFR-7）
- 本サービスは GitHub と Cloudflare の「仲介UI」に徹します。本サービスが停止しても、ユーザーのサイト公開（GitHub + Cloudflare Pages）は影響を受けません（NFR-3）
- サーバー側でAI APIを使うのは PR の日本語サマリー生成（F-08。Worker経由の都度処理）のみです

技術詳細は [docs/architecture.md](docs/architecture.md)、UI↔lib↔外部の契約は [docs/client-contract.md](docs/client-contract.md) を参照してください。

## セットアップ手順（開発者向け）

### 1. 環境変数の準備

```bash
cp .env.example .env
```

`.env` に設定するのは**クライアントに埋め込む公開値4つだけ**です（秘密情報は置きません）:

| キー | 内容 |
|---|---|
| `NEXT_PUBLIC_GITHUB_CLIENT_ID` | GitHub App の Client ID（公開情報） |
| `NEXT_PUBLIC_GITHUB_APP_SLUG` | GitHub App のスラッグ（インストールページURL用） |
| `NEXT_PUBLIC_WORKER_URL` | OAuth/サマリー用 Worker のURL（開発時は `http://localhost:8787`） |
| `NEXT_PUBLIC_TEMPLATE_REPO_OWNER` | テンプレートリポジトリのオーナー |

秘密情報（`GITHUB_CLIENT_SECRET` / `ANTHROPIC_API_KEY` 等）は Worker 側の環境変数（`wrangler secret`）で管理します。設定方法は [worker/README.md](worker/README.md) を参照してください。

### 2. GitHub App の作成

認証は **GitHub App の user-to-server トークン**を使います（リポジトリ単位の権限付与が可能なため。要件§9.1）。Webhook は使わないため、Webhook 設定は不要です。

作成手順の詳細は [docs/github-app-setup.md](docs/github-app-setup.md) を参照してください。

### 3. 起動

```bash
npm install
npm run dev          # フロントエンド（http://localhost:3000）
npm run worker:dev   # OAuth/サマリーWorker（http://localhost:8787。別ターミナルで）
```

そのほかのスクリプト:

```bash
npm run build          # 静的エクスポートのビルド
npm run typecheck      # 型チェック
npm test               # テスト（node --test）
npm run worker:deploy  # Worker のデプロイ
```

## ディレクトリ構成

```
app/            Next.js App Router（静的エクスポートSPA。全ページ "use client"。APIルートなし）
components/     UIコンポーネント
worker/         ステートレスWorker（OAuthコード交換・リフレッシュ・サマリー生成。worker/README.md 参照）
lib/            クライアントライブラリ（すべてブラウザで動く）
  types.ts        共有型定義（GitHub API応答/localStorageから組み立てる。契約の正）
  storage.ts      localStorage の一元管理（トークン・ウィザード進捗等の唯一の窓口）
  terms.ts        UI用語対応表（Git用語をUIに出さない。要件§6）
  ai-services.ts  AIサービス導線設定（URL等の外部化。要件§12）
  prompt.ts       AIプロンプト生成（F-04）
docs/           ドキュメント（下記参照）
public/         静的アセット（テンプレートのプレビュー画像、CSP用 _headers 等）
templates/      サイトテンプレート（お店 / ポートフォリオ / ブログ）
tests/          テスト
.env.example    環境変数の雛形（公開値のみ）
```

## docs/ 索引

| ドキュメント | 内容 |
|---|---|
| [requirements.md](docs/requirements.md) | 要件定義書（v0.2 ドラフト。正） |
| [client-contract.md](docs/client-contract.md) | UI↔クライアントライブラリ↔外部（GitHub API / Worker）の契約（旧 api-contract.md の後継） |
| [architecture.md](docs/architecture.md) | 技術アーキテクチャ（ステートレス原則、認証、サイト発見方式、ポーリング、NFR対応） |
| [github-app-setup.md](docs/github-app-setup.md) | 運営者向け: GitHub App 作成・設定手順 |
| [cloudflare-setup.md](docs/cloudflare-setup.md) | ユーザー向け: Cloudflare Pages 連携手順（ウィザードStep3の案内内容） |
| [phase0-verification.md](docs/phase0-verification.md) | フェーズ0 技術検証計画（要件§11） |
