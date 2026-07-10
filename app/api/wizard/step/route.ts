// POST /api/wizard/step — ウィザード進捗の保存（F-02-3。離脱計測用イベントも記録）

import { NextResponse } from "next/server";
import { z } from "zod";
import { insertWizardEvent, updateUser } from "@/lib/db";
import { apiError, getCurrentUser, readJson, unauthorized } from "../../_lib/helpers";

const schema = z.object({
  step: z.enum([
    "github-account",
    "service-link",
    "cloudflare-link",
    "ai-select",
    "first-site",
    "done",
  ]),
});

export async function POST(req: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_request",
      "ステップの指定が正しくありません。画面を再読み込みしてやり直してください。"
    );
  }
  const updated = updateUser(user.id, { wizardStep: parsed.data.step });
  insertWizardEvent(user.id, parsed.data.step);
  return NextResponse.json({ user: updated });
}
