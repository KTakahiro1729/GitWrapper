// GET /api/me — ログイン中ユーザー（未ログインは user: null）
// PATCH /api/me — 設定の更新（現状はメール通知ON/OFFのみ）

import { NextResponse } from "next/server";
import { z } from "zod";
import { updateUser } from "@/lib/db";
import { apiError, getCurrentUser, readJson, unauthorized } from "../_lib/helpers";

export async function GET(): Promise<NextResponse> {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

const patchSchema = z.object({
  emailNotifications: z.boolean(),
});

export async function PATCH(req: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const parsed = patchSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    return apiError(
      400,
      "invalid_request",
      "設定の内容を読み取れませんでした。ページを再読み込みして、もう一度お試しください。"
    );
  }

  const updated = updateUser(user.id, {
    emailNotifications: parsed.data.emailNotifications,
  });
  return NextResponse.json({ user: updated });
}
