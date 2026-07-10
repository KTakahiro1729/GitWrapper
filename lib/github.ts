// GitHub API ラッパー（GitHub App / installation token）。
// 環境変数はすべて呼び出し時に読む（ビルド時に落とさない）。

import { Octokit } from "@octokit/rest";
import { createAppAuth } from "@octokit/auth-app";
import { TEMPLATE_REPOS } from "./templates-catalog";
import type { ChangeProposal, HistoryEntry } from "./types";

function getAppCredentials() {
  const appId = process.env.GITHUB_APP_ID;
  // 秘密鍵は改行を \n でエスケープして env に入れる想定
  const privateKey = (process.env.GITHUB_APP_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  if (!appId || !privateKey) {
    throw new Error("GITHUB_APP_ID / GITHUB_APP_PRIVATE_KEY が未設定です");
  }
  return { appId, privateKey };
}

/** installation として認証済みの Octokit を得る */
export function getInstallationOctokit(installationId: number): Octokit {
  const { appId, privateKey } = getAppCredentials();
  return new Octokit({
    authStrategy: createAppAuth,
    auth: { appId, privateKey, installationId },
  });
}

/** installation token（文字列）を直接取得したい場合用 */
export async function getInstallationToken(installationId: number): Promise<string> {
  const { appId, privateKey } = getAppCredentials();
  const auth = createAppAuth({ appId, privateKey, installationId });
  const { token } = await auth({ type: "installation", installationId });
  return token;
}

/**
 * テンプレートリポジトリから新しいリポジトリを生成する（F-03-3, §9.1）。
 * テンプレートは TEMPLATE_REPO_OWNER 配下（templates-catalog.ts の TEMPLATE_REPOS 参照）。
 */
export async function generateRepoFromTemplate(input: {
  octokit: Octokit;
  owner: string; // ユーザーのGitHubアカウント
  repoName: string;
  templateId: string;
  description?: string;
  visibility?: "private" | "public";
}): Promise<{ fullName: string; htmlUrl: string }> {
  const templateOwner = process.env.TEMPLATE_REPO_OWNER;
  if (!templateOwner) throw new Error("TEMPLATE_REPO_OWNER が未設定です");
  const templateRepo = TEMPLATE_REPOS[input.templateId];
  if (!templateRepo) throw new Error(`不明なテンプレートID: ${input.templateId}`);

  const res = await input.octokit.request(
    "POST /repos/{template_owner}/{template_repo}/generate",
    {
      template_owner: templateOwner,
      template_repo: templateRepo,
      owner: input.owner,
      name: input.repoName,
      description: input.description,
      private: (input.visibility ?? "public") === "private",
      include_all_branches: false,
    }
  );
  return { fullName: res.data.full_name, htmlUrl: res.data.html_url };
}

/**
 * main への直接pushを禁止するブランチ保護（要件§12）。
 * PR経由の変更のみ許可（承認数0）。プライベートリポジトリの無料プランでは
 * ブランチ保護が使えないため、失敗しても致命エラーにしない（ベストエフォート）。
 */
export async function protectMainBranch(
  octokit: Octokit,
  owner: string,
  repo: string
): Promise<boolean> {
  try {
    await octokit.repos.updateBranchProtection({
      owner,
      repo,
      branch: "main",
      required_status_checks: null,
      enforce_admins: true,
      required_pull_request_reviews: { required_approving_review_count: 0 },
      restrictions: null,
      allow_force_pushes: false,
      allow_deletions: false,
    });
    return true;
  } catch (e) {
    console.warn(`[github] ブランチ保護の設定に失敗（続行）: ${owner}/${repo}`, e);
    return false;
  }
}

/** Cloudflare Pages のプレビューURLをPRコメントから拾う（ベストエフォート） */
function extractPreviewUrl(text: string | null | undefined): string | null {
  if (!text) return null;
  const m = text.match(/https:\/\/[a-z0-9][a-z0-9.-]*\.pages\.dev[^\s)\]<>"']*/i);
  return m ? m[0] : null;
}

export interface OpenPullRequest {
  number: number;
  title: string;
  body: string | null;
  createdAt: string;
  headSha: string;
  changedFiles: string[];
  /** PR本文・コメントから拾ったプレビューURL（なければ null） */
  previewUrl: string | null;
}

/** オープンPR一覧（F-05-1）。変更ファイルとプレビューURL付き */
export async function listOpenPullRequests(
  octokit: Octokit,
  owner: string,
  repo: string
): Promise<OpenPullRequest[]> {
  const { data: prs } = await octokit.pulls.list({
    owner,
    repo,
    state: "open",
    sort: "created",
    direction: "desc",
    per_page: 30,
  });

  const result: OpenPullRequest[] = [];
  for (const pr of prs) {
    const { data: files } = await octokit.pulls.listFiles({
      owner,
      repo,
      pull_number: pr.number,
      per_page: 100,
    });
    let previewUrl = extractPreviewUrl(pr.body);
    if (!previewUrl) {
      // Cloudflare Pages ボットのコメントに含まれることが多い
      try {
        const { data: comments } = await octokit.issues.listComments({
          owner,
          repo,
          issue_number: pr.number,
          per_page: 30,
        });
        for (const c of comments) {
          previewUrl = extractPreviewUrl(c.body);
          if (previewUrl) break;
        }
      } catch {
        // プレビューURLはベストエフォート
      }
    }
    result.push({
      number: pr.number,
      title: pr.title,
      body: pr.body ?? null,
      createdAt: pr.created_at,
      headSha: pr.head.sha,
      changedFiles: files.map((f) => f.filename),
      previewUrl,
    });
  }
  return result;
}

/** squash merge（F-05-3）。返り値はマージコミットSHA */
export async function squashMergePullRequest(
  octokit: Octokit,
  owner: string,
  repo: string,
  pullNumber: number
): Promise<string> {
  const { data } = await octokit.pulls.merge({
    owner,
    repo,
    pull_number: pullNumber,
    merge_method: "squash",
  });
  return data.sha;
}

/** PRクローズ（F-05-4） */
export async function closePullRequest(
  octokit: Octokit,
  owner: string,
  repo: string,
  pullNumber: number
): Promise<void> {
  await octokit.pulls.update({ owner, repo, pull_number: pullNumber, state: "closed" });
}

/** diff テキスト取得（F-05-5） */
export async function getPullRequestDiff(
  octokit: Octokit,
  owner: string,
  repo: string,
  pullNumber: number
): Promise<string> {
  const res = await octokit.pulls.get({
    owner,
    repo,
    pull_number: pullNumber,
    mediaType: { format: "diff" },
  });
  return res.data as unknown as string;
}

/** main のマージ（反映）履歴（F-06-2）。squash運用のため main の各コミット=1反映 */
export async function listMergeHistory(
  octokit: Octokit,
  owner: string,
  repo: string,
  limit = 30
): Promise<HistoryEntry[]> {
  const { data: commits } = await octokit.repos.listCommits({
    owner,
    repo,
    sha: "main",
    per_page: limit,
  });
  return commits.map((c) => {
    const firstLine = (c.commit.message ?? "").split("\n")[0];
    return {
      sha: c.sha,
      summary: firstLine,
      publishedAt: c.commit.committer?.date ?? c.commit.author?.date ?? "",
      isRevert: /^revert\b/i.test(firstLine) || firstLine.includes("前のバージョンに戻す"),
    };
  });
}

/**
 * F-06-3: 対象マージコミットの revert PR を自動作成して即マージする。
 * git tree を使った実装: 対象コミットの親の tree を内容とする新規コミットを
 * main の先頭に乗せる（= 対象マージ時点より前の状態へサイト全体を戻す）。
 * ※ 同時PRを作らない運用（§9.3）で履歴が直線的である前提。
 */
export async function createAndMergeRevertPR(
  octokit: Octokit,
  owner: string,
  repo: string,
  targetSha: string
): Promise<{ pullNumber: number; mergeSha: string }> {
  // 対象コミットとその親（=戻し先の状態）
  const { data: target } = await octokit.git.getCommit({
    owner,
    repo,
    commit_sha: targetSha,
  });
  const parent = target.parents[0];
  if (!parent) {
    throw new Error("最初のコミットより前には戻せません");
  }
  const { data: parentCommit } = await octokit.git.getCommit({
    owner,
    repo,
    commit_sha: parent.sha,
  });

  // 現在の main の先頭
  const { data: mainRef } = await octokit.git.getRef({
    owner,
    repo,
    ref: "heads/main",
  });
  const headSha = mainRef.object.sha;

  // 親の tree を指す revert コミットを作成
  const shortSha = targetSha.slice(0, 7);
  const { data: revertCommit } = await octokit.git.createCommit({
    owner,
    repo,
    message: `Revert to before ${shortSha}\n\n前のバージョンに戻す操作（じぶんサイト）`,
    tree: parentCommit.tree.sha,
    parents: [headSha],
  });

  // ブランチを切って PR → 即マージ
  const branch = `revert-${shortSha}-${Date.now()}`;
  await octokit.git.createRef({
    owner,
    repo,
    ref: `refs/heads/${branch}`,
    sha: revertCommit.sha,
  });
  const { data: pr } = await octokit.pulls.create({
    owner,
    repo,
    title: `前のバージョンに戻す（${shortSha} の変更を取り消し）`,
    head: branch,
    base: "main",
    body: `変更 ${shortSha} を反映する前の状態にサイト全体を戻します。（自動作成）`,
  });
  const mergeSha = await squashMergePullRequest(octokit, owner, repo, pr.number);

  // 後片付け（失敗しても致命的でない）
  try {
    await octokit.git.deleteRef({ owner, repo, ref: `heads/${branch}` });
  } catch {
    /* noop */
  }
  return { pullNumber: pr.number, mergeSha };
}

/** OpenPullRequest → ChangeProposal（summary は summary.ts で別途生成して合成する） */
export function toChangeProposal(pr: OpenPullRequest, summary: string): ChangeProposal {
  return {
    number: pr.number,
    summary,
    previewUrl: pr.previewUrl,
    createdAt: pr.createdAt,
    title: pr.title,
    changedFiles: pr.changedFiles,
  };
}
