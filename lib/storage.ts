// localStorage の一元管理（v0.2 §4.5: トークンはクライアントのみに保持）。
// キーの追加・変更は必ずこのファイル経由で行い、直接 localStorage を触らない。

import type { AiService, WizardStep } from "./types";

const KEYS = {
  accessToken: "jibun.accessToken",
  accessTokenExpiresAt: "jibun.accessTokenExpiresAt", // epoch ms
  refreshToken: "jibun.refreshToken",
  refreshTokenExpiresAt: "jibun.refreshTokenExpiresAt", // epoch ms
  aiService: "jibun.aiService",
  wizardStep: "jibun.wizardStep",
  cloudflareLinked: "jibun.cloudflareLinked",
} as const;

function get(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function set(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // ストレージ不可（プライベートモード等）は握りつぶす。都度再ログインで動作する
  }
}

export interface StoredTokens {
  accessToken: string;
  accessTokenExpiresAt: number | null;
  refreshToken: string | null;
  refreshTokenExpiresAt: number | null;
}

export function getTokens(): StoredTokens | null {
  const accessToken = get(KEYS.accessToken);
  if (!accessToken) return null;
  const num = (k: string) => {
    const v = get(k);
    return v ? Number(v) : null;
  };
  return {
    accessToken,
    accessTokenExpiresAt: num(KEYS.accessTokenExpiresAt),
    refreshToken: get(KEYS.refreshToken),
    refreshTokenExpiresAt: num(KEYS.refreshTokenExpiresAt),
  };
}

export function setTokens(tokens: StoredTokens | null): void {
  set(KEYS.accessToken, tokens?.accessToken ?? null);
  set(
    KEYS.accessTokenExpiresAt,
    tokens?.accessTokenExpiresAt != null ? String(tokens.accessTokenExpiresAt) : null
  );
  set(KEYS.refreshToken, tokens?.refreshToken ?? null);
  set(
    KEYS.refreshTokenExpiresAt,
    tokens?.refreshTokenExpiresAt != null
      ? String(tokens.refreshTokenExpiresAt)
      : null
  );
}

export function getAiService(): AiService | null {
  const v = get(KEYS.aiService);
  return v === "claude-code" || v === "codex" ? v : null;
}

export function setAiService(v: AiService): void {
  set(KEYS.aiService, v);
}

export function getWizardStep(): WizardStep | "done" | null {
  return get(KEYS.wizardStep) as WizardStep | "done" | null;
}

export function setWizardStep(v: WizardStep | "done"): void {
  set(KEYS.wizardStep, v);
}

export function getCloudflareLinked(): boolean {
  return get(KEYS.cloudflareLinked) === "1";
}

export function setCloudflareLinked(v: boolean): void {
  set(KEYS.cloudflareLinked, v ? "1" : "0");
}

/** ログアウト: トークンのみ破棄（ウィザード進捗・AIサービス選択は残す） */
export function clearTokens(): void {
  setTokens(null);
}
