// F-01 / §4.5 / §9.1: クライアント側の認証管理。
// トークンは lib/storage.ts（localStorage）のみに保持し、交換・更新は OAuth Worker 経由で行う。

import { clearTokens, getTokens, setTokens, type StoredTokens } from "./storage";

/** 期限のこの時間前から「期限切れ扱い」にしてリフレッシュする */
const EXPIRY_MARGIN_MS = 60_000;

function workerUrl(): string {
  return (process.env.NEXT_PUBLIC_WORKER_URL ?? "").replace(/\/+$/, "");
}

/** GitHub 認可ページのURL（F-01-1）。/callback へ戻る */
export function loginUrl(): string {
  const clientId = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID ?? "";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/callback`,
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

/** Worker の /oauth/token, /oauth/refresh の応答形（expires系は秒。無効設定なら null） */
interface TokenResponse {
  accessToken: string;
  expiresIn: number | null;
  refreshToken: string | null;
  refreshTokenExpiresIn: number | null;
}

function toStored(t: TokenResponse): StoredTokens {
  const now = Date.now();
  return {
    accessToken: t.accessToken,
    accessTokenExpiresAt: t.expiresIn != null ? now + t.expiresIn * 1000 : null,
    refreshToken: t.refreshToken ?? null,
    refreshTokenExpiresAt:
      t.refreshTokenExpiresIn != null ? now + t.refreshTokenExpiresIn * 1000 : null,
  };
}

/** 認可コードを Worker で交換してトークンを保存する */
export async function handleCallback(code: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${workerUrl()}/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
  } catch {
    throw new Error(
      "ログイン処理の通信に失敗しました。ネットワークを確認して、もう一度「GitHubでログイン」からやり直してください。"
    );
  }
  if (!res.ok) {
    throw new Error(
      "ログインに失敗しました。もう一度「GitHubでログイン」からやり直してください。"
    );
  }
  const data = (await res.json()) as TokenResponse;
  if (!data.accessToken) {
    throw new Error(
      "ログインに失敗しました。もう一度「GitHubでログイン」からやり直してください。"
    );
  }
  setTokens(toStored(data));
}

// リフレッシュの単一飛行化（並行呼び出しで多重リフレッシュしない）
let refreshing: Promise<string | null> | null = null;

/**
 * 有効なアクセストークンを返す。期限60秒前を過ぎていればリフレッシュ、
 * リフレッシュ不能ならトークンを破棄して null（→UIは再ログイン導線へ）。
 */
export async function ensureAccessToken(): Promise<string | null> {
  const tokens = getTokens();
  if (!tokens) return null;
  const now = Date.now();
  if (
    tokens.accessTokenExpiresAt == null ||
    tokens.accessTokenExpiresAt - EXPIRY_MARGIN_MS > now
  ) {
    return tokens.accessToken;
  }
  if (!refreshing) {
    refreshing = doRefresh(tokens).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function doRefresh(tokens: StoredTokens): Promise<string | null> {
  const { refreshToken, refreshTokenExpiresAt } = tokens;
  if (!refreshToken || (refreshTokenExpiresAt != null && refreshTokenExpiresAt <= Date.now())) {
    clearTokens();
    return null;
  }
  try {
    const res = await fetch(`${workerUrl()}/oauth/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      clearTokens();
      return null;
    }
    const data = (await res.json()) as TokenResponse;
    if (!data.accessToken) {
      clearTokens();
      return null;
    }
    setTokens(toStored(data));
    return data.accessToken;
  } catch {
    clearTokens();
    return null;
  }
}

/** ログアウト: トークンのみ破棄（ウィザード進捗等は storage 側の方針で残す） */
export function logout(): void {
  clearTokens();
}
