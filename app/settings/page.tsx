"use client";

// 設定（画面一覧 §10-5）— 連携状態・ログアウト・サイト登録解除。
// v0.2: メール通知は廃止（F-07。サーバー状態を持たないため）。
// 連携状態の表示に限り GitHub / Cloudflare のサービス名を出してよい（§6 例外に準ずる）。

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import ConfirmDialog from "@/components/ConfirmDialog";
import ErrorNotice from "@/components/ErrorNotice";
import { toAppError } from "@/components/errors";
import { useCurrentUser } from "@/components/useCurrentUser";
import { AI_SERVICES } from "@/lib/ai-services";
import * as auth from "@/lib/auth";
import * as githubClient from "@/lib/github-client";
import * as storage from "@/lib/storage";
import type { AiService, AppError, Site } from "@/lib/types";

function LinkStateBadge({ linked }: { linked: boolean }) {
  return (
    <span className={linked ? "badge badge-published" : "badge badge-error"}>
      {linked ? "連携済み" : "未連携"}
    </span>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useCurrentUser();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [cloudflareLinked, setCloudflareLinked] = useState(false);
  const [aiService, setAiService] = useState<AiService>("claude-code");
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  // localStorage 由来の状態はマウント後に読む（プリレンダリングとの不一致回避）
  useEffect(() => {
    setCloudflareLinked(storage.getCloudflareLinked());
    const stored = storage.getAiService();
    if (stored) setAiService(stored);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    githubClient
      .listSites()
      .then((sites) => {
        if (!cancelled) setSites(sites);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(toAppError(e));
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  function handleAiServiceChange(next: AiService) {
    setAiService(next);
    storage.setAiService(next);
  }

  function handleLogout() {
    auth.logout();
    router.push("/");
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await githubClient.deleteSiteRegistration(deleteTarget.repoName);
      setSites(
        (s) => s?.filter((x) => x.repoName !== deleteTarget.repoName) ?? null
      );
      setDeleteTarget(null);
    } catch (e) {
      setError(toAppError(e));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  if (userLoading || !user) {
    return (
      <main className="container">
        <p className="muted">読み込み中…</p>
      </main>
    );
  }

  return (
    <>
      <Header />
      <main className="container">
        <h1 style={{ fontSize: 24 }}>設定</h1>

        {error && (
          <ErrorNotice
            message={error.message}
            recoveryPrompt={error.recoveryPrompt}
          />
        )}

        <section className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>連携の状態</h2>
          <div style={{ display: "grid", gap: 12 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>GitHub</div>
                <div className="muted">
                  ログイン中のアカウント: {user.login}
                  （作ったサイトのデータはここに保存されます）
                </div>
              </div>
              <LinkStateBadge linked />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>Cloudflare</div>
                <div className="muted">サイトを無料で公開するための連携です</div>
              </div>
              <LinkStateBadge linked={cloudflareLinked} />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>利用中のAIサービス</div>
                <div className="muted">
                  {AI_SERVICES[aiService].description}
                </div>
              </div>
              <select
                className="select"
                value={aiService}
                onChange={(e) =>
                  handleAiServiceChange(e.target.value as AiService)
                }
                aria-label="利用するAIサービスを選ぶ"
                style={{ flexShrink: 0, width: "auto" }}
              >
                {Object.values(AI_SERVICES).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>ログアウト</h2>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 16,
            }}
          >
            <p className="muted" style={{ margin: 0 }}>
              このサービスのログイン情報は、いま使っているブラウザの中にだけ保存されています。
              ログアウトするとブラウザから消えますが、「GitHubでログイン」を押せばいつでも同じ状態に戻れます。
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleLogout}
              style={{ flexShrink: 0 }}
            >
              ログアウト
            </button>
          </div>
        </section>

        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: 18 }}>サイトの登録解除</h2>
          <p className="muted">
            このサービスでの管理をやめます。作ったものは、あなたのGitHubにそのまま残ります。
          </p>
          {sites === null && <p className="muted">読み込み中…</p>}
          {sites !== null && sites.length === 0 && (
            <p className="muted">登録されているサイトはありません。</p>
          )}
          {sites !== null &&
            sites.map((site) => (
              <div
                key={site.repoName}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 16,
                  padding: "12px 0",
                  borderTop: "1px solid var(--border)",
                }}
              >
                <div style={{ fontWeight: 600 }}>{site.displayName}</div>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setDeleteTarget(site)}
                >
                  登録を解除する
                </button>
              </div>
            ))}
        </section>

        <ConfirmDialog
          open={deleteTarget !== null}
          title="サイトの登録を解除"
          message={`「${deleteTarget?.displayName ?? ""}」の登録を解除します。作ったものは自分のGitHubに残ります。\nこのサービスからの更新や公開の管理はできなくなります。`}
          confirmLabel="登録を解除する"
          danger
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </main>
    </>
  );
}
