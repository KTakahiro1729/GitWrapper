"use client";

// エラー表示。message はサーバーが平易な日本語で返す（次にやることを含む）。
// recoveryPrompt がある場合は「AIに貼って相談する」コピー導線を出す（F-06-4）。

import CopyButton from "./CopyButton";

interface Props {
  message: string;
  recoveryPrompt?: string;
}

export default function ErrorNotice({ message, recoveryPrompt }: Props) {
  return (
    <div className="error-box" style={{ marginTop: 16 }}>
      <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{message}</p>
      {recoveryPrompt && (
        <div style={{ marginTop: 12 }}>
          <p className="muted" style={{ marginBottom: 8 }}>
            下のボタンでメッセージをコピーして、AIに貼り付けて相談できます。
          </p>
          <CopyButton text={recoveryPrompt} label="相談用メッセージをコピーする" />
        </div>
      )}
    </div>
  );
}
