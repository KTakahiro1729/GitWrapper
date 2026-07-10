"use client";

// F-07 / NFR-7: 画面表示中のみのポーリング用フック。
// setInterval ではなく「実行完了→次を setTimeout」の逐次方式で重複実行を防ぐ。
// document.hidden 中は停止し、visibilitychange / focus で即時実行して再開する。

import { useCallback, useEffect, useRef, useState } from "react";

export interface UsePollingOptions {
  /** 通常のポーリング間隔（ms） */
  intervalMs: number;
  /** fast モード時の間隔（ms）。F-07-2: AIへの依頼直後の待ち受けに使う */
  fastIntervalMs?: number;
  /** 非表示中は停止する（既定 true。NFR-7） */
  visibleOnly?: boolean;
  /** false でポーリング全体を停止（既定 true） */
  enabled?: boolean;
}

export interface UsePollingControls {
  /** fast モード中か */
  isFast: boolean;
  /** fast モードの切替（F-07-2）。切替時は新しい間隔で予約し直す */
  setFast: (fast: boolean) => void;
  /** 今すぐ1回実行する（次回はそこから間隔を数え直す） */
  refreshNow: () => void;
}

export function usePolling(
  fn: () => void | Promise<void>,
  options: UsePollingOptions
): UsePollingControls {
  const { intervalMs, fastIntervalMs, visibleOnly = true, enabled = true } = options;

  // fn は毎レンダー変わり得るため ref 経由で最新を呼ぶ（ループは再起動しない）
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const fastRef = useRef(false);
  const [isFast, setIsFastState] = useState(false);

  // effect 内のループ操作を外（setFast/refreshNow）から呼ぶための橋渡し
  const controlsRef = useRef<{ runNow: () => void; reschedule: () => void } | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let disposed = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const currentInterval = () =>
      fastRef.current && fastIntervalMs != null ? fastIntervalMs : intervalMs;

    const clear = () => {
      if (timer != null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const schedule = () => {
      clear();
      if (disposed) return;
      // 非表示中は予約しない（visibilitychange 復帰時に即時実行して再開）
      if (visibleOnly && document.hidden) return;
      timer = setTimeout(run, currentInterval());
    };

    const run = async () => {
      clear();
      if (disposed || running) return;
      if (visibleOnly && document.hidden) return;
      running = true;
      try {
        await fnRef.current();
      } catch {
        // エラー処理は呼び出し側の責務。ポーリング自体は継続する
      }
      running = false;
      if (!disposed) schedule();
    };

    const onWake = () => {
      if (disposed) return;
      if (visibleOnly && document.hidden) {
        clear();
        return;
      }
      // 復帰・フォーカス時は即時実行（F-07-1 の取りこぼし防止）
      void run();
    };

    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    controlsRef.current = { runNow: () => void run(), reschedule: schedule };

    void run(); // マウント直後に1回実行

    return () => {
      disposed = true;
      clear();
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      controlsRef.current = null;
    };
  }, [enabled, intervalMs, fastIntervalMs, visibleOnly]);

  const setFast = useCallback((fast: boolean) => {
    fastRef.current = fast;
    setIsFastState(fast);
    controlsRef.current?.reschedule();
  }, []);

  const refreshNow = useCallback(() => {
    controlsRef.current?.runNow();
  }, []);

  return { isFast, setFast, refreshNow };
}
