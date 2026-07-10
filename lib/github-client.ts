// GitHub API クライアント（v0.2 ステートレス構成）。
// ブラウザから素の fetch で https://api.github.com を直接呼ぶ（依存ゼロ、NFR-1b④）。
// GET系は ETag をメモリキャッシュし If-None-Match で条件付きリクエストにする（NFR-7）。
// エラーはすべて AppError 形（平易な日本語＋次にやること）に翻訳して throw する。

import type {
  AppError,
  ChangeProposal,
  DeployStatus,
  HistoryEntry,
  Site,
  Viewer,
} from "./types";
import { ensureAccessToken } from "./auth";
import { TEMPLATE_REPOS } from "./templates-catalog";
import { summarize } from "./summary-client";

const API_BASE = "https://api.github.com";
/** サイト発見の目印にする topic（DBを持たないため。§types.ts） */
const SITE_TOPIC = "jibun-site";

/** AppError（lib/types.ts）を throw 可能にした例外クラス */
export class AppErrorException extends Error implements AppError {
  error: string;
  recoveryPrompt?: string;
  constructor(appError: AppError) {
    super(appError.message);
    this.name = "AppErrorException";
    this.error = appError.error;
    this.recoveryPrompt = appError.recoveryPrompt;
  }
}

function unauthorizedError(): AppErrorException {
  return new AppErrorException({
    error: "unauthorized",
    message:
      "ログインの有効期限が切れています。もう一度「GitHubでログイン」からログインし直してください。",
  });
}

async function translateError(
  res: Response,
  mergeContext: boolean
): Promise<AppErrorException> {
  let apiMessage = "";
  try {
    const data = (await res.json()) as { message?: string };
    apiMessage = data?.message ?? "";
  } catch {
    // JSONでないエラー応答は無視
  }
  const status = res.status;
  if (status === 401) return unauthorizedError();
  if (
    status === 403 &&
    (res.headers.get("x-ratelimit-remaining") === "0" || /rate limit/i.test(apiMessage))
  ) {
    return new AppErrorException({
      error: "rate_limited",
      message:
        "短時間にアクセスが集中しました。数分ほど時間をおいてから、もう一度お試しください。",
    });
  }
  if (mergeContext && (status === 405 || status === 409)) {
    return new AppErrorException({
      error: "not_mergeable",
      message:
        "この変更はいまのサイトの内容とかみ合わず、そのまま反映できません。いったん「取り下げる」で取り下げてから、AIに同じ内容をもう一度依頼してください。",
    });
  }
  if (status === 403) {
    return new AppErrorException({
      error: "forbidden",
      message:
        "この操作に必要な権限がありません。いったんログアウトして、もう一度「GitHubでログイン」からログインし直してください。",
    });
  }
  if (status === 404) {
    return new AppErrorException({
      error: "not_found",
      message:
        "対象が見つかりませんでした。画面を再読み込みして、もう一度お試しください。",
    });
  }
  if (status === 422) {
    return new AppErrorException({
      error: "unprocessable",
      message:
        "操作を受け付けられませんでした。画面を再読み込みして最新の状態にしてから、もう一度お試しください。",
    });
  }
  return new AppErrorException({
    error: "github_error",
    message: `通信に失敗しました（コード ${status}）。時間をおいてから、もう一度お試しください。`,
  });
}

// ETag キャッシュ（NFR-7）: GET の URL（＋Acceptヘッダ）単位で前回値を保持し、304なら返す
const etagCache = new Map<string, { etag: string; value: unknown }>();

interface RequestOptions {
  body?: unknown;
  /** 既定 application/vnd.github+json */
  accept?: string;
  /** true なら本文を text として返す（diff 取得用） */
  raw?: boolean;
  /** マージ操作か（405/409 のエラーメッセージを切り替える） */
  mergeContext?: boolean;
}

async function request<T>(
  method: string,
  path: string,
  opts: RequestOptions = {}
): Promise<T> {
  const token = await ensureAccessToken();
  if (!token) throw unauthorizedError();

  const url = `${API_BASE}${path}`;
  const accept = opts.accept ?? "application/vnd.github+json";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const isGet = method === "GET";
  const cacheKey = `${accept} ${url}`;
  if (isGet) {
    const cached = etagCache.get(cacheKey);
    if (cached) headers["If-None-Match"] = cached.etag;
  }
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new AppErrorException({
      error: "network",
      message:
        "通信に失敗しました。インターネット接続を確認して、もう一度お試しください。",
    });
  }

  // If-None-Match を付けた場合のみ 304 が返る → 前回値をそのまま使う
  if (isGet && res.status === 304) {
    const cached = etagCache.get(cacheKey);
    if (cached) return cached.value as T;
  }
  if (!res.ok) throw await translateError(res, opts.mergeContext === true);

  const value: unknown =
    res.status === 204 ? undefined : opts.raw ? await res.text() : await res.json();
  if (isGet) {
    const etag = res.headers.get("etag");
    if (etag) etagCache.set(cacheKey, { etag, value });
  }
  return value as T;
}

