# フェーズ0 技術検証計画（要件§11）

目安1週間。以下3項目を検証し、結果を本ドキュメントに追記して「未決事項5（ウィザード最終フロー）」を確定する。

| # | 項目 | 優先度 |
|---|---|---|
| 1 | Cloudflare Git接続プロジェクトのAPI自動作成可否 | 最重要（要件§9.2） |
| 2 | AIコーディングサービスへのプロンプト経由PR作成の再現性 | 高 |
| 3 | GitHub App の権限設計の確定（**user-to-server トークン**での成立確認） | 高 |

> v0.2 での変更: 本サービスはステートレス構成（サーバーDBなし・Webhookなし・installation token 不使用）になった。
> 検証3は「installation token で何ができるか」ではなく「**user-to-server トークン**で全操作が成立するか」の確認に変更。
> 検証1のプレビューURL・デプロイ状態の確認も、Webhook受信ではなく**クライアントからの GitHub API ポーリング**を前提とする。

---

## 検証1: Cloudflare Git接続プロジェクトのAPI自動作成可否

### 目的

ウィザードStep3（Cloudflare連携）から手動ダッシュボード操作をどこまで排除できるかを確定する。全自動化できれば [cloudflare-setup.md](cloudflare-setup.md) のパート3以降が不要になり、セットアップ30分以内（§2）の達成が大きく近づく。

### 事前調査で判明していること（2026-07 時点）

- Pages プロジェクト作成 API `POST /accounts/{account_id}/pages/projects` には `source` フィールドがあり、GitHub リポジトリを指定した作成リクエスト自体は可能とされる:

  ```json
  {
    "name": "my-site",
    "production_branch": "main",
    "source": {
      "type": "github",
      "config": { "owner": "<github-user>", "repo_name": "<repo>" }
    },
    "build_config": { "build_command": "", "destination_dir": "/" }
  }
  ```

- ただし **前提として対象GitHubアカウントに公式 Cloudflare GitHub App がインストール済みで、Cloudflareアカウントと紐付いている必要がある**とみられる（この紐付け自体をAPIで行う手段は確認できていない → **要検証**）
- `source` での作成が公式ドキュメントでどこまで保証されているか、`config` に指定できる項目（`pr_comments_enabled`, `deployments_enabled`, `preview_deployment_setting`, `production_branch` 等）の正確な仕様は **要検証**
- コミュニティフォーラムでは `source` 指定作成のエラー報告もあり、安定性は **要検証**
- 最大の障壁: この方式でも **ユーザーのCloudflare APIトークンを預かる必要がある**。これは NFR-1／§4.5「Cloudflareの認証情報は預からない」と衝突するため、仮に技術的に可能でも採用しない判断がありうる（その場合は「手順の簡略化・検証の自動化」に検証の目的を切り替える）。なお v0.2 はサーバーDBを持たないため、仮に採用する場合もトークンの保存先はクライアント（localStorage）のみとなる

### 確認すべきドキュメント/エンドポイント

- API リファレンス: https://developers.cloudflare.com/api/resources/pages/methods/create/ （`source` のスキーマ）
- Git連携ガイド: https://developers.cloudflare.com/pages/get-started/git-integration/ および https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/
- GitHub App インストール状態の取得手段の有無（Cloudflare API 側にリスト系エンドポイントがあるか）

### 検証手順

1. 検証用 Cloudflare アカウント＋GitHub アカウントを用意し、静的サイトの検証リポジトリを作成
2. **ケースA（App未インストール）**: Cloudflare GitHub App をインストールしないまま、APIトークン（Pages:Edit 権限）で上記 `source` 付き作成を実行 → エラー内容を記録
3. **ケースB（Appインストール済み）**: ダッシュボードで一度だけ GitHub App をインストール（プロジェクトは作らない）後、同じAPIを実行
4. ケースBが成功した場合、以下を確認:
   - main への push で自動デプロイされるか
   - PR 作成でプレビューデプロイ（`*.pages.dev` のプレビューURL）が生成されるか
   - GitHub 側に deployment / deployment status（または PR コメント）が記録され、**GitHub API のポーリング（Webhookなし）** でプレビューURL・デプロイ状態を取得できるか（本サービスの F-05-2 / F-06-1 に必要。[architecture.md](architecture.md) §5）
   - `build_config`（ビルドコマンドなし・出力 `/`）が意図通り反映されるか
