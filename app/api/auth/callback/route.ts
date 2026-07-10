// GET /api/auth/callback — OAuthコールバック。ユーザーupsert→セッション発行→リダイレクト。
// GitHub Appインストール直後のコールバック（installation_id 付き）にも対応する。

import { NextRequest, NextResponse } from "next/server";
import { upsertUserByGithubId, updateUser } from "@/lib/db";
import { createSessionToken, sessionCookieOptions, SESSION_COOKIE } from "@/lib/session";

function redirectWithError(baseUrl: string, message: string): NextResponse {
  const url = new URL("/", baseUrl);
  url.searchParams.set("auth_error", message);
  return NextResponse.redirect(url.toString());
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const baseUrl = process.env.APP_BASE_URL || "http://localhost:3000";
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return redirectWithError(
      baseUrl,
      "サーバーの設定が完了していません。管理者にお問い合わせください。"
    );
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const installationIdParam = req.nextUrl.searchParams.get("installation_id");
  if (!code) {
    return redirectWithError(baseUrl, "ログインを完了できませんでした。もう一度お試しください。");
  }

  // state 検証（App設置後のコールバック等、stateが無いケースはcookie一致のみ確認）
  const cookieState = req.cookies.get("oauth_state")?.value;
  if (state && cookieState && state !== cookieState) {
    return redirectWithError(baseUrl, "ログインの確認に失敗しました。もう一度お試しください。");
  }

  try {
    // code → access token
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithError(baseUrl, "ログインに失敗しました。もう一度お試しください。");
    }

    // ユーザー情報取得
    const headers = {
      authorization: `Bearer ${tokenData.access_token}`,
      accept: "application/vnd.github+json",
      "user-agent": "jibun-site",
    };
    const ghUser = (await (await fetch("https://api.github.com/user", { headers })).json()) as {
      id: number;
      login: string;
      email: string | null;
    };
    if (!ghUser?.id) {
      return redirectWithError(baseUrl, "アカウント情報を取得できませんでした。もう一度お試しください。");
    }

    // メールが公開されていない場合は emails API から取得（ベストエフォート）
    let email = ghUser.email;
    if (!email) {
      try {
        const emails = (await (
          await fetch("https://api.github.com/user/emails", { headers })
        ).json()) as Array<{ email: string; primary: boolean }>;
        email = emails.find?.((e) => e.primary)?.email ?? null;
      } catch {
        email = null;
      }
    }

    let user = upsertUserByGithubId({
      githubUserId: ghUser.id,
      githubLogin: ghUser.login,
      email,
    });

    // App設置直後のコールバックなら installation id を保存
    if (installationIdParam) {
      const installationId = Number(installationIdParam);
      if (Number.isFinite(installationId)) {
        user = updateUser(user.id, { installationId }) ?? user;
      }
    }

    const dest = user.wizardStep === "done" ? "/dashboard" : "/wizard";
    const res = NextResponse.redirect(new URL(dest, baseUrl).toString());
    res.cookies.set(SESSION_COOKIE, createSessionToken(user.id), sessionCookieOptions());
    res.cookies.delete("oauth_state");
    return res;
  } catch (e) {
    console.error("[auth/callback] エラー", e);
    return redirectWithError(baseUrl, "ログイン処理に失敗しました。もう一度お試しください。");
  }
}
