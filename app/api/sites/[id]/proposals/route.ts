// GET /api/sites/:id/proposals — 届いた変更（オープンPR）一覧（F-05-1/2）

import { NextResponse } from "next/server";
import { getInstallationOctokit, listOpenPullRequests, toChangeProposal } from "@/lib/github";
import { summarizeProposal } from "@/lib/summary";
import {
  getCurrentUser,
  getOwnedSite,
  installationMissing,
  serverError,
  siteNotFound,
  unauthorized,
} from "../../../_lib/helpers";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const site = await getOwnedSite(user, id);
  if (!site) return siteNotFound();
  if (!user.installationId) return installationMissing();

  try {
    const [owner, repo] = site.repoFullName.split("/");
    const octokit = getInstallationOctokit(user.installationId);
    const prs = await listOpenPullRequests(octokit, owner, repo);

    const proposals = [];
    for (const pr of prs) {
      const summary = await summarizeProposal({
        userId: user.id,
        repoFullName: site.repoFullName,
        prNumber: pr.number,
        headSha: pr.headSha,
        title: pr.title,
        body: pr.body,
        changedFiles: pr.changedFiles,
      });
      proposals.push(toChangeProposal(pr, summary));
    }
    return NextResponse.json({ proposals });
  } catch (e) {
    console.error("[proposals] エラー", e);
    return serverError();
  }
}