// ---- GitHub API 応答の最小限の型 ----

interface GhUser {
  login: string;
  avatar_url: string;
  name: string | null;
}

interface GhRepo {
  name: string;
  full_name: string;
  description: string | null;
  created_at: string;
  topics?: string[];
}

interface GhDeployment {
  id: number;
  environment?: string;
  created_at: string;
}

interface GhDeploymentStatus {
  state: string;
  environment_url?: string | null;
  created_at: string;
}

interface GhPull {
  number: number;
  title: string;
  body: string | null;
  created_at: string;
  head: { sha: string };
}

// ---- 公開インターフェース ----

/** ログイン中ユーザー（GET /user。ETagキャッシュされるため何度呼んでも軽い） */
export async function getViewer(): Promise<Viewer> {
  const u = await request<GhUser>("GET", "/user");
  return { login: u.login, avatarUrl: u.avatar_url, name: u.name ?? null };
}

async function ownerLogin(): Promise<string> {
  return (await getViewer()).login;
}

/** 最新 production deployment とその status からデプロイ情報を得る（F-06-1） */
async function fetchDeployInfo(
  repoFullName: string
): Promise<{ status: DeployStatus; url: string | null; at: string | null }> {
  const none = { status: "unknown" as DeployStatus, url: null, at: null };
  try {
    const deployments = await request<GhDeployment[]>(
      "GET",
      `/repos/${repoFullName}/deployments?per_page=10`
    );
    // Cloudflare Pages は environment "Production" / "Preview" を使う
    const prod = deployments.find((d) => /production/i.test(d.environment ?? ""));
    if (!prod) return none;
    const statuses = await request<GhDeploymentStatus[]>(
      "GET",
      `/repos/${repoFullName}/deployments/${prod.id}/statuses?per_page=1`
    );
    const latest = statuses[0];
    if (!latest) return { status: "updating", url: null, at: null };
    const status: DeployStatus =
      latest.state === "success"
        ? "published"
        : latest.state === "error" || latest.state === "failure"
          ? "error"
          : latest.state === "in_progress" ||
              latest.state === "queued" ||
              latest.state === "pending" ||
              latest.state === "waiting"
            ? "updating"
            : "unknown";
    return {
      status,
      url: latest.environment_url || null,
      at: latest.created_at ?? prod.created_at ?? null,
    };
  } catch {
    // デプロイ情報はベストエフォート（権限不足等でも一覧表示は成立させる）
    return none;
  }
}

async function toSite(repo: GhRepo): Promise<Site> {
  const deploy = await fetchDeployInfo(repo.full_name);
  return {
    repoName: repo.name,
    repoFullName: repo.full_name,
    displayName: repo.description?.trim() || repo.name,
    publishedUrl: deploy.url,
    deployStatus: deploy.status,
    lastPublishedAt: deploy.at,
    createdAt: repo.created_at,
  };
}

/** サイト一覧（F-06-1）: topic `jibun-site` の付いたリポジトリ */
export async function listSites(): Promise<Site[]> {
  const repos: GhRepo[] = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await request<GhRepo[]>(
      "GET",
      `/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner`
    );
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const siteRepos = repos.filter((r) => (r.topics ?? []).includes(SITE_TOPIC));
  return Promise.all(siteRepos.map(toSite));
}

/** サイト詳細 */
export async function getSite(repoName: string): Promise<Site> {
  const owner = await ownerLogin();
  const repo = await request<GhRepo>("GET", `/repos/${owner}/${repoName}`);
  return toSite(repo);
}

/** displayName を英数字化し、ランダム4文字サフィックスで衝突を回避したリポジトリ名を作る */
function buildRepoName(displayName: string): string {
  const base =
    displayName
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "site";
  const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return `${base}-${suffix}`;
}

/**
 * サイト作成（F-03-3）: テンプレートから生成 → topic 付与 → ブランチ保護。
 * ブランチ保護は 403/404（プラン制約・伝播待ち等）でも警告のみで続行する。
 */
