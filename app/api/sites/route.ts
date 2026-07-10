// GET /api/sites — サイト一覧 / POST /api/sites — サイト作成（F-03）

import { NextResponse } from "next/server";
import { z } from "zod";
import { createSite, insertOperationLog, listSitesByUser } from "@/lib/db";
import {
  generateRepoFromTemplate,
  getInstallationOctokit,
  protectMainBranch,
} from "@/lib/github";
import { getTemplateById } from "@/lib/templates-catalog";
import {
  apiError,
  getCurrentUser,
  installationMissing,
  readJson,
  serverError,
  unauthorized,
} from "../_lib/helpers";

export async function GET(): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  return NextResponse.json({ sites: listSitesByUser(user.id) });
}

const createSchema = z.object({
  displayName: z.string().min(1).max(100),
  templateId: z.string().min(1),
  visibility: z.enum(["private", "public"]).optional(),
});

/** 表示名からリポジトリ名を自動生成（F-03-2: 英数字に変換） */
function toRepoName(displayName: string): string {
  const base = displayName
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-site-${suffix}` : `my-site-${suffix}`;
}

export async function POST(req: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const parsed = createSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_request",
      "サイト名とテンプレートを入力してから、もう一度「サイトを新しく作る」を押してください。"
    );
  }
  const { displayName, templateId, visibility } = parsed.data;
  if (!getTemplateById(templateId)) {
    return apiError(
      400,
      "unknown_template",
      "選択されたテンプレートが見つかりません。一覧からテンプレートを選び直してください。"
    );
  }
  if (!user.installationId) return installationMissing();

  try {
    const octokit = getInstallationOctokit(user.installationId);
    const repoName = toRepoName(displayName);

    // テンプレートからリポジトリ生成（F-03-3）
    const repo = await generateRepoFromTemplate({
      octokit,
      owner: user.githubLogin,
      repoName,
      templateId,
      description: `${displayName}（じぶんサイトで作成）`,
      visibility: visibility ?? "public",
    });

    // main への直接push禁止（要件§12。ベストエフォート）
    await protectMainBranch(octokit, user.githubLogin, repoName);

    const site = createSite({
      userId: user.id,
      displayName,
      repoName,
      repoFullName: repo.fullName,
      templateId,
    });
    insertOperationLog({
      userId: user.id,
      siteId: site.id,
      action: "create-site",
      detail: `repo=${repo.fullName} template=${templateId}`,
    });
    return NextResponse.json({ site });
  } catch (e) {
    console.error("[sites POST] エラー", e);
    return serverError();
  }
}
