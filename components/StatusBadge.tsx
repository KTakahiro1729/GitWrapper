// デプロイ状態バッジ（F-06-1）。表記は TERMS.deployStatus を使う。

import { TERMS } from "@/lib/terms";
import type { DeployStatus } from "@/lib/types";

export default function StatusBadge({ status }: { status: DeployStatus }) {
  return (
    <span className={`badge badge-${status}`}>
      {TERMS.deployStatus[status]}
    </span>
  );
}
