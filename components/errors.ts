// AppError ハンドリングの共通ヘルパー（v0.2）。
// lib/github-client.ts / lib/auth.ts は失敗時に AppError 形（平易な日本語 message 付き）を
// throw する契約（docs/client-contract.md）。想定外の例外もここで AppError 形に揃える。

import type { AppError } from "@/lib/types";

/** unknown な例外を AppError に正規化する。message はそのままUIに出してよい */
export function toAppError(e: unknown): AppError {
  if (
    e &&
    typeof e === "object" &&
    typeof (e as AppError).error === "string" &&
    typeof (e as AppError).message === "string"
  ) {
    const err = e as AppError;
    return {
      error: err.error,
      message: err.message,
      recoveryPrompt: err.recoveryPrompt,
    };
  }
  if (e instanceof Error && e.message) {
    // Error 派生でも AppError 契約（平易な日本語）とは限らないため既定文を使う
    return {
      error: "unknown",
      message:
        "うまくいきませんでした。時間をおいて、もう一度お試しください。",
    };
  }
  return {
    error: "unknown",
    message: "うまくいきませんでした。時間をおいて、もう一度お試しください。",
  };
}
