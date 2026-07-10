// ウィザード用のfetchヘルパー（クライアント専用）。
// エラーは ApiError.message（平易な日本語・次にやること付き）をそのまま投げる。

import type { ApiError } from "@/lib/types";

const FALLBACK_MESSAGE =
  "通信に失敗しました。インターネット接続を確認して、もう一度お試しください。";

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data as ApiError | null)?.message ?? FALLBACK_MESSAGE);
  }
  return data as T;
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(FALLBACK_MESSAGE);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data as ApiError | null)?.message ?? FALLBACK_MESSAGE);
  }
  return data as T;
}

/** 進捗保存（F-02-3）。未ログイン時などの失敗は握りつぶす（計測用のため画面は止めない） */
export function saveWizardStep(step: string): void {
  postJson("/api/wizard/step", { step }).catch(() => {
    /* 計測用のため失敗しても続行 */
  });
}
