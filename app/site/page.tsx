"use client";

// サイト詳細（画面一覧 §10-4）— タブ3つ: 直してもらう / 届いた変更 / 公開状況
// v0.2: 静的エクスポート対応のため動的ルートをやめ、/site?name=<repoName>&tab=... のクエリ方式。
// データは usePolling（通常30秒・非表示時停止。F-07-2: 依頼コピー直後は10秒）で取得し、
// 新しい「届いた変更」の到着や公開完了/失敗を画面内トーストで通知する（F-07-1）。

import Link from "next/link";
import { Suspense, useCallback, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import ErrorNotice from "@/components/ErrorNotice";
import FixTab from "@/components/FixTab";
import ProposalsTab from "@/components/ProposalsTab";
import StatusTab from "@/components/StatusTab";
import Toasts, { type Notice, type NoticeKind } from "@/components/Toasts";
import { toAppError } from "@/components/errors";
import { useCurrentUser } from "@/components/useCurrentUser";
import * as githubClient from "@/lib/github-client";
import { usePolling, type UsePollingControls } from "@/lib/polling";
import { TERMS } from "@/lib/terms";
import type { AppError, ChangeProposal, DeployStatus, Site } from "@/lib/types";

const TABS = [
  { key: "fix", label: TERMS.fixTab },
  { key: "proposals", label: TERMS.proposalsTab },
  { key: "status", label: TERMS.statusTab },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const NORMAL_INTERVAL_MS = 30_000;
const FAST_INTERVAL_MS = 10_000; // F-07-2: 依頼コピー直後の待ち受け

function SiteDetail({ repoName }: { repoName: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: userLoading } = useCurrentUser();

  const tabParam = searchParams.get("tab");
  const tab: TabKey = TABS.some((t) => t.key === tabParam)
    ? (tabParam as TabKey)
    : "fix";

  const [site, setSite] = useState<Site | null>(null);
  const [proposals, setProposals] = useState<ChangeProposal[] | null>(null);
  const [loadError, setLoadError] = useState<AppError | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);

  // 前回ポーリング結果（差分検知用。F-07-1）
  const prevProposalNumbers = useRef<Set<number> | null>(null);
  const prevDeployStatus = useRef<DeployStatus | null>(null);
  const noticeSeq = useRef(0);
  // usePolling の操作（setFast 等）を refresh コールバック内から使うための橋渡し
  const pollingRef = useRef<UsePollingControls | null>(null);

  const pushNotice = useCallback((kind: NoticeKind, message: string) => {
    noticeSeq.current += 1;
    const id = noticeSeq.current;
    setNotices((n) => [...n, { id, kind, message }]);
  }, []);

  const dismissNotice = useCallback((id: number) => {
    setNotices((n) => n.filter((x) => x.id !== id));
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const [siteRes, proposalsRes] = await Promise.all([
        githubClient.getSite(repoName),
        githubClient.listProposals(repoName),
      ]);

      // F-07-1: 新しい「届いた変更」の到着を検知して画面内通知
      const prevNums = prevProposalNumbers.current;
      if (prevNums !== null) {
        const arrived = proposalsRes.filter((p) => !prevNums.has(p.number));
        if (arrived.length > 0) {
          pushNotice(
            "info",
            `新しい「${TERMS.proposal}」が届きました。「${TERMS.proposalsTab}」タブで確認できます。`
          );
          pollingRef.current?.setFast(false); // 待ち受け終了（F-07-2）
        }
      }
      prevProposalNumbers.current = new Set(proposalsRes.map((p) => p.number));

      // F-07-1: 公開完了/失敗への変化を検知して画面内通知
      const prevStatus = prevDeployStatus.current;
      if (prevStatus !== null && prevStatus !== siteRes.deployStatus) {
        if (siteRes.deployStatus === "published") {
          pushNotice("success", "サイトの更新が公開されました。");
        } else if (siteRes.deployStatus === "error") {
          pushNotice(
            "error",
            `公開の更新に失敗しました。「${TERMS.statusTab}」タブで対処方法を確認してください。`
          );
        }
      }
      prevDeployStatus.current = siteRes.deployStatus;

      setSite(siteRes);
      setProposals(proposalsRes);
      setLoadError(null);
    } catch (e) {
      setLoadError(toAppError(e));
    }
  }, [user, repoName, pushNotice]);

  const polling = usePolling(refresh, {
    intervalMs: NORMAL_INTERVAL_MS,
    fastIntervalMs: FAST_INTERVAL_MS,
    visibleOnly: true,
  });
  pollingRef.current = polling;

  function switchTab(next: TabKey) {
    router.replace(
      `/site?name=${encodeURIComponent(repoName)}&tab=${next}`,
      { scroll: false }
    );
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
      <Toasts notices={notices} onDismiss={dismissNotice} />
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

        {tab === "fix" &&
          (site ? (
            <FixTab
              repoFullName={site.repoFullName}
              pendingProposalCount={pendingCount}
              onGoToProposals={() => switchTab("proposals")}
              onPromptCopied={() => polling.setFast(true)}
            />
          ) : (
            !loadError && <p className="muted">読み込み中…</p>
          ))}

        {tab === "proposals" && (
          <ProposalsTab
            repoName={repoName}
            proposals={proposals}
            onChanged={polling.refreshNow}
            onGoToFix={() => switchTab("fix")}
            onMerged={() => switchTab("status")}
          />
        )}

        {tab === "status" &&
          (site ? (
            <StatusTab site={site} onChanged={polling.refreshNow} />
          ) : (
            !loadError && <p className="muted">読み込み中…</p>
          ))}
      </main>
    </>
  );
}

function SiteDetailFromQuery() {
  const searchParams = useSearchParams();
  const repoName = searchParams.get("name");

  if (!repoName) {
    return (
      <>
        <Header />
        <main className="container">
          <ErrorNotice message={`表示する${TERMS.site}が指定されていません。${TERMS.site}一覧から選び直してください。`} />
          <p style={{ marginTop: 16 }}>
            <Link href="/dashboard" className="btn btn-primary">
              {TERMS.site}一覧へ戻る
            </Link>
          </p>
        </main>
      </>
    );
  }

  return <SiteDetail repoName={repoName} />;
}

export default function SiteDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="container">
          <p className="muted">読み込み中…</p>
        </main>
      }
    >
      <SiteDetailFromQuery />
    </Suspense>
  );
}
