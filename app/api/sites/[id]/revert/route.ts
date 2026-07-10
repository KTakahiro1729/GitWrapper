// POST /api/sites/:id/revert — 前のバージョンに戻す（F-06-3: revert PR自動作成＋即マージ）

import { NextResponse } from "next/server";
import { z } from "zod";
import { insertOperationLog, updateSite } from "@/lib/db";
import { AI_SERVICES } from "@/lib/ai-services";
import { createAndMergeRevertPR, getInstallationOctokit } from "@/lib/github";
import { buildRecoveryPrompt } from "@/lib/prompt";
import {
  apiError,
  getCurrentUser,
  getOwnedSite,
  installationMissing,
  readJson,
  siteNotFound,
  unauthorized,
} from "../../../_lib/helpers";

const schema = z.object({ sha: z.string().regex(/^[0-9a-f]{7,40}$/i) });

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const site = await getOwnedSite(user, id);
  if (!site) return siteNotFound();
  if (!user.installationId) return installationMissing();

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_request",
      "戻す対象の指定が正しくありません。履歴一覧から「前のバージョンに戻す」を選び直してください。"
    );
  }

  try {
    const [owner, repo] = site.repoFullName.split("/");
    const octokit = getInstallationOctokit(user.installationId);
    const { pullNumber, mergeSha } = await createAndMergeRevertPR(
      octokit,
      owner,
      repo,
      parsed.data.sha
    );
    insertOperationLog({
      userId: user.id,
      siteId: site.id,
      action: "revert",
      detail: `target=${parsed.data.sha} pr=#${pullNumber} merge=${mergeSha}`,
    });
    updateSite(site.id, { deployStatus: "updating" });
    return NextResponse.json({ ok: true, mergeSha });
  } catch (e) {
    console.error("[revert] エラー", e);
    // F-06-4: 失敗時は復旧プロンプトを添える
    const svc = AI_SERVICES[user.aiService];
    return apiError(
      500,
      "revert_failed",
      "前のバージョンに戻す処理に失敗しました。もう一度お試しいただくか、下のメッセージをAIに貼り付けて相談してください。",
      buildRecoveryPrompt({
        repoFullName: site.repoFullName,
        repoInstruction: svc.repoInstruction(site.repoFullName),
        context: `サイトを以前の状態（${parsed.data.sha} の変更前）に戻そうとしましたが、自動処理が失敗しました。リポジトリの main ブランチをこの状態に戻すPRを作成してください。`,
      })
    );
  }
}