5. 検証コードの概略（Node.js）:

   ```ts
   // scripts/verify-cf-pages.ts（フェーズ0限りの使い捨て）
   const res = await fetch(
     `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/pages/projects`,
     {
       method: "POST",
       headers: {
         Authorization: `Bearer ${CF_API_TOKEN}`,
         "Content-Type": "application/json",
       },
       body: JSON.stringify({
         name: "phase0-verify",
         production_branch: "main",
         source: {
           type: "github",
           config: { owner: GITHUB_OWNER, repo_name: "phase0-verify" },
         },
         build_config: { build_command: "", destination_dir: "/" },
       }),
     }
   );
   console.log(res.status, JSON.stringify(await res.json(), null, 2));
   // 続き: GitHub API で PR を作成し、プレビューURLが
   // deployment_status / commit status に載るかを octokit で確認する
   ```

### 判断基準

- **全自動採用**: ケースBが安定成功し、かつプレビューURL取得まで成立し、かつCloudflare APIトークンの取り扱い方針（スコープ最小・保存方法）がNFR-1と両立できる場合のみ
- **手動維持（既定）**: 上記のいずれかが満たせない場合。ウィザードは現行の手順書方式（[cloudflare-setup.md](cloudflare-setup.md)）を確定とする

### フォールバック

手動維持の場合の投資先（要件§12「ガイドUXに投資」）:

- 手順書のスクリーンショット化・チェックリスト化
- 連携完了の自動検知: リポジトリへの deployment / deployment status の出現を**クライアントからの GitHub API ポーリング**で検知し、「完了した」自己申告（F-02-2）を補助・検証する（Webhookは使わない）
- 公開URL（`*.pages.dev`）の自動取得も同じポーリング（最新 production deployment の `environment_url`）から行う

---

## 検証2: プロンプト経由でのPR作成の再現性（Claude Code Web / Codex）

### 目的

F-04 のプロンプト（PR必須・main直push禁止・静的サイト維持・PR説明文に日本語要約）を、両AIサービスがどの程度守るかを確認し、プロンプト文面と防御策（ブランチ保護）の要否・強度を確定する。

### 検証手順

1. テンプレートリポジトリ相当の静的サイトリポジトリを用意し、mainにブランチ保護を設定
2. `lib/prompt.ts` 相当のドラフトプロンプトで、代表的な依頼4種（文言修正・画像差し替え・色変更・ページ追加。F-04-4のテンプレートに対応）を各サービスで **各5回以上** 実行
3. 各実行で記録する項目:
   - PRとして作成されたか（main直pushを試みなかったか）
   - PR説明文に日本語要約が書かれたか（F-08-2 のAPI節約が効くか）
   - ビルド不要構成が維持されたか（package.json追加・フレームワーク導入等をしなかったか)
   - 依頼内容が1PRに収まったか（コンフリクト回避方針 §9.3 との整合）

### 判断基準

- PR作成率・制約遵守率 90%以上（ブランチ保護があるため main 直push の「試行」は失敗に倒せるが、ユーザーがエラーで混乱しない頻度であること）
- 日本語要約の記載率 80%以上（下回る場合は F-08 のAPI呼び出し頻度＝コスト前提を見直す）

### フォールバック

- 遵守率が低い場合: プロンプト文面の強化（制約を箇条書き・冒頭配置・repoInstruction の明確化）を反復。`lib/ai-services.ts` の文面はサービス別に分岐可能
- それでも不安定な場合: ブランチ保護（作成時自動設定）を必須の安全網とし、直push失敗時の復旧プロンプト（F-06-4方式）をエラーメッセージに組み込む
- 特定サービスのみ不安定な場合: ウィザードのAIサービス選択（F-02-4）で推奨表示を付ける

