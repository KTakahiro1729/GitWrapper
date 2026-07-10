/**
 * じぶんサイト OAuth Worker（ステートレス）
 *
 * 役割は 3 つだけ:
 *   - POST /oauth/token   … GitHub 認可コードをトークンに交換（client_secret を要するため）
 *   - POST /oauth/refresh … リフレッシュトークンでトークン更新
 *   - POST /summary       … F-08 変更サマリー生成（ANTHROPIC_API_KEY 設定時のみ）
 *
 * 設計原則（docs/requirements.md §4.5 / F-08-3 / NFR-1）:
 *   - 何も保存しない・何もログに出さない（トークン・本文を console に出力しない）
 *   - CORS は ALLOWED_ORIGIN のオリジンのみ許可
 *   - 依存ゼロ（標準 fetch API のみ）
 */

interface Env {
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  ALLOWED_ORIGIN: string;
  ANTHROPIC_API_KEY?: string;
  SUMMARY_MODEL?: string;
}

const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_SUMMARY_MODEL = "claude-haiku-4-5-20251001";

// 入力の上限（/summary）
const MAX_TITLE_CHARS = 300;
const MAX_BODY_CHARS = 4000;
const MAX_FILES = 50;
const MAX_FILE_PATH_CHARS = 200;

/** GitHub OAuth エラーコード → 利用者向けの平易な日本語メッセージ（「次にやること」を含む） */
const GITHUB_ERROR_MESSAGES: Record<string, string> = {
  bad_verification_code:
    "ログイン用のコードの有効期限が切れたか、すでに使用済みです。もう一度「GitHubでログイン」からやり直してください。",
  incorrect_client_credentials:
    "サービス側の設定に問題があります。時間をおいてもう一度お試しください。解決しない場合は運営にお問い合わせください。",
  bad_refresh_token:
    "ログイン情報の有効期限が切れています。もう一度「GitHubでログイン」からログインし直してください。",
  unsupported_grant_type:
    "サービス側の設定に問題があります。時間をおいてもう一度お試しください。解決しない場合は運営にお問い合わせください。",
};

const GITHUB_ERROR_FALLBACK =
  "GitHubとの通信でエラーが発生しました。もう一度「GitHubでログイン」からやり直してください。解決しない場合は時間をおいてお試しください。";

interface TokenResult {
  accessToken: string;
  expiresIn: number | null;
  refreshToken: string | null;
  refreshTokenExpiresIn: number | null;
}

function corsHeaders(env: Env): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(env: Env, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(env),
    },
  });
}

function errorResponse(env: Env, status: number, error: string, message: string): Response {
  return jsonResponse(env, status, { error, message });
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/** GitHub のトークンエンドポイントを呼び、共通形へ整形する */
async function exchangeWithGitHub(
  env: Env,
  params: Record<string, string>
): Promise<{ ok: true; result: TokenResult } | { ok: false; error: string; message: string }> {
  const res = await fetch(GITHUB_TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      ...params,
    }),
  });

  let data: Record<string, unknown>;
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, error: "github_unavailable", message: GITHUB_ERROR_FALLBACK };
  }

  if (typeof data.error === "string" && data.error !== "") {
    const code = data.error;
    return {
      ok: false,
      error: code,
      message: GITHUB_ERROR_MESSAGES[code] ?? GITHUB_ERROR_FALLBACK,
    };
  }

  const accessToken = typeof data.access_token === "string" ? data.access_token : "";
  if (accessToken === "") {
    return { ok: false, error: "github_unavailable", message: GITHUB_ERROR_FALLBACK };
  }

  return {
    ok: true,
    result: {
      accessToken,
      // GitHub App のトークン有効期限設定が無効な場合、expires_in 系は返ってこない → null
      expiresIn: typeof data.expires_in === "number" ? data.expires_in : null,
      refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : null,
      refreshTokenExpiresIn:
        typeof data.refresh_token_expires_in === "number" ? data.refresh_token_expires_in : null,
    },
  };
}

async function handleOauthToken(env: Env, request: Request): Promise<Response> {
  const body = await readJsonBody(request);
  const code = body && typeof body.code === "string" ? body.code.trim() : "";
  if (code === "") {
    return errorResponse(
      env,
      400,
      "invalid_request",
      "ログイン用のコードが見つかりません。もう一度「GitHubでログイン」からやり直してください。"
    );
  }

  const exchanged = await exchangeWithGitHub(env, { code });
  if (!exchanged.ok) {
    return errorResponse(env, 400, exchanged.error, exchanged.message);
  }
  return jsonResponse(env, 200, exchanged.result);
}

