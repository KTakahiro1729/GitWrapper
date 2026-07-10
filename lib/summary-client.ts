// F-08: 変更サマリー生成（クライアント版）。
// 優先順: ①PR本文の日本語要約（API呼び出し省略） ②Worker /summary ③PRタイトル。
// extractJapaneseSummary は依存ゼロの純関数（tests/summary.test.ts から直接 import される）。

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

export interface SummarizeInput {
  /** owner/repo（キャッシュキーに使う） */
  repoFullName: string;
  /** headSha が変わったら要約を作り直すためキャッシュキーに含める */
  headSha: string;
  title: string;
  body: string | null;
  changedFiles: string[];
}

function cacheKey(input: SummarizeInput): string {
  return `jibun.summary.${input.repoFullName}.${input.headSha}`;
}

function cacheGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function cacheSet(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // キャッシュ不可でも動作に支障なし
  }
}

async function callWorkerSummary(input: SummarizeInput): Promise<string | null> {
  const base = (process.env.NEXT_PUBLIC_WORKER_URL ?? "").replace(/\/+$/, "");
  if (!base) return null;
  try {
    const res = await fetch(`${base}/summary`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: input.title,
        body: input.body ?? "",
        files: input.changedFiles,
      }),
    });
    // 501 = Worker側にAPIキー未設定 → フォールバック
    if (!res.ok) return null;
    const data = (await res.json()) as { summary?: string };
    return data.summary?.trim() || null;
  } catch {
    return null;
  }
}

/** PRの日本語サマリーを取得する（F-08-1/2）。sessionStorage で headSha 単位キャッシュ */
export async function summarize(pr: SummarizeInput): Promise<string> {
  const key = cacheKey(pr);
  const cached = cacheGet(key);
  if (cached) return cached;

  // ① AI側がPR説明文に書いた日本語要約を優先（コスト最小化）
  const fromBody = extractJapaneseSummary(pr.body);
  if (fromBody) {
    cacheSet(key, fromBody);
    return fromBody;
  }

  // ② Worker 経由で生成 → ③ 失敗時はタイトルへフォールバック
  const generated = await callWorkerSummary(pr);
  const summary = generated ?? pr.title;
  cacheSet(key, summary);
  return summary;
}
