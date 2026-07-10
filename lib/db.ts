// SQLite（better-sqlite3）データ層。
// 環境変数未設定でもモジュール読み込み時には落ちないよう、接続は遅延初期化する。

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type {
  AiService,
  DeployStatus,
  OperationLog,
  Site,
  User,
  WizardStep,
} from "./types";

// --- 接続（dev のホットリロードで多重接続しないよう globalThis にキャッシュ） ---

const globalForDb = globalThis as unknown as { __jibunDb?: Database.Database };

function getDb(): Database.Database {
  if (globalForDb.__jibunDb) return globalForDb.__jibunDb;
  const path = resolve(process.env.DATABASE_PATH || "./data/app.sqlite");
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  globalForDb.__jibunDb = db;
  return db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      github_login TEXT NOT NULL,
      github_user_id INTEGER NOT NULL UNIQUE,
      email TEXT,
      ai_service TEXT NOT NULL DEFAULT 'claude-code',
      installation_id INTEGER,
      wizard_step TEXT NOT NULL DEFAULT 'github-account',
      cloudflare_linked INTEGER NOT NULL DEFAULT 0,
      email_notifications INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      display_name TEXT NOT NULL,
      repo_name TEXT NOT NULL,
      repo_full_name TEXT NOT NULL UNIQUE,
      template_id TEXT NOT NULL,
      published_url TEXT,
      deploy_status TEXT NOT NULL DEFAULT 'unknown',
      last_published_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS operation_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      site_id TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS wizard_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      step TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS summaries_cache (
      cache_key TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      source TEXT NOT NULL, -- 'pr-body' | 'api' | 'title'
      created_at TEXT NOT NULL
    );
  `);
}

// --- 行 → 共有型 の変換 ---

/* eslint-disable @typescript-eslint/no-explicit-any */
function rowToUser(r: any): User {
  return {
    id: r.id,
    githubLogin: r.github_login,
    githubUserId: r.github_user_id,
    email: r.email ?? null,
    aiService: r.ai_service as AiService,
    installationId: r.installation_id ?? null,
    wizardStep: r.wizard_step as User["wizardStep"],
    cloudflareLinked: !!r.cloudflare_linked,
    emailNotifications: !!r.email_notifications,
    createdAt: r.created_at,
  };
}

function rowToSite(r: any): Site {
  return {
    id: r.id,
    userId: r.user_id,
    displayName: r.display_name,
    repoName: r.repo_name,
    repoFullName: r.repo_full_name,
    templateId: r.template_id,
    publishedUrl: r.published_url ?? null,
    deployStatus: r.deploy_status as DeployStatus,
    lastPublishedAt: r.last_published_at ?? null,
    createdAt: r.created_at,
  };
}

const now = () => new Date().toISOString();

// --- users ---

export function upsertUserByGithubId(input: {
  githubUserId: number;
  githubLogin: string;
  email?: string | null;
}): User {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM users WHERE github_user_id = ?")
    .get(input.githubUserId);
  if (existing) {
    db.prepare(
      "UPDATE users SET github_login = ?, email = COALESCE(?, email) WHERE github_user_id = ?"
    ).run(input.githubLogin, input.email ?? null, input.githubUserId);
    return rowToUser(
      db.prepare("SELECT * FROM users WHERE github_user_id = ?").get(input.githubUserId)
    );
  }
  const id = randomUUID();
  db.prepare(
    `INSERT INTO users (id, github_login, github_user_id, email, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, input.githubLogin, input.githubUserId, input.email ?? null, now());
  return getUserById(id)!;
}

export function getUserById(id: string): User | null {
  const r = getDb().prepare("SELECT * FROM users WHERE id = ?").get(id);
  return r ? rowToUser(r) : null;
}

export function getUserByGithubId(githubUserId: number): User | null {
  const r = getDb()
    .prepare("SELECT * FROM users WHERE github_user_id = ?")
    .get(githubUserId);
  return r ? rowToUser(r) : null;
}

