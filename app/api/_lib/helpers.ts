// app/api 共通ヘルパー（route.ts ではないため Next のルートにはならない）。
// エラーは常に ApiError 形。message は「次にやること」を含む平易な日本語（NFR-5）。

import { NextResponse } from "next/server";
import { getUserById, getSiteById } from "@/lib/db";
import { getSessionUserId } from "@/lib/session";
import type { ApiError, Site, User } from "@/lib/types";

export function apiError(
  status: number,
  error: string,
  message: string,
  recoveryPrompt?: string
): NextResponse {
  const body: ApiError = { error, message };
  if (recoveryPrompt) body.recoveryPrompt = recoveryPrompt;
  return NextResponse.json(body, { status });
}

export const unauthorized = () =>
  apiError(401, "unauthorized", "ログインが必要です。トップページからログインし直してください。");

export const serverError = () =>
  apiError(
    500,
    "internal_error",
    "処理中に問題が発生しました。少し時間をおいて、もう一度お試しください。"
  );

/** ログイン中ユーザーを取得。未ログインなら null */
export async function getCurrentUser(): Promise<User | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;
  return getUserById(userId);
}

/** サイトを取得し、所有者チェックまで行う */
export async function getOwnedSite(
  user: User,
  siteId: string
): Promise<Site | null> {
  const site = getSiteById(siteId);
  if (!site || site.userId !== user.id) return null;
  return site;
}

export const siteNotFound = () =>
  apiError(
    404,
    "site_not_found",
    "サイトが見つかりませんでした。ダッシュボードに戻って、サイト一覧から選び直してください。"
  );

/** GitHub連携（installation）が未完了のときのエラー */
export const installationMissing = () =>
  apiError(
    400,
    "installation_missing",
    "GitHubとの連携がまだ完了していません。セットアップ画面に戻って「本サービス連携」のステップを完了してください。"
  );

/** JSONボディを安全に読む（壊れていれば null） */
export async function readJson(req: Request): Promise<unknown | null> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}
