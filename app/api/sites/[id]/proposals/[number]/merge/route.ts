// POST /api/sites/:id/proposals/:number/merge — 反映して公開する（squash merge。F-05-3）

import { NextResponse } from "next/server";
import { insertOperationLog, updateSite } from "@/lib/db";
import { getInstallationOctokit, squashMergePullRequest } from "@/lib/github";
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
    const mergeSha = await squashMergePullRequest(octokit, owner, repo, pullNumber);
    insertOperationLog({
      userId: user.id,
      siteId: site.id,
      action: "merge",
      detail: `pr=#${pullNumber} merge=${mergeSha}`,
    });
    // デプロイ完了は Webhook（deployment_status）で反映される
    updateSite(site.id, { deployStatus: "updating" });
    return NextResponse.json({ ok: true, mergeSha });
  } catch (e) {
    console.error("[merge] エラー", e);
    return apiError(
      500,
      "merge_failed",
      "変更の反映に失敗しました。少し時間をおいてもう一度お試しください。それでも失敗する場合は、この変更を取り下げて依頼をやり直してください。"
    );
  }
}