---

## 検証3: GitHub App の権限設計の確定（user-to-server トークン前提・v0.2で変更）

### 目的

F-01-3（最小権限）を満たしつつ、v0.2 の認証方式である **GitHub App の user-to-server トークン**（installation token ではない。要件§9.1）で、F-03（テンプレートからのリポジトリ作成＋topic付与＋ブランチ保護）と F-05/F-06（PR操作・revert・デプロイ状態参照）が全部成立する権限セットを実機で確定する。

### 検証手順

1. 検証用 GitHub App を [github-app-setup.md](github-app-setup.md) のドラフト設定（Contents / Pull requests / Administration いずれも Read & Write、Webhookなし、Expire user authorization tokens 有効）で作成
2. OAuth フロー（認可コード → Worker `/oauth/token` 相当の交換）で **user-to-server トークン**を取得し、以下を順に実行して権限不足エラーの有無を記録:
   - **テンプレートリポジトリからの新規リポジトリ作成**（`POST /repos/{template_owner}/{template_repo}/generate`）— **最重要の要検証ポイント（v0.1 から変更）**: ユーザー個人アカウント配下への「まだ存在しないリポジトリ」の作成が user-to-server トークンで可能か。user-to-server トークンの操作範囲は原則「インストール時に選択済みのリポジトリ」に限られるため、新規作成の成立条件（インストールの repository_selection、テンプレート側の可視性・インストール状態等）を特定する
   - **topic `jibun-site` の付与/削除**（`PUT /repos/{owner}/{repo}/topics`）と description の設定 — サイト発見方式（DBの代替。[architecture.md](architecture.md) §4）の成立に必須
   - **ブランチ保護の設定**（Administration: Write が必要）
   - PR list / squash merge / close、revert 用ブランチ・PR作成（Contents + Pull requests）
   - **デプロイ状態・プレビューURLの読み取り**（deployments / deployment statuses / PRコメントのポーリング。追加で Deployments: Read 権限が要るかを確認）
   - **トークンリフレッシュ**（`refresh_token` grant での更新が期待どおり動くか。期限切れ時のエラー形も記録）
3. 新規作成したリポジトリが App のインストール対象に自動で入り、**ユーザーの再操作なしに**同じトークンで PR 操作・topic 操作ができるかを確認

### 判断基準

- 上記すべてが「Contents / Pull requests / Administration（＋必要なら Deployments: Read）」の範囲で、user-to-server トークンのみで成立すること（Webhook・installation token・App秘密鍵を使わない）
- Administration が広すぎると判断される場合（ブランチ保護と topic のために必要）、外した場合の影響（保護なし運用＋検証2の遵守率で許容できるか、topic の代替手段）を評価する

### フォールバック

- **リポジトリ新規作成が user-to-server トークンで不可の場合**: 「GitHub上でテンプレートから作成」への誘導リンク（`https://github.com/new?template_owner=...&template_name=...`）＋作成完了のポーリング検知、という半手動フローに切り替える（ウィザードの手順が1つ増える）。作成後に App のインストール対象へ追加してもらう導線もあわせて設計する
- topic 操作が不可の場合: サイト発見の目印をリポジトリ命名規則（プレフィックス）や特定ファイルの存在に切り替える
- ブランチ保護が設定不可の場合: 保護なし運用とし、検証2のプロンプト遵守率と F-06-4 の復旧導線で補う

---

## 検証結果の反映先

- 検証1 → [cloudflare-setup.md](cloudflare-setup.md)（手順の確定/削除）、ウィザードStep3実装、未決事項5
- 検証2 → `lib/prompt.ts` の文面、`lib/ai-services.ts`、F-08 コスト見積り（未決事項4）
- 検証3 → [github-app-setup.md](github-app-setup.md)（権限の確定）、`lib/github-client.ts`・`lib/auth.ts` 実装方針、[client-contract.md](client-contract.md) の `createSite` 仕様
