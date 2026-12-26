# 図のソース

[English](README.md) | 日本語

このガイドの文書と講師用ガイドにある図は、このフォルダーから作ります。図は英語と日本語の両方があり、文書で使う SVG ファイルと、ほかの用途に使う 2 倍の大きさの PNG ファイルがあります。

## 図

| ID | 名前 | 使っている文書 |
|---|---|---|
| F00 | learning-paths | [00 学習パス](../../../docs/ja/00-learning-paths.md) |
| F01 | what-mxc-changes | [01 MXC とは](../../../docs/ja/01-what-is-mxc.md) |
| F02 | four-layers | [02 基本概念](../../../docs/ja/02-core-concepts.md) |
| F03 | backend-controls | [03 封じ込め方式の選び方](../../../docs/ja/03-choosing-containment.md) |
| F04 | isolation-comparison | [04 比較](../../../docs/ja/04-comparison.md) |
| F05 | setup-steps | [05 環境の準備](../../../docs/ja/05-setup.md) |
| F06 | copilot-and-mxc | [06 GitHub Copilot と MXC](../../../docs/ja/06-github-copilot-and-mxc.md) |
| F07 | staged-rollout | [07 企業での管理](../../../docs/ja/07-enterprise-governance.md) |
| F08 | defense-in-depth | [08 セキュリティモデル](../../../docs/ja/08-security-model.md) |
| F09 | denials-per-os | [09 ポリシーのレシピ集](../../../docs/ja/09-policy-cookbook.md) |
| F10 | who-failed | [10 トラブルシューティング](../../../docs/ja/10-troubleshooting.md) |
| F13 | release-timeline | [13 リリースと移行](../../../docs/ja/13-releases-and-migration.md) |
| F14 | roadmap-status | [14 ロードマップと今後](../../../docs/ja/14-roadmap-and-future.md) |
| A01 | clients-and-engine | [アーキテクチャ 01 全体像とレイヤー](../../../docs/ja/architecture/01-overview-and-layers.md) |
| A02 | request-checks | [アーキテクチャ 02 契約とスキーマ](../../../docs/ja/architecture/02-contracts-and-schemas.md) |
| A03 | policy-rules | [アーキテクチャ 03 ポリシーモデル](../../../docs/ja/architecture/03-policy-model.md) |
| A04 | processcontainer-launch | [アーキテクチャ 04 ProcessContainer](../../../docs/ja/architecture/04-processcontainer.md) |
| A05 | isolationsession-lifecycle | [アーキテクチャ 05 IsolationSession](../../../docs/ja/architecture/05-isolationsession.md) |
| A06 | wslc-proxy | [アーキテクチャ 06 WSLc](../../../docs/ja/architecture/06-wslc.md) |
| A07 | bubblewrap-network-modes | [アーキテクチャ 07 Linux のバックエンド](../../../docs/ja/architecture/07-linux-backends.md) |
| A08 | seatbelt-profile-order | [アーキテクチャ 08 macOS のバックエンド](../../../docs/ja/architecture/08-macos-backend.md) |
| A09 | experimental-opt-in | [アーキテクチャ 09 実験的なバックエンド](../../../docs/ja/architecture/09-experimental-backends.md) |
| A10 | lifecycle-phases | [アーキテクチャ 10 ライフサイクルと入出力](../../../docs/ja/architecture/10-lifecycle-and-io.md) |
| A11 | capture-pipeline | [アーキテクチャ 11 Learning Mode の内部](../../../docs/ja/architecture/11-learning-mode-internals.md) |
| A12 | output-channels | [アーキテクチャ 12 診断とテレメトリ](../../../docs/ja/architecture/12-diagnostics-and-telemetry.md) |
| A13 | first-walk | [アーキテクチャ 13 ソースコードの歩き方](../../../docs/ja/architecture/13-walking-through-the-source.md) |
| R01 | backend-contracts | [バックエンドの対応表](../../../docs/ja/reference/backend-matrix.md) |
| R02 | pre-run-checks | [チートシート](../../../docs/ja/reference/cheat-sheet.md) |
| W01 | lab-loop | [講師用ガイド](../../../workshops/facilitator-guide.ja.md) |

## ファイル

