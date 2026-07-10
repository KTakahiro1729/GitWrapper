// GET /api/sites/:id/proposals/:number/diff — 詳細画面の任意表示用（F-05-5）

import { NextResponse } from "next/server";
import { getInstallationOctokit, getPullRequestDiff } from "@/lib/github";
import {
  apiError,
  getCurrentUser,
  getOwnedSite,
  installationMissing,
  serverError,
  siteNotFound,
  unauthorized,
} from "../../../../../_lib/helpers";

type Ctx = { params: Promise<{ id: string; number: string }> };

export async function GET(_req: Request, ctx: Ctx): Promise<NextResponse> {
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
    const diff = await getPullRequestDiff(octokit, owner, repo, pullNumber);
    return NextResponse.json({ diff });
  } catch (e) {
    console.error("[diff] エラー", e);
    return serverError();
  }
}
