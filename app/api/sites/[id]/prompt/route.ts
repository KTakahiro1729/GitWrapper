// POST /api/sites/:id/prompt — AIプロンプト生成（F-04）

import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_SERVICES } from "@/lib/ai-services";
import { buildPrompt } from "@/lib/prompt";
import {
  apiError,
  getCurrentUser,
  getOwnedSite,
  readJson,
  siteNotFound,
  unauthorized,
} from "../../../_lib/helpers";

const schema = z.object({
  request: z.string().min(1).max(5000),
  templateKey: z.string().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const site = await getOwnedSite(user, id);
  if (!site) return siteNotFound();

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_request",
      "修正したい内容を入力してから「プロンプトを作る」を押してください。"
    );
  }

  const svc = AI_SERVICES[user.aiService];
  const prompt = buildPrompt({
    repoFullName: site.repoFullName,
    request: parsed.data.request,
    templateKey: parsed.data.templateKey,
    repoInstruction: svc.repoInstruction(site.repoFullName),
  });
  return NextResponse.json({ prompt, openUrl: svc.newSessionUrl });
}
