// AIコーディングサービスの導線設定（要件 §12: 仕様変更に備えて外部化）。
// URLや文言の変更はこのファイルのみで完結させる。

import type { AiService } from "./types";

export interface AiServiceConfig {
  id: AiService;
  label: string;
  /** 新規セッションを開くURL（F-04-3） */
  newSessionUrl: string;
  /** ウィザードでの説明文 */
  description: string;
  /** 対象リポジトリの指定方法の説明（プロンプト冒頭に入れる） */
  repoInstruction: (repoFullName: string) => string;
}

export const AI_SERVICES: Record<AiService, AiServiceConfig> = {
  "claude-code": {
    id: "claude-code",
    label: "Claude Code（Web）",
    newSessionUrl: "https://claude.ai/code",
    description:
      "Anthropic社のAIコーディングサービスです。Claude Pro/Maxプランで利用できます。",
    repoInstruction: (repo) =>
      `対象リポジトリ: ${repo}（GitHub連携でこのリポジトリを選択してください）`,
  },
  codex: {
    id: "codex",
    label: "Codex（ChatGPT）",
    newSessionUrl: "https://chatgpt.com/codex",
    description:
      "OpenAI社のAIコーディングサービスです。ChatGPT Plus/Proプランで利用できます。",
    repoInstruction: (repo) =>
      `対象リポジトリ: ${repo}（Codexの環境設定でこのリポジトリを選択してください）`,
  },
};