export function updateUser(
  id: string,
  fields: Partial<
    Pick<
      User,
      | "aiService"
      | "installationId"
      | "wizardStep"
      | "cloudflareLinked"
      | "emailNotifications"
      | "email"
    >
  >
): User | null {
  const db = getDb();
  const map: Record<string, string> = {
    aiService: "ai_service",
    installationId: "installation_id",
    wizardStep: "wizard_step",
    cloudflareLinked: "cloudflare_linked",
    emailNotifications: "email_notifications",
    email: "email",
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    sets.push(`${map[k]} = ?`);
    values.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
  }
  if (sets.length > 0) {
    db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).run(...values, id);
  }
  return getUserById(id);
}

// --- sites ---

export function createSite(input: {
  userId: string;
  displayName: string;
  repoName: string;
  repoFullName: string;
  templateId: string;
}): Site {
  const id = randomUUID();
  getDb()
    .prepare(
      `INSERT INTO sites (id, user_id, display_name, repo_name, repo_full_name, template_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.userId,
      input.displayName,
      input.repoName,
      input.repoFullName,
      input.templateId,
      now()
    );
  return getSiteById(id)!;
}

export function getSiteById(id: string): Site | null {
  const r = getDb().prepare("SELECT * FROM sites WHERE id = ?").get(id);
  return r ? rowToSite(r) : null;
}

export function getSiteByRepoFullName(repoFullName: string): Site | null {
  const r = getDb()
    .prepare("SELECT * FROM sites WHERE repo_full_name = ?")
    .get(repoFullName);
  return r ? rowToSite(r) : null;
}

export function listSitesByUser(userId: string): Site[] {
  return getDb()
    .prepare("SELECT * FROM sites WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId)
    .map(rowToSite);
}

export function updateSite(
  id: string,
  fields: Partial<Pick<Site, "publishedUrl" | "deployStatus" | "lastPublishedAt" | "displayName">>
): Site | null {
  const map: Record<string, string> = {
    publishedUrl: "published_url",
    deployStatus: "deploy_status",
    lastPublishedAt: "last_published_at",
    displayName: "display_name",
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    sets.push(`${map[k]} = ?`);
    values.push(v);
  }
  if (sets.length > 0) {
    getDb().prepare(`UPDATE sites SET ${sets.join(", ")} WHERE id = ?`).run(...values, id);
  }
  return getSiteById(id);
}

export function deleteSite(id: string): void {
  getDb().prepare("DELETE FROM sites WHERE id = ?").run(id);
}

// --- operation_logs（NFR-6 破壊的操作の監査ログ） ---

export function insertOperationLog(input: {
  userId: string;
  siteId: string;
  action: OperationLog["action"];
  detail: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO operation_logs (id, user_id, site_id, action, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(randomUUID(), input.userId, input.siteId, input.action, input.detail, now());
}

// --- wizard_events（F-02-3 離脱計測） ---

export function insertWizardEvent(userId: string, step: WizardStep | "done"): void {
  getDb()
    .prepare("INSERT INTO wizard_events (id, user_id, step, created_at) VALUES (?, ?, ?, ?)")
    .run(randomUUID(), userId, step, now());
}

// --- summaries_cache（F-08） ---

export function getCachedSummary(cacheKey: string): string | null {
  const r = getDb()
    .prepare("SELECT summary FROM summaries_cache WHERE cache_key = ?")
    .get(cacheKey) as { summary: string } | undefined;
  return r?.summary ?? null;
}

export function setCachedSummary(input: {
  cacheKey: string;
  userId: string;
  summary: string;
  source: "pr-body" | "api" | "title";
}): void {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO summaries_cache (cache_key, user_id, summary, source, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(input.cacheKey, input.userId, input.summary, input.source, now());
}

/** 当日（UTC）にAPI呼び出しで生成したサマリー数（SUMMARY_DAILY_LIMIT 用） */
export function countApiSummariesToday(userId: string): number {
  const today = new Date().toISOString().slice(0, 10);
  const r = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM summaries_cache
       WHERE user_id = ? AND source = 'api' AND created_at >= ?`
    )
    .get(userId, `${today}T00:00:00.000Z`) as { n: number };
  return r.n;
}
