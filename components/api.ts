// クライアント側 fetch ヘルパー。失敗時は ApiError 形の例外を投げる。
// エラーの message は平易な日本語（サーバー側の責務）なのでそのままUIに出してよい。

import type { ApiError } from "@/lib/types";

export class ApiCallError extends Error implements ApiError {
  error: string;
  recoveryPrompt?: string;

  constructor(body: Partial<ApiError>, status: number) {
    super(
      body.message ??
        "通信に失敗しました。時間をおいて、もう一度お試しください。"
    );
    this.error = body.error ?? `http-${status}`;
    this.recoveryPrompt = body.recoveryPrompt;
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiCallError(
      {
        error: "network",
        message:
          "通信に失敗しました。インターネット接続を確認して、もう一度お試しください。",
      },
      0
    );
  }

  if (!res.ok) {
    let body: Partial<ApiError> = {};
    try {
      body = await res.json();
    } catch {
      // JSONでない場合は既定メッセージ
    }
    throw new ApiCallError(body, res.status);
  }

  try {
    return (await res.json()) as T;
  } catch {
    return undefined as T;
  }
}