async function handleOauthRefresh(env: Env, request: Request): Promise<Response> {
  const body = await readJsonBody(request);
  const refreshToken = body && typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";
  if (refreshToken === "") {
    return errorResponse(
      env,
      400,
      "invalid_request",
      "ログイン情報が見つかりません。もう一度「GitHubでログイン」からログインし直してください。"
    );
  }

  const exchanged = await exchangeWithGitHub(env, {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  if (!exchanged.ok) {
    return errorResponse(env, 400, exchanged.error, exchanged.message);
  }
  return jsonResponse(env, 200, exchanged.result);
}

async function handleSummary(env: Env, request: Request): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) {
    return errorResponse(
      env,
      501,
      "summary_disabled",
      "自動サマリー機能は現在利用できません。変更のタイトルをそのままご確認ください。"
    );
  }

  const body = await readJsonBody(request);
  if (!body) {
    return errorResponse(
      env,
      400,
      "invalid_request",
      "リクエストの形式が正しくありません。画面を再読み込みしてもう一度お試しください。"
    );
  }

  const title = typeof body.title === "string" ? body.title.slice(0, MAX_TITLE_CHARS) : "";
  const prBody = typeof body.body === "string" ? body.body.slice(0, MAX_BODY_CHARS) : "";
  const files = Array.isArray(body.files)
    ? body.files
        .filter((f): f is string => typeof f === "string")
        .slice(0, MAX_FILES)
        .map((f) => f.slice(0, MAX_FILE_PATH_CHARS))
    : [];

  if (title === "" && prBody === "" && files.length === 0) {
    return errorResponse(
      env,
      400,
      "invalid_request",
      "サマリーを作るための情報がありません。画面を再読み込みしてもう一度お試しください。"
    );
  }

  const prompt = [
    "あなたはWebサイト運営を手伝うアシスタントです。",
    "以下はWebサイトへの変更提案（プルリクエスト）の情報です。",
    "この変更が「サイトのどこが・どう変わるのか」を、プログラミングを知らない人にも分かる日本語で、1〜2文で要約してください。",
    "専門用語（コミット、マージ、ブランチ、HTML、CSS等）は使わないでください。要約の文章だけを出力してください。",
    "",
    `タイトル: ${title}`,
    `説明: ${prBody}`,
    `変更されたファイル: ${files.join(", ")}`,
  ].join("\n");

  const res = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: env.SUMMARY_MODEL || DEFAULT_SUMMARY_MODEL,
      max_tokens: 300,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    return errorResponse(
      env,
      502,
      "summary_failed",
      "サマリーの生成に失敗しました。変更のタイトルをそのままご確認ください。しばらくしてから再度お試しいただくと復旧している場合があります。"
    );
  }

  let summary = "";
  try {
    const data = (await res.json()) as { content?: Array<{ type?: string; text?: string }> };
    if (Array.isArray(data.content)) {
      summary = data.content
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text as string)
        .join("")
        .trim();
    }
  } catch {
    summary = "";
  }

  if (summary === "") {
    return errorResponse(
      env,
      502,
      "summary_failed",
      "サマリーの生成に失敗しました。変更のタイトルをそのままご確認ください。しばらくしてから再度お試しいただくと復旧している場合があります。"
    );
  }

  return jsonResponse(env, 200, { summary });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // CORS プリフライト
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    if (request.method !== "POST") {
      return errorResponse(
        env,
        405,
        "method_not_allowed",
        "この操作には対応していません。アプリの画面からもう一度お試しください。"
      );
    }

    const path = new URL(request.url).pathname;
    try {
      switch (path) {
        case "/oauth/token":
          return await handleOauthToken(env, request);
        case "/oauth/refresh":
          return await handleOauthRefresh(env, request);
        case "/summary":
          return await handleSummary(env, request);
        default:
          return errorResponse(
            env,
            404,
            "not_found",
            "ページが見つかりません。アプリの画面からもう一度お試しください。"
          );
      }
    } catch {
      // 内容はログに出さない（NFR-1: 何も記録しない）
      return errorResponse(
        env,
        500,
        "internal_error",
        "予期しないエラーが発生しました。時間をおいてもう一度お試しください。"
      );
    }
  },
};