| パス | 内容 |
|---|---|
| `figures.config.json` | 言語、document のプロファイル、色のカテゴリ（Windows と Linux）、禁止語、フォントの埋め込み |
| `storyboard.json` | 図ごとのメッセージ、型、錨（目を引く要素）、予定した密度 |
| `registry.json` | 状況のバッジを付ける機能の一覧。これらの図はバッジを使わないので空 |
| `src/*.mjs` | 図ごとのファイル。両方の言語の文言と、脚注の出典を書く。ガイドの図は `<NN>-<名前>.mjs`、アーキテクチャの文書の図は `a<NN>-<名前>.mjs`、リファレンスの図は `r<NN>-<名前>.mjs`、講師用ガイドの図は `w<NN>-<名前>.mjs`。`_shared.mjs` には、共通の部品と、事実を確かめた日付（ガイドの 00〜05 は `checked`、ガイドの 06〜10 とリファレンスは `checkedGuides06`、ガイドの 13 と 14 は `checkedGuides13`、アーキテクチャの文書は `checkedArchitecture`、講師用ガイドは `checkedWorkshops`）がある |
| `out/` | 生成物。git では無視する |
| `../en/`、`../ja/` | 公開する図。SVG と PNG のファイル、各図の題と詳しい説明を持つ `manifest.json`、`licenses/` |

## 図を変える

図は、`github-brand-svg-figures` という Agent Skill で作っています。この Skill は文字を配置し、文字がはみ出すとビルドを止め、SVG にフォントを埋め込み、PNG を描きます。下のコマンドの `<SKILL>` は、その Skill のフォルダーです。

1. `src/` にある図のファイルを、両方の言語で編集します。事実は、図を使っている文書と食い違わないようにし、脚注の出典と状況の日付を残します。事実を確かめ直したら、`src/_shared.mjs` の該当する日付も更新します。
2. 図をビルドして描き、`out/en/` と `out/ja/` の PNG ファイルをすべて見ます。

   ```text
   node <SKILL>/scripts/figures.mjs build --dir assets/figures/source
   node <SKILL>/scripts/figures.mjs render --dir assets/figures/source
   node <SKILL>/scripts/figures.mjs sheet --dir assets/figures/source
   node <SKILL>/scripts/figures.mjs export-text --dir assets/figures/source
   ```

   `sheet` は、図ごとに測った密度を `storyboard.json` で予定した密度と比べ、並び方も確かめます（たとえば、密度の高い図を 3 枚続けない）。予定の密度は日本語の図に合わせています。英語の文字は、日本語より大きな尺度で数えるため、英語の図の一部は予定より 1〜2 段低く測られ、`sheet` が `RHYTHM_PLAN` を報告します。これは想定どおりです。このために `rhythmNote` を書かないでください。`rhythmNote` は `RHYTHM_PLAN` を止めず、その図を含む並びについて、並び方の検査（R1〜R5）を止めてしまいます。

3. 図を公開します。

   ```text
   node scripts/publish-figures.mjs
   ```

   スクリプトは、図を `assets/figures/en/` と `assets/figures/ja/` にコピーし、図を使っている文書の `<!-- figure:F01 -->` から `<!-- /figure:F01 -->` までにある、画像と詳しい説明を更新します。

文書に図を置くには、`<!-- figure:F01 -->` のようなマーカーを、両方の言語で 1 行に置いてから、手順 3 を実行します。スクリプトがマーカーを探すのは、`docs/en/` と `docs/ja/` の文書と、講師用ガイドのように `workshops/<名前>.en.md` と `workshops/<名前>.ja.md` という名前のガイドです。README のファイルは対象外です。書き込まれた部分は手で編集しないでください。マニフェストと違うと、`npm run check:figures` が失敗します。

Skill がなくても、文書を変えてチェックを実行することはできますが、図は作り直せません。pull request で、どの図をなぜ変える必要があるかを書いてください。

## ライセンス

SVG ファイルには、Mona Sans のフォントのサブセットと、日本語の図では Noto Sans JP のサブセット（どちらも SIL Open Font License 1.1）、Octicons のアイコン（MIT License）が埋め込まれています。ライセンスの全文は、`assets/figures/en/licenses/` と `assets/figures/ja/licenses/` にあります。
