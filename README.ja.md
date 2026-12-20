# sdd-orc

[English](README.md)

sdd-orc は Cursor・Codex・Claude Code から [仕様駆動開発（SDD）](https://github.com/paterapatera/sdd-orc) を進めるためのエージェント用スキルと、共通の検査スクリプトをリポジトリに入れるパッケージです。チャットで `/sdd-init` や `/sdd-req` などのスキルを呼び出すと、エージェントが Markdown を書き、検査は各スキルがスクリプト経由で実行します。パッケージ名は `@paterapatera/sdd-orc` 1.4.0 です。Node.js 18 以降が必要です。

issue の登録、プルリクエストの作成、`Closes #1` の記述は別のトラッカー連携スキルの範囲です。このパッケージはトラッカーと通信しません。

## 日常で触るフォルダ

ドキュメントのルートは既定で `docs` です（`npx @paterapatera/sdd-orc init --docs-dir <path>` で変更できます）。

| パス | 意味 |
|---|---|
| `docs/knowledge/` | マージ後も残る仕様・決定記録（ADR）・steering |
| `docs/knowledge/lessons/` | 過去に起きた問題と再発防止の方針（削除せず、状態はここで管理） |
| `docs/issues/<name>/` | ブランチ `<name>` で作業中の変更用ファイル。close 後に削除 |

```text
docs/
  knowledge/          ← 恒久の specs、decision/、steering/、lessons/
  issues/<name>/      ← 変更概要、要件、任意の設計、検証、feedback（ブランチ上のみ）
```

スキル本文は英語です。Git のブランチ名は issue フォルダ名と同じにしてください（例: ブランチもフォルダも `invoice-fix`、または `PROJ-12-invoice-fix` のようにトラッカーキーを付ける）。

## インストール

```sh
npx @paterapatera/sdd-orc init
```

**インストール後:** まず **エージェントチャット**で `/sdd-steering` を実行します。`docs/knowledge/steering/` の steering ドキュメントを作成します（`init` コマンドでは作りません）。すでにアプリのコードがあるリポジトリでは、コードを読んで steering を合わせます。新規プロジェクトでは初期の steering を作成します。そのあと、変更ごとにベースブランチで `/sdd-init` から始めます。

| オプション | 既定値 |
|---|---|
| `--docs-dir` | `docs` |
| `--lang` | `en` |
| `--base-branch` | `main` |
| `--runtime` | `node` |
| `--skills-dir` | `.agents`（エージェントごとに繰り返す） |

例は次のとおりです。

```sh
npx @paterapatera/sdd-orc init --lang ja --runtime bun --skills-dir .agents --skills-dir .claude
```

`sdd.config.json` を書き、各 `<skills-dir>/skills/` に同じスキルをコピーし、検査スクリプトは最初の skills ディレクトリだけに置きます（例: `.agents/skills/sdd-scripts/sdd.mjs`）。CI でネットワークなしに `check` できるよう、`<skills-dir>` をコミットしてください。

`npx @paterapatera/sdd-orc init` は `docs/knowledge/` の骨組みだけを作ります。`steering/` は作りません（上の **インストール後** を参照）。docs 配下に、このレイアウト外の Markdown があるとコマンドは止まるので、別の `--docs-dir` を指定してください。インストール後に設定を変える場合は `--force` が必要です。

## 更新

```sh
npx @paterapatera/sdd-orc update
npx @paterapatera/sdd-orc migrate
```

`update` はスキルとスクリプトだけを更新し、`knowledge/` は触りません。本ガイドでは **delta**（デルタ）とは、`docs/issues/<name>/` 配下の issue 用ファイルにある **ADDED**・**MODIFIED**・**REMOVED** 節のことです（例: `requirements.md` 内）。**1.2.0 へ上げるとき:** 進行中 issue の delta で **ADDED** / **MODIFIED** の各 `REQ-*` に `- Process:` 行を足してから `check` を通してください。`migrate` は将来のフォーマット変更用で、現在のフォーマット版 1 では変換はありません。

## スクリプトと status

`check` や `stamp`、`apply`、`renumber`、`index`、`status`、`next`、`fp`、`sync-base` などは、通常の作業では各スキルが自動で実行します。人が手で叩く必要はありません。

今のフェーズと、次に使うスキルを確認したいときだけ、次を実行します。

```sh
node .agents/skills/sdd-scripts/sdd.mjs status
```

次に実行する検査コマンドを1行で見るときは `next` を使います（`status` と同じ `--issue` / ブランチ / `--base` の扱いです）。

```sh
node .agents/skills/sdd-scripts/sdd.mjs next
```

特定の issue や、開いている issue すべてを見る場合は `--issue <name>` や `--all` を付けます。設定上のベース以外のブランチにいるときは `--base <ref>` でその ref をベースとして扱えます（`check` のブランチからの issue 自動判定にも同じ）。`sync-base`・`fp`・`renumber` はもともと `--base` で `sdd.config.json` の `baseBranch` をその実行だけ上書きできます。

実装の段階でテストを自動実行したい場合だけ、`sdd.config.json` の任意項目 `testCommand` にコマンドを書きます。

`sdd.config.json` の主な項目:

| キー | 既定値 | 用途 |
|---|---|---|
| `docsDir` | `docs` | 仕様・issue・ナレッジのルート |
| `skillsDir` | `[".agents"]` | スキル配置先（先頭に検査スクリプト） |
| `baseBranch` | `main` | diff・`fp`・`sync-base`・lock 検査の既定ベース |
| `testCommand` | （未設定） | `check --stage impl` がロック検証の後に実行するコマンド |
| `requireVerification` | `true` | `false` のとき実装段階で検証ロック要件を省略 |
| `commandTimeoutMs` | `300000` | `testCommand` とロック検証コマンドのタイムアウト（ミリ秒） |
| `traceabilityPattern` | 組み込み | トレーサビリティ用のテスト定義行パターン（正規表現の配列） |
| `traceabilityAssertionPattern` | 組み込み | 空テスト検出でアサーションとみなす部分文字列 |
| `staticRules` | （未設定） | `check --stage impl` でベース以降の**追加行**を禁止パターン検査（`STATIC_FORBIDDEN`）。ルールごとの任意 `hint` を診断に付けられる。無効な正規表現や `reason` のない `allow` は `STATIC_CONFIG`。設定ファイル自身はスキャンしない |
| `traceabilityStrictErrors` | `false` | `true` でコメントのみの要件参照と空テストをエラー化 |

`staticRules.allow` は `{ "pattern": "...", "file": "optional/path", "reason": "why exempt" }` の形で、理由付きの除外を指定します（`reason` 必須）。

ADR や教訓ページでは任意で `- Enforced-by: <パスまたはコマンド>` を書けます。`check --scope knowledge` がパス（リポジトリ相対・存在必須）とコマンド（`package.json` があるとき `npm run <script>` と `bun run <script>` は `scripts` に実在必須。`npm test` は `test` スクリプト扱い）を検証し、欠けると `KNOWLEDGE_ENFORCED` を出します。

### 機械的検証のロック

実装の前にテストやコマンドを**固定**し、実装エージェントが検証を弱めて通すのを防げます。

1. **`/sdd-verify`** が `docs/issues/<name>/verification.md` を書きます（`# Mechanical verification`、`## Commands`、`## Locked files`、任意で `## Manual verification`）。ロックするパスは**その時点で存在**している必要があります（通常は**失敗する**受け入れテストや回帰テスト）。
2. `check --stage verify` で `verification-lock.json`（内容のハッシュ）を生成します。任意で `check --stage verify --record-red` で非ゼロ終了の証拠を `redEvidence` に残せます。
3. **`/sdd-impl`** では `verification.md`、`verification-lock.json`、ロックしたファイルは**読み取り専用**です。`check --stage impl` はロックしたファイルを再ハッシュし、ロックしたコマンドと `testCommand`（設定されていれば。`verification.md` と同じコマンドは二重実行しません）を実行し、ロックした自動テスト上で要件 ID が**テスト定義行**（`it(`、`test(`、`def test_` など）に現れることを確認します（`design.md` があるときはトレーサビリティ表から、ないときは `requirements.md` の新規要件から）。任意のシナリオ ID（例: `REQ-INV-1#S1`）がテストで欠けていれば note を出します。`--base <ref>` 指定時は、`verification-lock.json` を同一ブランチで複数回コミットした場合や、ロック後にロック対象パスが変わった場合に `VERIF_LOCK_REWRITTEN`（note）を報告します。手動検証の未チェック項目もここで報告します。

要件と検証を**1コミット**にまとめても構いません。実装開始前に必ず `check --stage verify` を通してください。

**CI の注意:** `check --stage impl` は `verification.md` と `testCommand` のシェルコマンドを実行します。`verification-lock.json` は同じ PR に含まれるため、信頼できない fork の PR や、fork のコードを秘密情報つきで動かす `pull_request_target` ワークフローでは `--stage impl` を走らせないでください。

`verification.md` がない issue ではロックの検査はスキップされます。`/sdd-quick` で回帰テストを足すときも、同じファイルで使えます。

**マージや rebase のあと:** `main` を取り込むと、ロックしたファイルの内容だけが変わることがあります（コンフリクト解消を含む）。そのままでは `check --stage impl` が改ざんとして止まります。実装エージェントではなく**人**が、理由を書いて `check --stage relock --issue <name> --reason "<理由>"` を実行してください。`verification.md` とロックパスを確認し、`verification-lock.json` のハッシュを更新し、理由を `relocks` 履歴に追記します。もともと `relocks` のない古いロックファイルもそのまま読めます。

## ベースブランチの同期（`sync-base`）

close は設定したベースブランチ（既定 `main`）をマージし、`renumber`・`apply`・`fp` はそのブランチの**ローカル ref** を読みます。他の人が PR をマージしても、fetch するまでは `origin/main` だけが進み、ローカル `main` が古いと renumber で id が衝突したり、マージで取りこぼしたり、`git show main:…` の FP 参照がずれることがあります。

**`/sdd-close`** は最初に `sync-base` を実行します。処理の流れは次のとおりです。

1. ベースブランチの upstream からリモート名を決め、なければ `origin`、リモートが 1 つだけならその名前を使います。**リモートが 0 件**のときだけ 1 行メモを出して成功終了します。upstream がなくリモートが複数あるときは一覧を出して非ゼロで止まります。
2. `git fetch <remote> +refs/heads/<baseBranch>:refs/remotes/<remote>/<baseBranch>` を実行します。
3. `git fetch . refs/remotes/<remote>/<baseBranch>:refs/heads/<baseBranch>` でローカル `<baseBranch>` を作成または fast-forward します（ベースブランチには checkout しません。**現在の**ブランチと作業ツリーはそのままです）。`<baseBranch>` がこのリポジトリまたは別 worktree で checkout されていると git が拒否し、`sync-base` も止まります（機能ブランチ側で実行するか、ベースを checkout している worktree で `git pull --ff-only` してください）。
4. fetch に失敗したとき、またはローカルベースにリモートにないコミットがあるとき（先行・分岐）は非ゼロで止まります。ローカルコミットを reset することはありません。

```sh
node .agents/skills/sdd-scripts/sdd.mjs sync-base
node .agents/skills/sdd-scripts/sdd.mjs sync-base --base main
```

```mermaid
flowchart LR
  close["/sdd-close"] --> sync["sync-base"]
  sync --> merge["ベースをマージ"]
  merge --> apply["apply / renumber / fp"]
```

## 機能ポイント（`fp`）

チェッカーは、issue ごとに**カスタム機能ポイント（FP）**を機械的に数えます。同じ delta なら常に同じ結果になり、後から工数と比べる材料にできます。**sdd-orc は時間を計測しません**（時間の取り方は開発手法側の判断です）。

機能ブランチ上（ブランチ名 = issue フォルダ名）で実行するか、`--issue` で名前を指定します。

```sh
node .agents/skills/sdd-scripts/sdd.mjs fp
node .agents/skills/sdd-scripts/sdd.mjs fp --issue invoice-fix --format json
```

| 対象 | ポイント |
|---|---|
| `data.md` の `DATA-*`（社内データ・低複雑度） | 各 7 |
| `Direction: Consumed` の `IF-*`（外部参照・低） | 各 5 |
| `Direction: Provided` の `IF-*` | 各 4 |
| 要素プロセス（issue delta の `REQ-*` に付ける `Process:`） | 同名プロセスごとに **EI** 4、**EO** 5、**EQ** 4（**IFPUG/NESMA 認定ではないカスタム指標**） |
| `Process: none` の REQ | 0（件数は出力に表示） |
| `NFR-*`、steering、ADR、構造だけの delta | 0 |

issue delta の **ADDED / MODIFIED** の各 `REQ-*` には `- Process: <名前> (EI|EO|EQ)` または `- Process: none` が必要です（`check` が検査します）。型の選び方は次のとおりです。**EI** は保存データや振る舞いを変える入力、**EO** は計算や派生データを含む出力、**EQ** は単純な参照や表示です（`/sdd-req` と同じ考え方です）。複数の REQ が同じ名前を共有できます。**`fp` はそのプロセスを 1 回だけ数えます。** 例: 3 つの REQ がすべて `- Process: Confirm order (EQ)` なら **EQ 1 件 = 4 FP** であり、12 FP にはなりません。

issue の delta（`requirements.md` と、あれば `design.md` / `research.md` をマージ）の **ADDED / MODIFIED / REMOVED** から数えます。`/steering/` 配下は除外します。REQ **id** は capability ファイルごとに 1 回まで（**REMOVED > MODIFIED > ADDED**）。**プロセス**は `Process:` 名（前後空白は trim、連続空白は 1 つに）と型でグループ化します。**プロセスの bucket**（EI/EO/EQ 表の ADDED/MODIFIED/REMOVED）：グループ内の REQ がすべて **REMOVED** なら **REMOVED**；それ以外で **その処理のグループ内**に **MODIFIED** または **REMOVED** の REQ が 1 件でもあれば **MODIFIED**；さらに **ベースブランチ**の spec に同名プロセスがあれば **MODIFIED**（`git show` のみ。作業ツリーは見ません）；それ以外は **ADDED**。**MODIFIED** / **REMOVED** も **ADDED** と同じ満点の EI/EO/EQ 重みです。**quick issue** は対象外です。結果は **stdout のみ**です。**REMOVED** の `REQ-*` で delta に `Process` がないときは **ベースブランチ**の `spec.md` から読み、見つからなければ **不明プロセス（0 FP）** 行に載せます（REMOVED `IF-*` と同様の参照順）。**REMOVED** の `IF-*` で `Direction` がないときはベースブランチの `interfaces.md` を読みます。**MODIFIED** の `IF-*` は delta に `Direction` が必要で、なければ **IF unset**（0 FP）です。

**既知の限界（REMOVED `IF-*` とプロセス参照）:** 参照に失敗したときは **`IF unset (0 FP)`** や **不明プロセス（0 FP）** の行で示します（黙って 0 にはしません）。(1) **ローカルベースが古い・ない** — **`/sdd-pr`** と **`/sdd-close`** は **`sync-base`** を先に実行し、`fp` が最新のローカル `main`（または `baseBranch`）を読んでから数えます。**手で `fp` だけ**実行し、ローカルにベースブランチがない clone（例: `git clone -b <機能ブランチ>`）では、REMOVED IF が 0 FP のままだったり、`Process:` のない REMOVED REQ が **不明プロセス（0 FP）** 行に載ったりすることがあります。レポートに名前が必要なら REMOVED ブロックに `- Process:` を書いてください。ローカルにベースブランチがないとき、この issue で **ADDED** の REQ だけのプロセスは表では **MODIFIED** ではなく **ADDED** と表示されます。FP 合計は変わりません。(2) **同じブランチで前の issue が追加した IF を、後の issue が削除** — apply 後はベースブランチにその IF がないため 0 FP です。(3) **モノレポのサブディレクトリ** — git パスはリポジトリルート基準です（`renumber` と同じ）。apply 後に REMOVED IF が 0 になることがあります。(4) **apply の前** — 作業ツリーの knowledge を先に読むため、未コミットの編集で FP が変わることがあります（その状態では check が通らないため、PR 用の FP は通常安定します）。

**`--base <ref>`** で手動実行時にベース ref を指定できます。**`/sdd-pr`** は **`sync-base`** のあと `fp --format json` を実行し、表示する PR 本文の **機能ポイント**節に使います（合計、**DATA** / **EI** / **EO** / **EQ** / **IF** の FP と ADDED/MODIFIED/REMOVED、REQ 件数とプロセス件数、必要なら **Process: none**・**不明プロセス**・**IF unset**・**NFR** の 0 FP 行。quick issue は「数えない」1 行のみ）。レビュー中に **`/sdd-fix`** したりベースをマージしたら、**`/sdd-pr`** をやり直し、PR 本文の **機能ポイント**節を更新してください。**`/sdd-close`** はベースをマージしたあと `fp --format json` を実行し、**`/sdd-pr`** の表示と違うときに PR 本文へ貼る **機能ポイント**節を出します。

## 同梱スキル

`/sdd-init`、`/sdd-proto`、`/sdd-req`、`/sdd-design`、`/sdd-verify`、`/sdd-impl`、`/sdd-fix`、`/sdd-pr`、`/sdd-close`、`/sdd-lessons`、`/sdd-quick`、`/sdd-reverse`、`/sdd-steering` です。

## どの流れを選ぶか

`/sdd-init` で変更の概要を書くと、内容から流れを決め、次に使うスキル（例: `/sdd-quick` や `/sdd-req`）を案内します。ブランチを切り、そのスキルから進めます。

```mermaid
flowchart TD
  init["/sdd-init"] --> branch["git checkout -b name"]
  branch --> route{変更の種類}
  route -->|仕様や steering を変えない小さな修正| quickPath["/sdd-quick → /sdd-pr → レビュー → /sdd-close"]
  route -->|今ある動きを文書にするだけ| revPath["/sdd-reverse → /sdd-pr → レビュー → /sdd-close"]
  route -->|機能追加や仕様変更| fullPath["/sdd-req … /sdd-pr → レビュー → /sdd-close"]
  quickPath --> noteQuick["proposal と実装だけ。要件・設計のドキュメントは書かない"]
  revPath --> noteRev["コードに合わせて要件を追加"]
```

### 通常の機能追加

新しい振る舞いや仕様の変更です。init が `/sdd-req` を案内したあとの流れ（顧客が UX を試す必要があるときは任意で `/sdd-proto` を先に）は次のとおりです。

```mermaid
flowchart LR
  Pt["/sdd-proto"] -. 任意 .-> R["/sdd-req"]
  R --> V["/sdd-verify"]
  R -. 任意 .-> D["/sdd-design"]
  D --> V
  V --> I["/sdd-impl"]
  I --> F{内容のずれ}
  F -->|ある| X["/sdd-fix"]
  X --> I
  F -->|ない| P["/sdd-pr"]
  P --> Rv{レビュー OK?}
  Rv -->|修正| X
  Rv -->|OK| C["/sdd-close"]
```

通常の流れは **req → verify → impl** です。**`/sdd-init`** が `proposal.md` に `- Customer prototype: needed` または `skip` を書き、`/sdd-proto` か `/sdd-req` を案内します。`needed` のときは本番アプリ上に **`PROTO-TEMP`** 付きで UI を育てる（偽データ・モック・シナリオ／エラー切替バー）か、任意で `docs/issues/<name>/proto/` に捨て試作を置き、同じ issue に `questions.md` と `intent.md` を置きます。`check` は verify まで `PROTO-TEMP` を許容し、**`/sdd-impl`** ではアプリコードに残存ゼロが必須です（`PROTO_TEMP_REMAINING`）。バグ・リファクタ・明確な仕様は `skip`。DB スキーマ、認証・認可、外部連携、横断的なアーキテクチャなど、戻しにくい変更では verify の前に **`/sdd-design`** を挟んでください。`status` と `next` は顧客 `intent.md` が承認されるまで `/sdd-proto` を案内します。

手順。**エージェントチャット**と書いてある操作はチャット、それ以外はターミナルです。

1. **エージェントチャット:** ベースブランチで `/sdd-init`（変更の概要を作成。ブランチはまだ作らない）。
2. **ターミナル:** `git checkout -b <name>`（init が決めた issue フォルダ名と同じ）。
3. **エージェントチャット:** init が案内したときは任意で `/sdd-proto` のあと `/sdd-req` → `/sdd-verify` → `/sdd-impl`（必要なら verify の前に `/sdd-design`）。各スキルの指示どおりコミットする。ずれたら `/sdd-fix` してから続ける。
4. **エージェントチャット:** `/sdd-pr` で `sync-base` のあと PR 用のタイトルと本文（機能ポイント含む）を表示する。**人が** PR を開きレビューする。指摘は issue フォルダが残っているうちに `/sdd-fix` で直す。レビュー中に **`/sdd-fix`** したりベースをマージしたら、**`/sdd-pr`** をやり直し、PR 本文の **機能ポイント**節を更新する。
5. **エージェントチャット:** 承認後 `/sdd-close` で `sync-base`、ベースのマージ、恒久ドキュメント更新、**`/sdd-pr` と違うときに PR 本文へ貼るための現在の機能ポイント**節の表示、issue フォルダ削除、コミット。**ターミナル:** close コミットを**同じ** PR に push し、人がマージする。close 後の再レビューは不要です — close は delta を恒久ドキュメントに載せ、id を振り直し、issue フォルダを消すだけで、CI の `check` が結果を見ます。**close のあと**の変更は新しい issue です。

PR **マージ後**、不要になった作業ブランチは削除して構いません。ベースブランチに checkout し、ローカルで `git branch -d <name>`、リモートに残っていれば `git push <remote> --delete <name>` です。

レビュー中や close 中にベースを feature にマージしてコンフリクトを直すと、ロック済みテストが変わることがあります。実装エージェントが `verification-lock.json` を勝手に更新してはいけません。人が `check --stage relock --issue <name> --reason "<理由>"` を実行してロックをコミットします（`/sdd-pr`・`/sdd-impl` スキル参照）。

### 小さな変更（quick）

仕様・steering・決定記録を変えずに済む小さな修正です。上と同じ 1・2 のあと、**エージェントチャット**で `/sdd-quick`（proposal と実装だけ）→ `/sdd-pr` → レビュー → `/sdd-close`。仕様や steering の更新が必要ならそこで止まります。

### 既存の振る舞いの記録（reverse）

**コードにはすでに動きがあるのに、仕様に書かれていない**ときに使います。典型例は既存アプリに SDD を入れた直後（コードから仕様を埋める）、または残したい動きが文書化されていないと気づいたときです。一度に全部を書く必要はありません。重要な機能や、これから手を入れる機能から始めてください。

**`/sdd-steering` との違い:** steering は**プロジェクト全体**の前提（目的、技術、構成など）をまとめます。インストール後に一度行う。reverse は**一つの機能**について、すでにあるコードの動きを `specs/` の要件として残す。機能ごとに `/sdd-init` から繰り返す。

最初から `/sdd-reverse` だけを呼ばないでください。**ベースブランチ**で **エージェントチャット**に、次のような文をそのまま送れます。

```text
/sdd-init 請求書の締め処理の今の動きを仕様に記録したい。コードは変えない。
```

要点は **すでにある動きを文書に残す**ことで、新機能の追加やバグ修正ではないと伝えることです。init が最大 3 問聞く場合も、同じ目的で答えてください。

init が終わると変更の概要を書き、**コードを変えない文書化**として分類し、次のスキルは **`/sdd-reverse`** と案内します。そのあと **ターミナル** `git checkout -b <name>`、**エージェントチャット** `/sdd-reverse` → `/sdd-pr` → レビュー → `/sdd-close`。設計や検証のドキュメントは省略されることが多く、close でも検査は走ります。

## GitHub の issue と連携して使う場合

GitHub Issues で進捗を管理するときの例です（issue や PR の作成はこのパッケージの範囲外。別のトラッカー連携スキルか手作業）。

1. **エージェントチャット:** ベースブランチで、予定している変更の数だけ `/sdd-init` を実行する。
2. 各変更を GitHub issue として登録する（トラッカースキルまたは手動）。
3. フォルダ名・ブランチ名の先頭に issue 番号やキーを付ける（例: `42-invoice-fix`）。
4. **ターミナル:** ベースブランチへ変更概要をコミットする。
5. **ターミナル:** issue ごとに `git checkout -b <name>`。**エージェントチャット:** `/sdd-pr` まで実行し PR を開く、レビュー後に `/sdd-close`。PR を開くときは `Closes #42` などで issue と結び付ける（手動またはトラッカースキル）。

## 教訓（lessons）・close・見直し

作業中、スキルがブランチ上の `docs/issues/<name>/feedback.md` に短いメモを追記することがあります（日常の仕様作業で人が編集するものではありません）。追記したらブランチにコミットしておき、close の前にメモが消えないようにします。**`/sdd-close`** では、エージェントがそのメモを読み、`docs/knowledge/lessons/` に**記録**します。新規は状態 **`candidate`** です。**Occurrence log** は問題が実際に起きた日付の行です（issue 名は書きません）。**Review closes** は、方針が守られて新しい発生記録がなかった close の日付です。**Last reviewed** は、その教訓についてリードが最後に **`/sdd-lessons`** で判断した日です（それまでは空です）。issue フォルダを消す前に、「この教訓を記録してよいか」といった**短い確認**だけをします。`- Lessons:` 行は検査用に残します。close では steering を直さず、教訓の状態も採用判断もしません。**`/sdd-init` の文も出しません**。

**リード**が定期的に **`/sdd-lessons`** を実行します（例: **`/sdd-lessons 今月の教訓を見直したい`**）。判断の結果は次のとおりです。**採用** → 状態 **`trial`**、**却下** → **`rejected`**、**有効** → 方針が効いた（`effective`）、**効かなかった** → 方針が効かなかった（`ineffective`）、**保留** → 状態は変えず **Last reviewed** だけ更新します。各教訓の **Target** は方針をどこに載せるかを表します。

| Target | 意味 |
| --- | --- |
| `steering` | `knowledge/steering/` に書く（エージェントが読む）。 |
| `config-or-code` | リポジトリの設定やアプリコードで守る。 |
| `sdd-orc-skill` | sdd-orc のスキルや検査スクリプトを変える。 |
| `team-process` | steering・設定・コード・sdd-orc の外にある**チームの運用ルール**（例: 要件に載せる前に仕様の決定をバックログに残す）。採用時は **`/sdd-init` ではなく**、チームで合意するための短いルール案を表示する。 |

**Target** を決めるときや採用で確認するときは、機械的に守れるルールは **`steering`** の文より **`config-or-code`**（テスト・リンター・型・スクリプト・CI）を優先し、設定やコードで表現しづらい指針だけ **`steering`** にします。

採用時、steering や config は **`/sdd-init ...`** で新 issue に繋ぎます。sdd-orc-skill は sdd-orc 側の変更案を出します。**`/sdd-lessons`** の一覧は **A〜D のどれか一つ**にだけ載せます（日付や件数の細かい条件はスキル本文にあります）。**A** — まだ判断していない。**B** — 保留や却下のあとに再発した。**C** — 試行中で、有効と判断できる。**D** — 試行中または有効のあとに再発した。close では steering を直しません。教訓は削除しません。要件や実装のスキルが読むのは **steering だけ**で、教訓ページは読みません。通常の `check` で教訓ページが変わったとき、索引だけ自動で直ることがあり、そのとき短いメモが出ます。

**re-close** は、通常の close 済みで issue フォルダがなく、ベースブランチを再度マージしたあと、**`/sdd-close`** を re-close モードで実行するときです（feedback の取り込みはありません）。そのマージで同じ教訓ページが競合したら、状態は rejected → ineffective → effective → trial → candidate の順で厳しい方を残し、rejected または ineffective が勝った場合はその Reason を残します。

```mermaid
flowchart LR
  issue["issues/ の feedback"] --> close["/sdd-close で記録"]
  close --> lessons["knowledge/lessons/"]
  lessons --> review["/sdd-lessons リードが見直し"]
  review --> follow["表示されるフォローアップ"]
  follow --> newIssue["新 issue またはチーム合意"]
```

## 人が決めるところ

| スキル | 作業内容 |
|---|---|
| `/sdd-init` | 目的・変更内容・対象外について最大 3 問 |
| `/sdd-proto` | 5 観点の顧客向け質問。本番アプリ上の **`PROTO-TEMP`** 試作（または任意の `proto/`）。`intent.md`。Status が approved なら `/sdd-req` へ |
| `/sdd-req`、`/sdd-design`、`/sdd-reverse`、`/sdd-fix` | 1 ラウンド最大 5 問。選択肢は `[1]`〜`[5]` のスコア付きで、**5 が最もよい**推奨です（安全さ、適合、工数の順で評価します） |
| `/sdd-steering` の Resync | `steering/` がすでにあるとき、**`/sdd-steering`** を再実行し、ドキュメントとコードの差分を 1 件ずつ承認・却下・保留します |
| `/sdd-impl` | `verification.md` の `## Manual verification` 項目を実施（自動ではチェックしない） |
| `/sdd-pr` | PR 用タイトルと本文のコピー（実装後・close 前） |
| `/sdd-close` | マージ競合の解消。**renumber** がベースブランチと capability **code**（要件 ID の接頭辞）の衝突で止まったときは、提案された新しい code の承認、**教訓の記録の確認**、close が出した **機能ポイント**ブロックを `/sdd-pr` と違うときに貼り替え |
| `/sdd-lessons` | **リード:** 採用・却下・保留・有効・効かなかったの判断、採用フォローアップの表示（`/sdd-init`、sdd-orc 変更、チームルール — steering は直接編集しない） |

Quick は質問しません。`/sdd-verify` も質問しません。

## プルリクエスト CI（推奨）

```yaml
name: sdd
on:
  pull_request:
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: node .agents/skills/sdd-scripts/sdd.mjs check
```

信頼できるブランチでのみ `check` を使ってください。fork の PR では構文チェック程度に留め、信頼できないコードに対して `--stage impl` は避けてください（検証コマンドをシェルで実行します）。

このチェックを必須にすることや、マージ前にベースへ追従させることはリポジトリ設定の推奨であり、このパッケージが強制するものではありません。