export async function createSite(input: {
  displayName: string;
  templateId: string;
  visibility?: "private" | "public";
}): Promise<Site> {
  const templateOwner = process.env.NEXT_PUBLIC_TEMPLATE_REPO_OWNER;
  if (!templateOwner) {
    throw new AppErrorException({
      error: "config_missing",
      message:
        "テンプレートの設定が見つかりません。時間をおいて再度お試しいただくか、サービス運営者にお問い合わせください。",
    });
  }
  const templateRepo = TEMPLATE_REPOS[input.templateId];
  if (!templateRepo) {
    throw new AppErrorException({
      error: "unknown_template",
      message: "選ばれたテンプレートが見つかりません。テンプレートを選び直してください。",
    });
  }
  const owner = await ownerLogin();
  const repoName = buildRepoName(input.displayName);

  const repo = await request<GhRepo>(
    "POST",
    `/repos/${templateOwner}/${templateRepo}/generate`,
    {
      body: {
        owner,
        name: repoName,
        description: input.displayName,
        private: (input.visibility ?? "public") === "private",
        include_all_branches: false,
      },
    }
  );

  // サイト発見用の topic（これが「登録」に相当する）
  await request("PUT", `/repos/${repo.full_name}/topics`, {
    body: { names: [SITE_TOPIC] },
  });

  // 表示名は description に保持（generate が description を無視した場合の保険）
  try {
    await request("PATCH", `/repos/${repo.full_name}`, {
      body: { description: input.displayName },
    });
  } catch {
    // description は generate 時にも渡しているためベストエフォート
  }

  // mainへの直接push禁止（要件§12）。失敗しても致命エラーにしない
  try {
    await request("PUT", `/repos/${repo.full_name}/branches/main/protection`, {
      body: {
        required_status_checks: null,
        enforce_admins: true,
        required_pull_request_reviews: { required_approving_review_count: 0 },
        restrictions: null,
        allow_force_pushes: false,
        allow_deletions: false,
      },
    });
  } catch (e) {
    console.warn(`[github-client] ブランチ保護の設定に失敗（続行）: ${repo.full_name}`, e);
  }

  return {
    repoName: repo.name,
    repoFullName: repo.full_name,
    displayName: input.displayName,
    publishedUrl: null,
    deployStatus: "unknown",
    lastPublishedAt: null,
    createdAt: repo.created_at ?? new Date().toISOString(),
  };
}

/** サイト登録の解除: topic を外すだけ（リポジトリは消さない） */
export async function deleteSiteRegistration(repoName: string): Promise<void> {
  const owner = await ownerLogin();
  const topics = await request<{ names: string[] }>(
    "GET",
    `/repos/${owner}/${repoName}/topics`
  );
  await request("PUT", `/repos/${owner}/${repoName}/topics`, {
    body: { names: topics.names.filter((n) => n !== SITE_TOPIC) },
  });
}

/** Cloudflare Pages のプレビューURLをPR本文・コメントから拾う（ベストエフォート） */
function extractPreviewUrl(text: string | null | undefined): string | null {
  if (!text) return null;
  const m = text.match(/https:\/\/[a-z0-9][a-z0-9.-]*\.pages\.dev[^\s)\]<>"']*/i);
  return m ? m[0] : null;
}

/** オープンPR一覧 →「届いた変更」（F-05-1/2） */
export async function listProposals(repoName: string): Promise<ChangeProposal[]> {
  const owner = await ownerLogin();
  const base = `/repos/${owner}/${repoName}`;
  const prs = await request<GhPull[]>(
    "GET",
    `${base}/pulls?state=open&sort=created&direction=desc&per_page=30`
  );

  const result: ChangeProposal[] = [];
  for (const pr of prs) {
    const files = await request<Array<{ filename: string }>>(
      "GET",
      `${base}/pulls/${pr.number}/files?per_page=100`
    );
    const changedFiles = files.map((f) => f.filename);

    let previewUrl = extractPreviewUrl(pr.body);
    if (!previewUrl) {
      // Cloudflare Pages ボットのコメントに含まれることが多い
      try {
        const comments = await request<Array<{ body: string | null }>>(
          "GET",
          `${base}/issues/${pr.number}/comments?per_page=30`
        );
        for (const c of comments) {
          previewUrl = extractPreviewUrl(c.body);
          if (previewUrl) break;
        }
      } catch {
        // プレビューURLはベストエフォート
      }
    }

    const summary = await summarize({
      repoFullName: `${owner}/${repoName}`,
      headSha: pr.head.sha,
      title: pr.title,
      body: pr.body ?? null,
      changedFiles,
    });

    result.push({
      number: pr.number,
      summary,
      previewUrl,
      createdAt: pr.created_at,
      title: pr.title,
      changedFiles,
    });
  }
  return result;
}

