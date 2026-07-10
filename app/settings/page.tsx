"use client";

// 設定（画面一覧 §10-5）— 連携状態・メール通知・サイト削除。
// 連携状態の表示に限り GitHub / Cloudflare のサービス名を出してよい（§6 例外に準ずる）。

import { useEffect, useState } from "react";
import Header from "@/components/Header";
import ConfirmDialog from "@/components/ConfirmDialog";
import ErrorNotice from "@/components/ErrorNotice";
import { apiFetch, ApiCallError } from "@/components/api";
import { useCurrentUser } from "@/components/useCurrentUser";
import { AI_SERVICES } from "@/lib/ai-services";
import type { Site } from "@/lib/types";

function LinkStateBadge({ linked }: { linked: boolean }) {
  return (
    <span className={linked ? "badge badge-published" : "badge badge-error"}>
      {linked ? "連携済み" : "未連携"}
    </span>
  );
}

export default function SettingsPage() {
  const { user, loading: userLoading } = useCurrentUser();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [emailOn, setEmailOn] = useState<boolean | null>(null);
  const [savingEmail, setSavingEmail] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<ApiCallError | null>(null);

  useEffect(() => {
    if (!user) return;
    setEmailOn(user.emailNotifications);
    let cancelled = false;
    apiFetch<{ sites: Site[] }>("/api/sites")
      .then(({ sites }) => {
        if (!cancelled) setSites(sites);
      })
      .catch((e: ApiCallError) => {
        if (!cancelled) setError(e);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function toggleEmail() {
    if (emailOn === null || savingEmail) return;
    const next = !emailOn;
    setSavingEmail(true);
    setError(null);
    try {
      await apiFetch("/api/me", {
        method: "PATCH",
        body: JSON.stringify({ emailNotifications: next }),
      });
      setEmailOn(next);
    } catch (e) {
      setError(e as ApiCallError);
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/api/sites/${deleteTarget.id}`, { method: "DELETE" });
      setSites((s) => s?.filter((x) => x.id !== deleteTarget.id) ?? null);
      setDeleteTarget(null);
    } catch (e) {
      setError(e as ApiCallError);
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

  const aiService = AI_SERVICES[user.aiService];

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
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>GitHub</div>
                <div className="muted">
                  アカウント: {user.githubLogin}
                  （作ったサイトのデータはここに保存されます）
                </div>
              </div>
              <LinkStateBadge linked={user.installationId !== null} />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>Cloudflare</div>
                <div className="muted">サイトを無料で公開するための連携です</div>
              </div>
              <LinkStateBadge linked={user.cloudflareLinked} />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>利用中のAIサービス</div>
                <div className="muted">{aiService.description}</div>
              </div>
              <span className="badge badge-unknown">{aiService.label}</span>
            </div>
          </div>
        </section>

        <section className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>メール通知</h2>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 16,
            }}
          >
            <p className="muted" style={{ margin: 0 }}>
              変更が届いたとき・公開が完了/失敗したときにメールでお知らせします。
            </p>
            <button
              type="button"
              className={emailOn ? "btn btn-primary" : "btn btn-secondary"}
              onClick={toggleEmail}
              disabled={savingEmail || emailOn === null}
              aria-pressed={emailOn === true}
              style={{ flexShrink: 0 }}
            >
              {savingEmail ? "保存中…" : emailOn ? "オン" : "オフ"}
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
                key={site.id}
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
