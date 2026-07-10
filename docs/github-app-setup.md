# GitHub App 作成・設定手順（運営者向け）

本サービスは GitHub App を第一候補の認証方式とする（要件§9.1。リポジトリ単位の権限付与・Webhook標準対応のため）。この手順で App を作成し、得られた値を `.env` に設定する。

> 権限は F-01-3（最小権限）の方針に従う。「全リポジトリへの読み書き」を要求しない。以下に挙がっていない権限・イベントは追加しないこと。
> なお、権限セットの実機検証はフェーズ0の検証3（[phase0-verification.md](phase0-verification.md)）で行う。検証結果により本書を更新する。

## 1. App の新規作成

1. GitHub にログインし、Settings → Developer settings → **GitHub Apps** → **New GitHub App**
2. 基本情報を入力:
   - **GitHub App name**: 例 `jibun-site`（この slug を `.env` の `GITHUB_APP_SLUG` に設定。インストールURL `https://github.com/apps/<slug>/installations/new` に使われる）
   - **Homepage URL**: サービスの公開URL（開発時は `http://localhost:3000` で可）

## 2. OAuth 設定（ユーザーログイン用）

「Identifying and authorizing users」セクション:

- **Callback URL**: `{APP_BASE_URL}/api/auth/callback`
  - 開発: `http://localhost:3000/api/auth/callback`
  - 本番URLと開発URLは Callback URL を複数登録して併用できる
- **Expire user authorization tokens**: 有効のままで可（ログイン時のユーザー識別にしか使わず、保存しないため）
- **Request user authorization (OAuth) during installation**: 有効にする（インストールとログインを1操作にまとめ、ウィザードStep2を短縮する）

## 3. Webhook 設定

- **Active**: 有効
- **Webhook URL**: `{APP_BASE_URL}/api/webhooks/github`
  - ローカル開発では `smee.io` 等のトンネルURLを設定する
- **Webhook secret**: `openssl rand -hex 32` 等で生成し、`.env` の `GITHUB_WEBHOOK_SECRET` にも同じ値を設定（署名検証は必須実装）

## 4. 権限（Repository permissions）— 最小権限方針（F-01-3）

| 権限 | レベル | 用途 |
|---|---|---|
| **Contents** | Read & Write | テンプレートからのリポジトリ生成・revert 用ブランチ作成・履歴（コミット）取得 |
| **Pull requests** | Read & Write | PR一覧・squash merge・クローズ・revert PR 作成（F-05, F-06-3） |
| **Administration** | Read & Write | リポジトリ作成時のブランチ保護設定（main への直接 push 禁止。要件§12） |

- **Organization permissions / Account permissions**: 何も付与しない
- 上記以外の Repository permissions も付与しない（Metadata: Read-only は必須として自動付与される）
- ユーザーは App インストール時に「Only select repositories」で対象リポジトリを選べる。本サービスはそれを前提に動作する（全リポジトリアクセスを要求しない）

## 5. Webhook イベント（Subscribe to events）

以下の3つのみチェックする:

- **Pull request** — 「届いた変更」の到着・クローズ検知（F-05-1）
- **Deployment status** — Cloudflare Pages のデプロイ結果検知（F-06-1, F-06-4、プレビューURL取得）
- **Installation** — 連携完了の検知・`installation_id` の保存・アンインストール検知

（Installation はイベント一覧の「Installation target」ではなく App のインストール/アンインストールに関するもの。表示されない場合、App 宛の installation 系イベントは既定で配信される）

## 6. その他の設定

- **Where can this GitHub App be installed?**: **Any account**（ユーザー各自のアカウントにインストールさせるため。「Only on this account」にしないこと）
- 作成を押して App を保存する

## 7. 資格情報の取得と `.env` への設定

App の設定ページ（General）で以下を取得する:

| `.env` のキー | 取得場所 |
|---|---|
| `GITHUB_APP_ID` | 「App ID」（数値） |
| `GITHUB_APP_SLUG` | App のURL末尾の slug（`https://github.com/apps/<slug>`） |
| `GITHUB_APP_CLIENT_ID` | 「Client ID」 |
| `GITHUB_APP_CLIENT_SECRET` | 「Client secrets」→ **Generate a new client secret**（表示は一度きり。即コピー） |
| `GITHUB_WEBHOOK_SECRET` | 手順3で自分が設定した値 |
| `GITHUB_APP_PRIVATE_KEY` | 下記参照 |

### 秘密鍵（Private key）の設定方法

1. 設定ページ下部の「Private keys」→ **Generate a private key** を押すと PEM ファイル（`*.private-key.pem`）がダウンロードされる
2. `.env` には PEM の内容を **改行を `\n` にエスケープした1行** で設定する:

   ```bash
   # 例: PEM を 1 行に変換して貼り付け
   awk 'NF {sub(/\r/, ""); printf "%s\\n", $0;}' your-app.private-key.pem
   ```

   ```dotenv
   GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----\n"
   ```

3. ダウンロードした PEM ファイルはリポジトリに置かない・コミットしない。使用後は安全な場所（パスワードマネージャ等）に保管する
4. 鍵が漏えいした疑いがある場合は、App 設定ページから新しい鍵を生成し、古い鍵を削除（revoke）して `.env` を差し替える

## 8. 動作確認

1. `.env` を設定して `npm run dev`
2. `GET /api/auth/login` からログイン → GitHub の認可画面 → `/wizard` または `/dashboard` に戻ればOAuth設定OK
3. `https://github.com/apps/<GITHUB_APP_SLUG>/installations/new` からテスト用アカウントにインストール → `installation` Webhook が届き `users.installation_id` が保存されればWebhook設定OK
4. テスト用リポジトリで PR を作成 → `pull_request` Webhook が届くことを確認

## 9. テンプレートリポジトリの準備（関連作業）

サイト作成（F-03）は generate from template 方式のため、`TEMPLATE_REPO_OWNER` のアカウント配下に `templates/` の各テンプレートに対応する**テンプレートリポジトリ**（Settings → Template repository にチェック）を用意しておくこと。
