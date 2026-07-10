// F-07: メール通知。SMTP未設定時は console.log にフォールバックする。
// TODO: nodemailer 等を依存に追加したら SMTP 送信を実装する（フェーズ1はフォールバックで可）。

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

/** メールを送る。宛先不明・SMTP未設定でも例外は投げない（通知はベストエフォート） */
export async function sendMail(mail: Mail): Promise<void> {
  if (!mail.to) {
    console.log(`[mailer] 宛先メール未登録のためスキップ: ${mail.subject}`);
    return;
  }
  if (!smtpConfigured()) {
    // フォールバック: ログ出力のみ
    console.log(
      [
        "[mailer] SMTP未設定のため console 出力にフォールバック",
        `From: ${process.env.MAIL_FROM ?? "notify@example.com"}`,
        `To: ${mail.to}`,
        `Subject: ${mail.subject}`,
        "",
        mail.text,
      ].join("\n")
    );
    return;
  }
  // TODO: SMTP送信の実装（nodemailer導入後）。現状は設定済みでもログ出力に留める。
  console.log(`[mailer] (SMTP送信は未実装) To: ${mail.to} Subject: ${mail.subject}`);
}

// --- 通知テンプレート（F-07-1） ---

export function mailNewProposal(input: { siteName: string; summary: string; appUrl: string }) {
  return {
    subject: `【じぶんサイト】「${input.siteName}」に新しい変更が届きました`,
    text: [
      `サイト「${input.siteName}」に新しい変更の提案が届きました。`,
      "",
      `内容: ${input.summary}`,
      "",
      "次のページからお試しページを確認して、反映するか取り下げるかを選んでください。",
      input.appUrl,
    ].join("\n"),
  };
}

export function mailPublishSuccess(input: { siteName: string; publishedUrl: string | null }) {
  return {
    subject: `【じぶんサイト】「${input.siteName}」の公開が完了しました`,
    text: [
      `サイト「${input.siteName}」の更新が公開されました。`,
      "",
      input.publishedUrl ? `公開URL: ${input.publishedUrl}` : "",
      "実際のページを開いて、表示を確認してみてください。",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function mailPublishFailure(input: { siteName: string; appUrl: string }) {
  return {
    subject: `【じぶんサイト】「${input.siteName}」の更新に失敗しました`,
    text: [
      `サイト「${input.siteName}」の更新に失敗しました。公開中のサイトは以前の状態のまま表示されています。`,
      "",
      "もう一度お試しいただくか、次のページに表示される相談用メッセージをAIに貼り付けて相談してください。",
      input.appUrl,
    ].join("\n"),
  };
}
