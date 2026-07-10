// GET /api/templates — サイトテンプレート一覧（F-03-1）

import { NextResponse } from "next/server";
import { TEMPLATES } from "@/lib/templates-catalog";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ templates: TEMPLATES });
}
