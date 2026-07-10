// 署名付きHTTP-only cookieセッション。外部ライブラリ不要（node:crypto の HMAC-SHA256）。
// トークン形式: base64url(JSON{uid,exp}) + "." + base64url(HMAC)

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "jibun_session";
const DEFAULT_TTL_SEC = 60 * 60 * 24 * 30; // 30日

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    // ビルド時ではなく実行時に初めてエラーにする
    throw new Error("SESSION_SECRET が未設定です（.env.example 参照）");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

/** セッショントークンを発行する */
export function createSessionToken(userId: string, ttlSec = DEFAULT_TTL_SEC): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Math.floor(Date.now() / 1000) + ttlSec })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** トークンを検証し userId を返す。無効なら null */
export function verifySessionToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  let expected: Buffer;
  try {
    expected = Buffer.from(sign(payload));
  } catch {
    return null; // SESSION_SECRET 未設定など
  }
  const actual = Buffer.from(sig);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: string;
      exp?: number;
    };
    if (!data.uid || !data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data.uid;
  } catch {
    return null;
  }
}

/** リクエストの cookie からログイン中の userId を取得（未ログインなら null） */
export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

/** Set-Cookie 用オプション（NextResponse.cookies.set に渡す） */
export function sessionCookieOptions(maxAgeSec = DEFAULT_TTL_SEC) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: (process.env.APP_BASE_URL ?? "").startsWith("https://"),
    path: "/",
    maxAge: maxAgeSec,
  };
}
