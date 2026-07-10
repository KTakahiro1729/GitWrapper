// POST /api/webhooks/github — GitHub App Webhook（pull_request, deployment_status, installation）
// 署名検証必須（GITHUB_WEBHOOK_SECRET）。通知はメール（F-07。SMTP未設定時はログ出力）。

import { NextRequest, NextResponse } from "next/server";
import { verify } from "@octokit/webhooks-methods";
import {
  getSiteByRepoFullName,
  getUserByGithubId,
  getUserById,
  updateSite,
  updateUser,
} from "@/lib/db";
import {
  mailNewProposal,
  mailPublishFailure,
  mailPublishSuccess,
  sendMail,
} from "@/lib/mailer";
import { extractJapaneseSummary } from "@/lib/summary";
import type { DeployStatus } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */

function appBaseUrl(): string {
  return process.env.APP_BASE_URL || "http://localhost:3000";
}

async function handleInstallation(payload: any): Promise<void> {
  // App設置/削除で installation id を対象ユーザーに反映
  const accountId: number | undefined = payload.installation?.account?.id;
  if (!accountId) return;
  const user = getUserByGithubId(accountId);
  if (!user) return;
  if (payload.action === "created" || payload.action === "unsuspend") {
    updateUser(user.id, { installationId: payload.installation.id });
  } else if (payload.action === "deleted") {
    updateUser(user.id, { installationId: null });
  }
}

async function handlePullRequest(payload: any): Promise<void> {
  if (payload.action !== "opened") return;
  const repoFullName: string | undefined = payload.repository?.full_name;
  if (!repoFullName) return;
  const site = getSiteByRepoFullName(repoFullName);
  if (!site) return;
  const user = getUserById(site.userId);
  if (!user || !user.emailNotifications) return;

  // 通知本文の要約はPR本文の日本語要約 or タイトル（ここではAPI呼び出しはしない）
  const summary =
    extractJapaneseSummary(payload.pull_request?.body) ??
    payload.pull_request?.title ??
    "新しい変更";
  const mail = mailNewProposal({
    siteName: site.displayName,
    summary,
    appUrl: `${appBaseUrl()}/sites/${site.id}`,
  });
  await sendMail({ to: user.email ?? "", ...mail });
}

async function handleDeploymentStatus(payload: any): Promise<void> {
  const repoFullName: string | undefined = payload.repository?.full_name;
  if (!repoFullName) return;
  const site = getSiteByRepoFullName(repoFullName);
  if (!site) return;
  const state: string = payload.deployment_status?.state ?? "";
  const environmentUrl: string | null =
    payload.deployment_status?.environment_url || null;
  const environment: string = (
    payload.deployment_status?.environment ??
    payload.deployment?.environment ??
    ""
  ).toLowerCase();
  // Cloudflare Pages は本番環境を "Production"（または "<project> (Production)"）として通知する。
  // プレビュー環境の成功/失敗ではサイト全体の状態を変えない。
  const isProduction = environment.includes("production");

  if (state === "success") {
    if (!isProduction) return;
    updateSite(site.id, {
      deployStatus: "published" satisfies DeployStatus,
      publishedUrl: environmentUrl ?? site.publishedUrl,
      lastPublishedAt: new Date().toISOString(),
    });
    const user = getUserById(site.userId);
    if (user?.emailNotifications) {
      const mail = mailPublishSuccess({
        siteName: site.displayName,
        publishedUrl: environmentUrl ?? site.publishedUrl,
      });
      await sendMail({ to: user.email ?? "", ...mail });
    }
  } else if (state === "failure" || state === "error") {
    if (!isProduction) return;
    updateSite(site.id, { deployStatus: "error" });
    const user = getUserById(site.userId);
    if (user?.emailNotifications) {
      const mail = mailPublishFailure({
        siteName: site.displayName,
        appUrl: `${appBaseUrl()}/sites/${site.id}`,
      });
      await sendMail({ to: user.email ?? "", ...mail });
    }
  } else if (state === "in_progress" || state === "pending" || state === "queued") {
    if (!isProduction) return;
    updateSite(site.id, { deployStatus: "updating" });
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    console.warn("[webhook] GITHUB_WEBHOOK_SECRET 未設定のため受信を拒否");
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const body = await req.text();
  const signature = req.headers.get("x-hub-signature-256") ?? "";
  const valid = signature && (await verify(secret, body, signature));
  if (!valid) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  const event = req.headers.get("x-github-event") ?? "";
  let payload: any;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  try {
    switch (event) {
      case "installation":
        await handleInstallation(payload);
        break;
      case "pull_request":
        await handlePullRequest(payload);
        break;
      case "deployment_status":
        await handleDeploymentStatus(payload);
        break;
      default:
        break; // その他イベントは無視
    }
  } catch (e) {
    // Webhookは再送されるため、処理エラーでも200は返さない
    console.error(`[webhook] ${event} 処理エラー`, e);
    return NextResponse.json({ error: "handler_error" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
