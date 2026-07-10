// GET /api/sites/:id/history — 反映履歴（F-06-2）

import { NextResponse } from "next/server";
import { getInstallationOctokit, listMergeHistory } from "@/lib/github";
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
    const history = await listMergeHistory(octokit, owner, repo);
    return NextResponse.json({ history });
  } catch (e) {
    console.error("[history] エラー", e);
    return serverError();
  }
}
