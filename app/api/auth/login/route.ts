// GET /api/auth/login — GitHub App の OAuth 認可画面へリダイレクト（F-01-1）

import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { apiError } from "../../_lib/helpers";

export async function GET(): Promise<NextResponse> {
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  if (!clientId) {
    return apiError(
      500,
      "config_missing",
      "サーバーの設定が完了していません。管理者に GITHUB_APP_CLIENT_ID の設定を依頼してください。"
    );
  }
  const baseUrl = process.env.APP_BASE_URL || "http://localhost:3000";
  const state = randomBytes(16).toString("hex");

  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${baseUrl}/api/auth/callback`);
  url.searchParams.set("state", state);

  const res = NextResponse.redirect(url.toString());
  // CSRF対策のstateを短命cookieに保存
  res.cookies.set("oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: baseUrl.startsWith("https://"),
    path: "/",
    maxAge: 600,
  });
  return res;
}
