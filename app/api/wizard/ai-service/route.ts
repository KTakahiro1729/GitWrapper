// POST /api/wizard/ai-service — AIサービス選択の保存（F-02-4）

import { NextResponse } from "next/server";
import { z } from "zod";
import { updateUser } from "@/lib/db";
import { apiError, getCurrentUser, readJson, unauthorized } from "../../_lib/helpers";

const schema = z.object({ aiService: z.enum(["claude-code", "codex"]) });

export async function POST(req: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_request",
      "AIサービスの指定が正しくありません。選択肢から選び直してください。"
    );
  }
  const updated = updateUser(user.id, { aiService: parsed.data.aiService });
  return NextResponse.json({ user: updated });
}