/** squash merge の実行。返り値はマージコミットSHA */
async function squashMerge(
  owner: string,
  repoName: string,
  pullNumber: number
): Promise<string> {
  const data = await request<{ sha: string }>(
    "PUT",
    `/repos/${owner}/${repoName}/pulls/${pullNumber}/merge`,
    { body: { merge_method: "squash" }, mergeContext: true }
  );
  return data.sha;
}

/** 「反映して公開する」（F-05-3）: squash merge */
export async function mergeProposal(repoName: string, number: number): Promise<void> {
  const owner = await ownerLogin();
  await squashMerge(owner, repoName, number);
}

/** 「取り下げる」（F-05-4）: PRクローズ */
export async function closeProposal(repoName: string, number: number): Promise<void> {
  const owner = await ownerLogin();
  await request("PATCH", `/repos/${owner}/${repoName}/pulls/${number}`, {
    body: { state: "closed" },
  });
}

/** diff テキスト取得（F-05-5。UI側は <pre> で表示する前提） */
export async function getProposalDiff(repoName: string, number: number): Promise<string> {
  const owner = await ownerLogin();
  return request<string>("GET", `/repos/${owner}/${repoName}/pulls/${number}`, {
    accept: "application/vnd.github.diff",
    raw: true,
  });
}

/** 反映履歴（F-06-2）。squash運用のため main の各コミット=1反映 */
export async function listHistory(repoName: string): Promise<HistoryEntry[]> {
  const owner = await ownerLogin();
  const commits = await request<
    Array<{
      sha: string;
      commit: {
        message: string;
        committer?: { date?: string } | null;
        author?: { date?: string } | null;
      };
    }>
  >("GET", `/repos/${owner}/${repoName}/commits?sha=main&per_page=30`);
  return commits.map((c) => {
    const firstLine = (c.commit.message ?? "").split("\n")[0];
    return {
      sha: c.sha,
      summary: firstLine,
      publishedAt: c.commit.committer?.date ?? c.commit.author?.date ?? "",
      isRevert:
        /^revert\b/i.test(firstLine) || firstLine.includes("前のバージョンに戻す"),
    };
  });
}

/**
 * F-06-3「前のバージョンに戻す」: 対象コミットの親の tree を内容とする revert コミットを
 * main の先頭に乗せる PR を自動作成し、即 squash merge する（v0.1 と同じアルゴリズム）。
 * ※ 同時PRを作らない運用（§9.3）で履歴が直線的である前提。
 */
export async function revertTo(repoName: string, sha: string): Promise<void> {
  const owner = await ownerLogin();
  const base = `/repos/${owner}/${repoName}`;

  // 対象コミットとその親（=戻し先の状態）
  const target = await request<{ parents: Array<{ sha: string }> }>(
    "GET",
    `${base}/git/commits/${sha}`
  );
  const parent = target.parents[0];
  if (!parent) {
    throw new AppErrorException({
      error: "no_parent",
      message: "これより前のバージョンはありません。別の時点を選んでください。",
    });
  }
  const parentCommit = await request<{ tree: { sha: string } }>(
    "GET",
    `${base}/git/commits/${parent.sha}`
  );

  // 現在の main の先頭
  const mainRef = await request<{ object: { sha: string } }>(
    "GET",
    `${base}/git/ref/heads/main`
  );
  const headSha = mainRef.object.sha;

  // 親の tree を指す revert コミットを作成
  const shortSha = sha.slice(0, 7);
  const revertCommit = await request<{ sha: string }>("POST", `${base}/git/commits`, {
    body: {
      message: `Revert to before ${shortSha}\n\n前のバージョンに戻す操作（じぶんサイト）`,
      tree: parentCommit.tree.sha,
      parents: [headSha],
    },
  });

  // ブランチを切って PR → 即マージ
  const branch = `revert-${shortSha}-${Date.now()}`;
  await request("POST", `${base}/git/refs`, {
    body: { ref: `refs/heads/${branch}`, sha: revertCommit.sha },
  });
  const pr = await request<{ number: number }>("POST", `${base}/pulls`, {
    body: {
      title: `前のバージョンに戻す（${shortSha} の変更を取り消し）`,
      head: branch,
      base: "main",
      body: `変更 ${shortSha} を反映する前の状態にサイト全体を戻します。（自動作成）`,
    },
  });
  await squashMerge(owner, repoName, pr.number);

  // 後片付け（失敗しても致命的でない）
  try {
    await request("DELETE", `${base}/git/refs/heads/${branch}`);
  } catch {
    /* noop */
  }
}
