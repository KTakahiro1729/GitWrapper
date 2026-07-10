// 共有型定義 — v0.2 ステートレス構成。
// サーバーDBは存在しない。ここにある型はすべて GitHub API 応答 or localStorage から組み立てる。
// 変更する場合は docs/client-contract.md も更新すること。

/** 選択可能なAIコーディングサービス（F-02-4） */
export type AiService = "claude-code" | "codex";

/** サイトのデプロイ状態（F-06-1）。UIでは「公開中/更新中/エラー」と表示する */
export type DeployStatus = "published" | "updating" | "error" | "unknown";

/** セットアップウィザードのステップ（F-02-1）。進捗は localStorage に保持 */
export type WizardStep =
  | "github-account"
  | "service-link"
  | "cloudflare-link"
  | "ai-select"
  | "first-site";

/** ログイン中のGitHubユーザー（GET /user から都度取得。永続化しない） */
export interface Viewer {
  login: string;
  avatarUrl: string;
  name: string | null;
}

/**
 * サイト = ユーザーのGitHubアカウント配下のリポジトリ。
 * 発見方法: リポジトリの topic `jibun-site` を目印にする（DBを持たないため）。
 * displayName はリポジトリの description に保持する。
 */
export interface Site {
  /** リポジトリ名（= サイトの一意ID として使う） */
  repoName: string;
  repoFullName: string; // owner/repo
  /** UI上の表示名（リポジトリ description 由来。空なら repoName） */
  displayName: string;
  /** 公開URL（*.pages.dev 等）。GitHub Deployments の environment_url 由来。不明なら null */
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
  /** /template-previews/<id>.svg */
  previewImage: string;
}

/**
 * アプリ内エラーの共通形。message は必ず「次にやること」を含む平易な日本語（NFR-5）。
 * GitHub API のエラーはクライアント側でこの形に翻訳する。
 */
export interface AppError {
  error: string;
  message: string;
  /** AIに貼って相談するための復旧プロンプト（F-06-4）。ある場合のみ */
  recoveryPrompt?: string;
}
