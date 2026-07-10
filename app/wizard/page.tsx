"use client";

// 初回セットアップウィザード（F-02）
// 5ステップ・進捗バー付き。v0.2: 進捗は localStorage（lib/storage）に保存し、
// 保存済みステップから再開する（F-02-3）。サーバーAPIは使わない。
// ログイン状態は「トークンがあるか」＋ githubClient.getViewer() の成否で判定。

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Viewer, WizardStep } from "@/lib/types";
import * as storage from "@/lib/storage";
import * as githubClient from "@/lib/github-client";
import ProgressBar, { STEP_ORDER } from "./ProgressBar";
import StepGithubAccount from "./StepGithubAccount";
import StepServiceLink from "./StepServiceLink";
import StepCloudflare from "./StepCloudflare";
import StepAiSelect from "./StepAiSelect";
import StepFirstSite from "./StepFirstSite";

export default function WizardPage() {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(false);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [step, setStep] = useState<WizardStep | null>(null);

  // 初回表示: ログイン状態と保存済みステップを確認して再開（F-02-3）
  useEffect(() => {
    let cancelled = false;

    const saved = storage.getWizardStep();
    if (saved === "done") {
      router.replace("/dashboard");
      return;
    }

    const hasTokens = storage.getTokens() !== null;
    setLoggedIn(hasTokens);
    // 保存済みステップがなければ、ログイン済みならステップ2（連携確認）から、
    // 未ログインならステップ1から始める
    setStep(saved ?? (hasTokens ? "service-link" : "github-account"));

    if (hasTokens) {
      githubClient
        .getViewer()
        .then((v) => {
          if (!cancelled) setViewer(v);
        })
        .catch(() => {
          // トークンが無効（期限切れ等）→ 未連携としてステップ2で再ログインを促す
          if (!cancelled) {
            setLoggedIn(false);
            setViewer(null);
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [router]);

  function goTo(next: WizardStep) {
    setStep(next);
    storage.setWizardStep(next); // 進捗保存（F-02-3）
    window.scrollTo({ top: 0 });
  }

  function goNext(current: WizardStep) {
    const index = STEP_ORDER.indexOf(current);
    if (index < STEP_ORDER.length - 1) goTo(STEP_ORDER[index + 1]);
  }

  function goBack(current: WizardStep) {
    const index = STEP_ORDER.indexOf(current);
    if (index > 0) goTo(STEP_ORDER[index - 1]);
  }

  if (step === null) {
    return (
      <main className="container" style={{ maxWidth: 640 }}>
        <p className="muted" style={{ textAlign: "center", padding: "64px 0" }}>
          読み込んでいます…
        </p>
      </main>
    );
  }

  return (
    <main className="container" style={{ maxWidth: 640 }}>
      <header style={{ textAlign: "center", marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>はじめての準備</h1>
        <p className="muted" style={{ margin: 0 }}>
          あと少しで、あなたのサイトが公開できます。途中でやめても、続きから再開できます。
        </p>
      </header>

      <ProgressBar current={step} />

      {step === "github-account" && (
        <StepGithubAccount onNext={() => goNext("github-account")} />
      )}
      {step === "service-link" && (
        <StepServiceLink
          loggedIn={loggedIn}
          viewer={viewer}
          onNext={() => goNext("service-link")}
          onBack={() => goBack("service-link")}
        />
      )}
      {step === "cloudflare-link" && (
        <StepCloudflare
          onNext={() => goNext("cloudflare-link")}
          onBack={() => goBack("cloudflare-link")}
        />
      )}
      {step === "ai-select" && (
        <StepAiSelect
          onNext={() => goNext("ai-select")}
          onBack={() => goBack("ai-select")}
        />
      )}
      {step === "first-site" && (
        <StepFirstSite
          onBack={() => goBack("first-site")}
          onDone={() => storage.setWizardStep("done")}
        />
      )}
    </main>
  );
}
