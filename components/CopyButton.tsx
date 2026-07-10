"use client";

import { useEffect, useRef, useState } from "react";

// ワンクリックコピー（F-04-3 ほか）

interface Props {
  text: string;
  label?: string;
  primary?: boolean;
  /** コピーに成功したときに呼ぶ（F-07-2 のポーリング短縮トリガー等） */
  onCopied?: () => void;
}

export default function CopyButton({
  text,
  label = "コピーする",
  primary = false,
  onCopied,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setFailed(false);
      onCopied?.();
    } catch {
      setFailed(true);
      setCopied(false);
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, 2500);
  }

  return (
    <button
      type="button"
      className={primary ? "btn btn-primary" : "btn btn-secondary"}
      onClick={handleCopy}
    >
      {copied
        ? "コピーしました"
        : failed
          ? "コピーできませんでした。手動で選択してコピーしてください"
          : label}
    </button>
  );
}
