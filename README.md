# じぶんサイト（仮称）

**AIコーディング利用者向け GitHub/デプロイ簡略化サービス（MVP）**

Claude Code / Codex などのAIコーディングサービスでWebサイトを作りたい非エンジニアのために、GitHub用語を一切見せないUIで「作る場所の用意」「変更の承認」「公開」の3点だけを提供するサービスです。コード編集機能は持たず、コード生成はユーザー自身のAIサブスク（BYO-LLM）に委譲します。ユーザーの資産（コード）はユーザー自身のGitHubアカウントに残ります。

詳細は [docs/requirements.md](docs/requirements.md)（要件定義書）を参照してください。

## アーキテクチャ概略

```
ユーザー ──ブラウザ──> 本サービス（Next.js App Router + SQLite）
                         │  GitHub App（installation token）
                         ▼
                    ユーザーのGitHubリポジトリ（= サイト）
                         │  公式 Cloudflare GitHub App によるGit連携
                         ▼
                    Cloudflare Pages（マージ→自動デプロイ、PRごとのプレビュー）

AIコーディングサービス（Claude Code Web / Codex）
  ← ユーザーが本サービス生成のプロンプトを貼り付け → PRを作成
```

- 本サービスは GitHub と Cloudflare の「仲介UI」に徹します。本サービスが停止しても、ユーザーのサイト公開（GitHub + Cloudflare Pages）は影響を受けません（NFR-3）
- サーバー側でAI APIを使うのは PR の日本語サマリー生成（F-08）のみです

技術詳細は [docs/architecture.md](docs/architecture.md) を参照してください。

## セットアップ手順（開発者向け）

### 1. 環境変数の準備

```bash
cp .env.example .env
```

`.env` の各値を設定します。`SESSION_SECRET` は次で生成できます:

```bash
openssl rand -hex 32
```

### 2. GitHub App の作成

本サービスは OAuth ではなく **GitHub App** を第一候補の認証方式としています（リポジトリ単位の権限付与・Webhook標準対応のため）。要点:

1. GitHub の Settings → Developer settings → GitHub Apps → New GitHub App
2. 権限は最小限（F-01-3）: Contents / Pull requests / Administration（いずれもリポジトリ単位）
3. Webhook イベント: `pull_request`, `deployment_status`, `installation`
4. OAuth のコールバックURLに `{APP_BASE_URL}/api/auth/callback` を設定
5. App ID・Client ID/Secret・秘密鍵（PEM）・Webhook secret を `.env` に転記

詳細な手順は [docs/github-app-setup.md](docs/github-app-setup.md) を参照してください。

### 3. 起動

```bash
npm install
npm run dev
```

http://localhost:3000 で起動します。そのほかのスクリプト:

```bash
npm run lint       # Lint
npm run typecheck  # 型チェック
npm test           # テスト（node --test）
```

## ディレクトリ構成

```
app/            Next.js App Router（画面・APIルート）
docs/           ドキュメント（下記参照）
lib/            共有モジュール
  types.ts        共有型定義（API契約の正）
  terms.ts        UI用語対応表（Git用語をUIに出さない。要件§6）
  ai-services.ts  AIサービス導線設定（URL等の外部化。要件§12）
public/         静的アセット（テンプレートのプレビュー画像等）
templates/      サイトテンプレート（お店 / ポートフォリオ / ブログ）
.env.example    環境変数の雛形
```

## docs/ 索引

| ドキュメント | 内容 |
|---|---|
| [requirements.md](docs/requirements.md) | 要件定義書（v0.1 ドラフト） |
| [api-contract.md](docs/api-contract.md) | UI↔サーバー間のAPI契約 |
| [architecture.md](docs/architecture.md) | 技術アーキテクチャ（スタック、認証、データモデル、Webhook、NFR対応） |
| [github-app-setup.md](docs/github-app-setup.md) | 運営者向け: GitHub App 作成・設定手順 |
| [cloudflare-setup.md](docs/cloudflare-setup.md) | ユーザー向け: Cloudflare Pages 連携手順（ウィザードStep3の案内内容） |
| [phase0-verification.md](docs/phase0-verification.md) | フェーズ0 技術検証計画（要件§11） |
