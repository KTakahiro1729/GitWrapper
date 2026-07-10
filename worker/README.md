# じぶんサイト OAuth Worker（jibun-site-auth）

ステートレスな Cloudflare Worker。以下の3エンドポイントのみを提供し、**何も保存・記録しない**（docs/requirements.md §4.5 / NFR-1 / F-08-3）。

| エンドポイント | 役割 |
|---|---|
| `POST /oauth/token` | GitHub 認可コード → トークン交換（`{ code }` → `{ accessToken, expiresIn, refreshToken, refreshTokenExpiresIn }`） |
| `POST /oauth/refresh` | リフレッシュトークンによる更新（`{ refreshToken }` → 同形） |
| `POST /summary` | F-08 変更サマリー生成（`{ title, body, files[] }` → `{ summary }`。`ANTHROPIC_API_KEY` 未設定時は 501 `summary_disabled`） |

CORS は環境変数 `ALLOWED_ORIGIN` のオリジンのみ許可。エラーは `{ error, message }`（message は平易な日本語）。

## 環境変数一覧

| 変数名 | 種別 | 必須 | 説明 |
|---|---|---|---|
| `GITHUB_CLIENT_ID` | var | ✅ | GitHub App の Client ID（公開情報） |
| `GITHUB_CLIENT_SECRET` | **secret** | ✅ | GitHub App の Client Secret |
| `ALLOWED_ORIGIN` | var | ✅ | CORS を許可するアプリのオリジン（例 `https://jibun-site.pages.dev`） |
| `ANTHROPIC_API_KEY` | **secret** | 任意 | 設定すると `/summary` が有効になる（未設定なら 501 を返し、クライアントはタイトルへフォールバック） |
| `SUMMARY_MODEL` | var | 任意 | サマリー生成モデル。既定は `claude-haiku-4-5-20251001` |

## デプロイ手順

前提: Cloudflare アカウントと wrangler（`npx wrangler` で利用可。プロジェクトへの依存追加は不要）。

```sh
cd worker

# 1. Cloudflare にログイン
npx wrangler login

# 2. wrangler.toml の [vars] を編集（GITHUB_CLIENT_ID / ALLOWED_ORIGIN のコメントを外して設定）

# 3. secret を登録（値はプロンプトで入力。履歴やログに残さない）
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put ANTHROPIC_API_KEY   # 任意（サマリー機能を使う場合のみ）

# 4. デプロイ
npx wrangler deploy
```

デプロイ後に表示される URL（例 `https://jibun-site-auth.<account>.workers.dev`）を、
アプリ側のビルド時環境変数 `NEXT_PUBLIC_WORKER_URL` に設定する。

## 動作確認

```sh
# ANTHROPIC_API_KEY 未設定なら 501 {"error":"summary_disabled",...} が返る
curl -s -X POST "https://jibun-site-auth.<account>.workers.dev/summary" \
  -H "Content-Type: application/json" \
  -d '{"title":"トップページの文言修正","body":"","files":["index.html"]}'
```

## セキュリティ上の注意

- この Worker はトークン・リクエスト本文を一切保存せず、`console.log` にも出力しない
- `GITHUB_CLIENT_SECRET` / `ANTHROPIC_API_KEY` は必ず `wrangler secret put` で登録し、`wrangler.toml` の `[vars]` には書かない
- `ALLOWED_ORIGIN` は本番のアプリ URL 1つに限定する（`*` にしない）
