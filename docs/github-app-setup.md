# GitHub App 作成・設定手順（運営者向け）

本サービスは GitHub App（**user-to-server トークン**）を第一候補の認証方式とする（要件§9.1。リポジトリ単位の権限付与が可能で、漏洩時の影響を限定できるため）。この手順で App を作成し、Client ID を `.env`（公開値）に、Client Secret を Worker の secret に設定する。

> 権限は F-01-3（最小権限）の方針に従う。「全リポジトリへの読み書き」を要求しない。以下に挙がっていない権限は追加しないこと。
> なお、権限セットの実機検証はフェーズ0の検証3（[phase0-verification.md](phase0-verification.md)）で行う。検証結果により本書を更新する。

## 1. App の新規作成

1. GitHub にログインし、Settings → Developer settings → **GitHub Apps** → **New GitHub App**
2. 基本情報を入力:
   - **GitHub App name**: 例 `jibun-site`（この slug を `.env` の `NEXT_PUBLIC_GITHUB_APP_SLUG` に設定。インストールURL `https://github.com/apps/<slug>/installations/new` に使われる）
   - **Homepage URL**: サービスの公開URL（開発時は `http://localhost:3000` で可）

## 2. OAuth 設定（ユーザーログイン用）

「Identifying and authorizing users」セクション:

- **Callback URL**: `<アプリのURL>/callback`（静的エクスポートSPAのため、APIルートではなくフロントのページ）
  - 開発: `http://localhost:3000/callback`
  - 本番URLと開発URLは Callback URL を複数登録して併用できる
- **Expire user authorization tokens**: **有効にすることを推奨**。有効にすると user-to-server トークンが短寿命（8時間）＋リフレッシュトークン（6か月）の運用になり、localStorage 漏洩時の被害を時間的に限定できる。クライアントは期限切れを検知して Worker 経由で自動更新する（[architecture.md](architecture.md) §3）。無効の場合、Worker の応答では expires 系が null になりトークンは無期限扱いになる
- **Request user authorization (OAuth) during installation**: 有効にする（インストールとログインを1操作にまとめ、ウィザードStep2を短縮する）

## 3. Webhook 設定 — **不要**

v0.2 では Webhook を使用しない（PR・デプロイ状態はクライアントのポーリングで取得する。要件§9.1）。

- **Active**: **チェックを外す（無効）**。Webhook URL は空欄でよい
- Webhook secret も不要。`Subscribe to events` も何も選択しない

## 4. 権限（Repository permissions）— 最小権限方針（F-01-3）

v0.1 と同じ権限セットだが、v0.2 では installation token ではなく **user-to-server トークン**でこれらの操作を行う。user-to-server トークンで操作できる範囲は「ユーザーが App インストール時に選択したリポジトリ ∩ 以下の App 権限」となる。

| 権限 | レベル | 用途 |
|---|---|---|
| **Contents** | Read & Write | テンプレートからのリポジトリ生成・revert 用ブランチ作成・履歴（コミット）取得 |
| **Pull requests** | Read & Write | PR一覧・squash merge・クローズ・revert PR 作成（F-05, F-06-3） |
| **Administration** | Read & Write | リポジトリ作成時のブランチ保護設定・topic の付与/削除（サイト発見方式。[architecture.md](architecture.md) §4） |

- **Organization permissions / Account permissions**: 何も付与しない
- 上記以外の Repository permissions も付与しない（Metadata: Read-only は必須として自動付与される）
- デプロイ状態の参照（Deployments API の読み取り）が上記に加えて Deployments: Read を要するかは検証3で確認する
- ユーザーは App インストール時に「Only select repositories」で対象リポジトリを選べる。本サービスはそれを前提に動作する（全リポジトリアクセスを要求しない）

## 5. その他の設定

- **Where can this GitHub App be installed?**: **Any account**（ユーザー各自のアカウントにインストールさせるため。「Only on this account」にしないこと）
- 作成を押して App を保存する

## 6. 資格情報の取得と設定先

App の設定ページ（General）で以下を取得する。**置き場所が値ごとに異なる**点に注意:

| 値 | 取得場所 | 設定先 |
|---|---|---|
| Client ID | 「Client ID」 | `.env` の `NEXT_PUBLIC_GITHUB_CLIENT_ID`（公開情報。ビルド時にクライアントへ埋め込まれる）と、Worker の環境変数 `GITHUB_CLIENT_ID` |
| App slug | App のURL末尾（`https://github.com/apps/<slug>`） | `.env` の `NEXT_PUBLIC_GITHUB_APP_SLUG` |
| Client Secret | 「Client secrets」→ **Generate a new client secret**（表示は一度きり。即コピー） | **Worker のみ**: `wrangler secret put GITHUB_CLIENT_SECRET`（手順は [../worker/README.md](../worker/README.md)）。**`.env` にもリポジトリにも置かない** |

- v0.2 では App の**秘密鍵（Private key）・App ID・Webhook secret は使用しない**（installation token を発行しないため）。生成する必要はなく、生成済みでもどこにも設定しない
- Client Secret が漏えいした疑いがある場合は、App 設定ページで新しい secret を生成して古い方を revoke し、`wrangler secret put` で差し替える

## 7. 動作確認

1. `.env` を設定して `npm run dev`、別ターミナルで `npm run worker:dev`（Worker 側の secret 設定は [../worker/README.md](../worker/README.md)）
2. トップページの「GitHubでログイン」→ GitHub の認可画面 → `/callback` 経由で `/wizard` または `/dashboard` に戻り、localStorage にトークンが保存されればOAuth設定OK
3. `https://github.com/apps/<NEXT_PUBLIC_GITHUB_APP_SLUG>/installations/new` からテスト用アカウントにインストール → サイト作成（テンプレートからのリポジトリ生成）が成功すれば権限設定OK
4. テスト用リポジトリで PR を作成 → 「届いた変更」画面のポーリングで一覧に現れることを確認

## 8. テンプレートリポジトリの準備（関連作業）

サイト作成（F-03）は generate from template 方式のため、`NEXT_PUBLIC_TEMPLATE_REPO_OWNER` のアカウント配下に `templates/` の各テンプレートに対応する**テンプレートリポジトリ**（`jibun-site-template-<id>`。Settings → Template repository にチェック）を用意しておくこと。
