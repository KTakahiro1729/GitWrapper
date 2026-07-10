// POST /api/wizard/cloudflare-linked — Cloudflare連携完了の自己申告（F-02-2）

import { NextResponse } from "next/server";
import { z } from "zod";
import { updateUser } from "@/lib/db";
import { apiError, getCurrentUser, readJson, unauthorized } from "../../_lib/helpers";

const schema = z.object({ linked: z.literal(true) });

export async function POST(req: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_request",
      "リクエストの形式が正しくありません。「完了した」ボタンからやり直してください。"
    );
  }
  const updated = updateUser(user.id, { cloudflareLinked: true });
  return NextResponse.json({ user: updated });
}
