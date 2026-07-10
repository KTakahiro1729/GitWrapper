// F-08: 変更サマリー生成（唯一のAI API利用箇所）。
// 優先順: ①PR本文の日本語要約（API呼び出し省略） ②Anthropic API ③PRタイトルそのまま。
// summaries_cache でキャッシュし、SUMMARY_DAILY_LIMIT で1ユーザー1日の生成回数を制限する。

import {
  countApiSummariesToday,
  getCachedSummary,
  setCachedSummary,
} from "./db";

const JAPANESE_RE = /[぀-ゟ゠-ヿ一-鿿]/;

/** PR本文から日本語の要約段落を抽出する（F-08-2）。見つからなければ null */
export function extractJapaneseSummary(body: string | null | undefined): string | null {
  if (!body) return null;
  // markdown見出し・コードブロック・URLだけの行を除き、日本語を含む最初の段落を採用
  const withoutCode = body.replace(/```[\s\S]*?```/g, "");
  const paragraphs = withoutCode
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split("\n")
        .map((l) => l.replace(/^#+\s*/, "").replace(/^[-*>]\s*/, "").trim())
        .filter(Boolean)
        .join(" ")
    )
    .filter(Boolean);
  for (const p of paragraphs) {
    if (JAPANESE_RE.test(p) && !/^https?:\/\//.test(p)) {
      return p.length > 200 ? `${p.slice(0, 200)}…` : p;
    }
  }
  return null;
}

async function callAnthropic(input: {
  title: string;
  body: string | null;
  changedFiles: string[];
}): Promise<string | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const model = process.env.SUMMARY_MODEL || "claude-haiku-4-5-20251001";
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 300,
        system:
          "あなたはWebサイト管理サービスのアシスタントです。プルリクエストの内容を、プログラミングを知らない人に伝わる平易な日本語1〜2文で要約してください。専門用語（PR、コミット、マージ等）は使わないでください。要約文のみを出力してください。",
        messages: [
          {
            role: "user",
            content: [
              `タイトル: ${input.title}`,
              `説明: ${input.body ?? "(なし)"}`,
              `変更されたファイル: ${input.changedFiles.join(", ") || "(不明)"}`,
            ].join("\n"),
          },
        ],
      }),
    });
    if (!res.ok) {
      console.warn(`[summary] Anthropic API エラー: ${res.status}`);
      return null;
    }
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text = data.content?.find((c) => c.type === "text")?.text?.trim();
    return text || null;
  } catch (e) {
    console.warn("[summary] Anthropic API 呼び出しに失敗（タイトルで代替）", e);
    return null;
  }
}

export interface SummarizeInput {
  userId: string;
  repoFullName: string;
  prNumber: number;
  /** headSha が変わったら要約を作り直すためキャッシュキーに含める */
  headSha: string;
  title: string;
  body: string | null;
  changedFiles: string[];
}

/** PRの日本語サマリーを取得する（F-08-1/2） */
export async function summarizeProposal(input: SummarizeInput): Promise<string> {
  const cacheKey = `${input.repoFullName}#${input.prNumber}@${input.headSha}`;
  const cached = getCachedSummary(cacheKey);
  if (cached) return cached;

  // ① AI側がPR説明文に書いた日本語要約を優先（コスト最小化）
  const fromBody = extractJapaneseSummary(input.body);
  if (fromBody) {
    setCachedSummary({ cacheKey, userId: input.userId, summary: fromBody, source: "pr-body" });
    return fromBody;
  }

  // ② 上限内であれば Anthropic API で生成
  const limit = Number(process.env.SUMMARY_DAILY_LIMIT || 50);
  if (countApiSummariesToday(input.userId) < limit) {
    const generated = await callAnthropic(input);
    if (generated) {
      setCachedSummary({ cacheKey, userId: input.userId, summary: generated, source: "api" });
      return generated;
    }
  }

  // ③ フォールバック: タイトルそのまま（キャッシュはするがAPI枠は消費しない）
  setCachedSummary({ cacheKey, userId: input.userId, summary: input.title, source: "title" });
  return input.title;
}
