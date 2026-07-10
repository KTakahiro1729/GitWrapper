"use client";

// サイト詳細（画面一覧 §10-4）— タブ3つ: 直してもらう / 届いた変更 / 公開状況
// タブは ?tab= で切り替え。届いた変更は15秒ごとに自動更新。

import { Suspense, use, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import ErrorNotice from "@/components/ErrorNotice";
import FixTab from "@/components/FixTab";
import ProposalsTab from "@/components/ProposalsTab";
import StatusTab from "@/components/StatusTab";
import { apiFetch, ApiCallError } from "@/components/api";
import { useCurrentUser } from "@/components/useCurrentUser";
import { TERMS } from "@/lib/terms";
import type { ChangeProposal, Site } from "@/lib/types";

const TABS = [
  { key: "fix", label: TERMS.fixTab },
  { key: "proposals", label: TERMS.proposalsTab },
  { key: "status", label: TERMS.statusTab },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const POLL_INTERVAL_MS = 15_000;

function SiteDetail({ siteId }: { siteId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: userLoading } = useCurrentUser();

  const tabParam = searchParams.get("tab");
  const tab: TabKey = TABS.some((t) => t.key === tabParam)
    ? (tabParam as TabKey)
    : "fix";

  const [site, setSite] = useState<Site | null>(null);
  const [proposals, setProposals] = useState<ChangeProposal[] | null>(null);
  const [loadError, setLoadError] = useState<ApiCallError | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [siteRes, proposalsRes] = await Promise.all([
        apiFetch<{ site: Site }>(`/api/sites/${siteId}`),
        apiFetch<{ proposals: ChangeProposal[] }>(
          `/api/sites/${siteId}/proposals`
        ),
      ]);
      setSite(siteRes.site);
      setProposals(proposalsRes.proposals);
      setLoadError(null);
    } catch (e) {
      setLoadError(e as ApiCallError);
    }
  }, [siteId]);

  // 初回読み込み + 15秒ポーリング（届いた変更の到着・デプロイ状態の更新）
  useEffect(() => {
    if (!user) return;
    refresh();
    const timer = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [user, refresh]);

  function switchTab(next: TabKey) {
    router.replace(`/sites/${siteId}?tab=${next}`, { scroll: false });
  }

  if (userLoading) {
    return (
      <main className="container">
        <p className="muted">読み込み中…</p>
      </main>
    );
  }

  const pendingCount = proposals?.length ?? 0;

  return (
    <>
      <Header />
      <main className="container">
        <h1 style={{ fontSize: 24, marginBottom: 16 }}>
          {site ? site.displayName : "読み込み中…"}
        </h1>

        <div
          role="tablist"
          style={{
            display: "flex",
            gap: 4,
            borderBottom: "1px solid var(--border)",
            marginBottom: 24,
          }}
        >
          {TABS.map((t) => {
            const active = t.key === tab;
            const showCount = t.key === "proposals" && pendingCount > 0;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(t.key)}
                style={{
                  font: "inherit",
                  fontSize: 15,
                  padding: "10px 18px",
                  cursor: "pointer",
                  background: "none",
                  border: "none",
                  borderBottom: active
                    ? "3px solid var(--primary)"
                    : "3px solid transparent",
                  color: active ? "var(--primary)" : "var(--text)",
                  fontWeight: active ? 600 : 400,
                }}
              >
                {t.label}
                {showCount && (
                  <span
                    className="badge badge-updating"
                    style={{ marginLeft: 6 }}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {loadError && site === null && (
          <ErrorNotice
            message={loadError.message}
            recoveryPrompt={loadError.recoveryPrompt}
          />
        )}

        {tab === "fix" && (
          <FixTab
            siteId={siteId}
            pendingProposalCount={pendingCount}
            onGoToProposals={() => switchTab("proposals")}
          />
        )}

        {tab === "proposals" && (
          <ProposalsTab
            siteId={siteId}
            proposals={proposals}
            onChanged={refresh}
            onGoToFix={() => switchTab("fix")}
            onMerged={() => switchTab("status")}
          />
        )}

        {tab === "status" &&
          (site ? (
            <StatusTab site={site} onChanged={refresh} />
          ) : (
            <p className="muted">読み込み中…</p>
          ))}
      </main>
    </>
  );
}

export default function SiteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <main className="container">
          <p className="muted">読み込み中…</p>
        </main>
      }
    >
      <SiteDetail siteId={id} />
    </Suspense>
  );
}
