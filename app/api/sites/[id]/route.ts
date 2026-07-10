// GET /api/sites/:id — サイト取得 / DELETE — サービス上の登録解除（リポジトリは残す）

import { NextResponse } from "next/server";
import { deleteSite, insertOperationLog } from "@/lib/db";
import {
  getCurrentUser,
  getOwnedSite,
  siteNotFound,
  unauthorized,
} from "../../_lib/helpers";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const site = await getOwnedSite(user, id);
  if (!site) return siteNotFound();
  return NextResponse.json({ site });
}

export async function DELETE(_req: Request, ctx: Ctx): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const site = await getOwnedSite(user, id);
  if (!site) return siteNotFound();

  // 登録解除のみ。リポジトリ（資産）はユーザーのGitHubに残す
  insertOperationLog({
    userId: user.id,
    siteId: site.id,
    action: "delete-site",
    detail: `repo=${site.repoFullName}（リポジトリ自体は削除していません）`,
  });
  deleteSite(site.id);
  return NextResponse.json({ ok: true });
}
