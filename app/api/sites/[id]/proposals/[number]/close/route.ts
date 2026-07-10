// POST /api/sites/:id/proposals/:number/close — 取り下げる（F-05-4）

import { NextResponse } from "next/server";
import { insertOperationLog } from "@/lib/db";
import { closePullRequest, getInstallationOctokit } from "@/lib/github";
import {
  apiError,
  getCurrentUser,
  getOwnedSite,
  installationMissing,
  siteNotFound,
  unauthorized,
} from "../../../../../_lib/helpers";

type Ctx = { params: Promise<{ id: string; number: string }> };

export async function POST(_req: Request, ctx: Ctx): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id, number } = await ctx.params;
  const site = await getOwnedSite(user, id);
  if (!site) return siteNotFound();
  if (!user.installationId) return installationMissing();
  const pullNumber = Number(number);
  if (!Number.isInteger(pullNumber) || pullNumber <= 0) {
    return apiError(
      400,
      "invalid_request",
      "対象の変更が特定できませんでした。「届いた変更」の一覧から選び直してください。"
    );
  }

  try {
    const [owner, repo] = site.repoFullName.split("/");
    const octokit = getInstallationOctokit(user.installationId);
    await closePullRequest(octokit, owner, repo, pullNumber);
    insertOperationLog({
      userId: user.id,
      siteId: site.id,
      action: "close",
      detail: `pr=#${pullNumber}`,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[close] エラー", e);
    return apiError(
      500,
      "close_failed",
      "変更の取り下げに失敗しました。少し時間をおいてもう一度お試しください。"
    );
  }
}
