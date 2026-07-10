// F-04: AIサービスに貼り付けるプロンプトの組み立て（純関数・テスト対象）。
// 注意: node --test（strip-types）で直接実行できるよう、相対importは型のみ（実行時依存なし）にする。

/** プロンプトに必ず含める制約4点（F-04-2）。テストからも参照する */
export const REQUIRED_CONSTRAINTS = [
  "変更は必ずプルリクエスト（PR）として作成してください。mainブランチへ直接pushしてはいけません。",
  "このサイトはビルド工程のない静的サイト（HTML/CSS/JS）です。この構成を維持し、新しい依存パッケージやビルドツールを導入しないでください。",
  "PRの説明文の冒頭に、変更内容の要約を平易な日本語で書いてください。",
] as const;

/** よくある依頼のテンプレート（F-04-4）。UIの選択肢としても使う */
export const REQUEST_TEMPLATES: Record<
  string,
  { key: string; label: string; body: string }
> = {
  "text-edit": {
    key: "text-edit",
    label: "文言の修正",
    body: "サイト内の次の文言を修正してください。\n【今の文言】\n【新しい文言】",
  },
  "image-replace": {
    key: "image-replace",
    label: "画像の差し替え",
    body: "次の画像を差し替えてください。\n【どこの画像か】\n【新しい画像の内容（または画像ファイル）】",
  },
  "color-change": {
    key: "color-change",
    label: "色の変更",
    body: "サイトの配色を変更してください。\n【変えたい場所】\n【希望の色・雰囲気】",
  },
  "add-page": {
    key: "add-page",
    label: "ページの追加",
    body: "新しいページを追加してください。\n【ページの内容】\n【既存ページからのリンクの張り方】",
  },
};

export interface BuildPromptInput {
  /** owner/repo 形式 */
  repoFullName: string;
  /** ユーザーの日本語自由記述の依頼（F-04-1） */
  request: string;
  /** AIサービスごとのリポジトリ指定文（ai-services.ts の repoInstruction で生成）。省略時は既定文 */
  repoInstruction?: string;
  /** REQUEST_TEMPLATES のキー。指定時は依頼の前にテンプレート本文を添える */
  templateKey?: string;
}

/** 修正依頼プロンプトを組み立てる（F-04-2） */
export function buildPrompt(input: BuildPromptInput): string {
  const repoLine =
    input.repoInstruction ?? `対象リポジトリ: ${input.repoFullName}`;
  const template =
    input.templateKey && REQUEST_TEMPLATES[input.templateKey]
      ? REQUEST_TEMPLATES[input.templateKey]
      : null;

  const requestBlock = [
    template ? `依頼の種類: ${template.label}` : null,
    input.request.trim(),
  ]
    .filter(Boolean)
    .join("\n");

  return [
    "あなたはWebサイトの修正を担当するAIコーディングアシスタントです。",
    "",
    repoLine,
    "",
    "## 依頼内容",
    requestBlock,
    "",
    "## 必ず守ること",
    ...REQUIRED_CONSTRAINTS.map((c, i) => `${i + 1}. ${c}`),
  ].join("\n");
}

export interface BuildRecoveryPromptInput {
  repoFullName: string;
  /** 失敗の状況（デプロイ失敗のメッセージ等）。技術ログはそのまま貼ってよい */
  context: string;
  repoInstruction?: string;
}

/** F-06-4: デプロイ失敗時にAIへ貼って相談するための復旧プロンプト */
export function buildRecoveryPrompt(input: BuildRecoveryPromptInput): string {
  const repoLine =
    input.repoInstruction ?? `対象リポジトリ: ${input.repoFullName}`;
  return [
    "私のWebサイトの公開（デプロイ）が失敗しました。原因を調べて修正してください。",
    "",
    repoLine,
    "",
    "## 状況",
    input.context.trim(),
    "",
    "## 必ず守ること",
    ...REQUIRED_CONSTRAINTS.map((c, i) => `${i + 1}. ${c}`),
    `${REQUIRED_CONSTRAINTS.length + 1}. 修正はこのデプロイ失敗の解消に必要な最小限にとどめてください。`,
  ].join("\n");
}
