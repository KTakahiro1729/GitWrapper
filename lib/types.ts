// 共有型定義 — サーバー/クライアント双方から参照する契約。
// ここを変更する場合は docs/api-contract.md も更新すること。

/** 選択可能なAIコーディングサービス（F-02-4） */
export type AiService = "claude-code" | "codex";

/** サイトのデプロイ状態（F-06-1）。UIでは「公開中/更新中/エラー」と表示する */
export type DeployStatus = "published" | "updating" | "error" | "unknown";

/** セットアップウィザードのステップ（F-02-1） */
export type WizardStep =
  | "github-account"
  | "service-link"
  | "cloudflare-link"
  | "ai-select"
  | "first-site";

export interface User {
  id: string;
  githubLogin: string;
  githubUserId: number;
  email: string | null;
  aiService: AiService;
  /** GitHub App の installation id（連携完了後に設定） */
  installationId: number | null;
  wizardStep: WizardStep | "done";
  cloudflareLinked: boolean;
  emailNotifications: boolean;
  createdAt: string;
}

/** サイト = 内部的には1リポジトリ + Cloudflare Pages プロジェクト */
export interface Site {
  id: string;
  userId: string;
  /** UI上の表示名（日本語可） */
  displayName: string;
  /** リポジトリ名（英数字・ハイフン） */
  repoName: string;
  repoFullName: string; // owner/repo
  templateId: string;
  /** 公開URL（*.pages.dev 等）。Cloudflare連携完了までは null */
  publishedUrl: string | null;
  deployStatus: DeployStatus;
  lastPublishedAt: string | null;
  createdAt: string;
}

/** 「届いた変更」 = オープンPRのUI表現（F-05） */
export interface ChangeProposal {
  /** PR番号（内部ID。UIには表示しない） */
  number: number;
  /** 日本語の平易なサマリー（F-08） */
  summary: string;
  /** お試しページURL（プレビューデプロイ）。未生成なら null */
  previewUrl: string | null;
  createdAt: string;
  /** 詳細画面での任意表示用（F-05-5） */
  title: string;
  changedFiles: string[];
}

/** 反映履歴の1件（F-06-2）。内部的にはmainへのマージコミット */
export interface HistoryEntry {
  /** マージコミットSHA（巻き戻しの対象指定に使う） */
  sha: string;
  summary: string;
  publishedAt: string;
  /** revert によって作られたエントリか */
  isRevert: boolean;
}

/** サイトテンプレート（F-03-1） */
export interface SiteTemplate {
  id: string;
  name: string;
  description: string;
  /** /templates/<id>/preview.png 等の静的パス */
  previewImage: string;
}

/** 破壊的操作の監査ログ（NFR-6） */
export interface OperationLog {
  id: string;
  userId: string;
  siteId: string;
  action: "merge" | "close" | "revert" | "delete-site" | "create-site";
  detail: string;
  createdAt: string;
}

/** APIエラーの共通形。message は必ず「次にやること」を含む平易な日本語（NFR-5） */
export interface ApiError {
  error: string;
  message: string;
  /** AIに貼って相談するための復旧プロンプト（F-06-4）。ある場合のみ */
  recoveryPrompt?: string;
}
