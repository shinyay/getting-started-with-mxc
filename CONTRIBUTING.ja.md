# コントリビューションガイド

[English](CONTRIBUTING.md) | 日本語

このガイドの改善にご協力いただき、ありがとうございます。このページでは、英語版と日本語版の両方を正確に保つためのルールと、pull request を作る前に実行するチェックを説明します。

## このガイドの対象

- MXC **v1.3.0**。MXC とは何か、環境の準備、入門からエキスパートまでのハンズオンラボ、内部の仕組みを扱います。
- ハンズオンラボの対象は Windows と Linux です。macOS（Seatbelt）は解説だけで、ハンズオンラボはありません。実験的なバックエンドはアーキテクチャの文書で解説し、一部は Windows で実験的な機能として試せるラボを用意しています。
- コミュニティによるガイドです。Microsoft や GitHub の公式な文書ではありません。

## 2 つの言語、1 つの構成

すべての文書に、構成が同じ英語版と日本語版があります。

| 英語版 | 日本語版 |
|---|---|
| `docs/en/<path>.md` | `docs/ja/<path>.md` |
| `README.md` | `README.ja.md` |
| `<name>.en.md` | `<name>.ja.md` |
| `.github/skills/<name>/SKILL.md` | `.github/skills/<name>/SKILL.ja.md` |

- 各文書の先頭に、言語を切り替えるリンクを置きます。
- 両方の版を、同じ pull request で更新します。
- 本文、見出し、表の文言、リンクの文字列は翻訳します。コード、コマンド、出力、JSON、リンク先は、両方の版で同じにします。
- 日本語のサンプル文を含むなどの理由で、コードブロックの内容が版によって違う場合は、その直前の行に `<!-- localized -->` と書きます。
- 外部のページには、両方の版から同じページへリンクします。Microsoft Learn と GitHub Docs は、内容を確認した英語版のページにリンクしています。

CI は各ペアについて、見出しのレベルの並び、コードブロックの数と言語と内容（Mermaid の図と、`<!-- localized -->` を付けたブロックの内容は除く）、表の数と各表の行数、リンク先を比べます。

## 出典と正確さ

- 事実を書くときは、必ず出典を示します。主な出典は [docs/ja/reference/sources.md](docs/ja/reference/sources.md) にまとめています。
- microsoft/mxc へのリンクは、タグ `v1.3.0` に固定します。必要に応じて行のアンカーも付けます（例：`https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L53-L55`）。`main` などのブランチへのリンクや、`v1.3.0` に存在しないファイルや行へのリンクは、CI でエラーになります。経緯を説明するときは古いリリースのタグにもリンクできますが、CI はそのファイルを確認しません。
- Markdown ファイルの行にリンクするときは、上の例のように行のアンカーの前に `?plain=1` を付けます。付けないと GitHub は描画したページを表示し、そこには行番号がないため、アンカーが効きません（[GitHub Docs](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-a-permanent-link-to-a-code-snippet#linking-to-markdown)）。microsoft/mxc へのリンクでも、このリポジトリのファイルへのリンクでも、`?plain=1` のない Markdown の行のアンカーは CI でエラーになります。`.rs` や `.json` などのほかのファイルには、`?plain=1` は要りません。
- 文書の記述と実際の動作が違う場合は、両方を書き、それぞれの出どころと、動作を確認した日付を示します。
- 計画や今後の作業は、ある日付の時点での記述です。日付を示し、約束されたものとして書かないでください。
- 確かめられなかったことは、未検証と明記します。
- 用語は[用語の対応表](docs/ja/reference/terminology.md)に合わせます。

## ラボ

各ラボは `workshops/<ID>-<slug>/` に置き、次のものを含めます。

- `README.md` と `README.ja.md`：手順
- `configs/`：MXC のリクエストファイル
- `node/`、`dotnet/`、`rust/`：SDK を使うラボで、同じ手順を TypeScript、C#、Rust で実装したもの
- 検証スクリプト

README には、目的、対象者と観点、前提条件、手順、期待する出力、チェックポイント（許可されることと拒否されること）、片付け、学んだこと、次のラボ、検証の記録の各節を設けます。

- 検証スクリプトでは、両方の側を確かめます。許可される操作は成功し、拒否される操作は想定どおりの理由で失敗することです。たとえば読み取りが失敗するのは、ファイルがないからではなく、アクセスが拒否されたからでなければなりません。
- 検証の記録には、日付、OS とそのビルド、WSL のバージョン、MXC と SDK のバージョン、検証の方法（手元のマシンか CI か）を書きます。検証できなかったことも書きます。
- ラボを GitHub の Ubuntu のランナーで実行するには、[`l200-01-filesystem-policy.yml`](.github/workflows/l200-01-filesystem-policy.yml) のように、[`lab-linux.yml`](.github/workflows/lab-linux.yml) を呼び出すワークフローを追加します。`expected-skips` には、検証スクリプトが Linux で表示する `SKIP` の行を、表示されるとおりに書きます。ジョブは、チェックが失敗したときと、`SKIP` の行が違うときに失敗します。そのため、ツールのない言語がスキップされて成功することはありません。ワークフローには、ほかのワークフローと重ならない時刻の、毎週の `schedule` を付けます。ラボとそのランナーの一覧は [CI](workshops/README.ja.md#ci) にあります。

## 理解度チェック

理解度チェックは `workshops/quizzes/en/` と `workshops/quizzes/ja/` にあります。セットごとに 1 つのファイルで、ファイル名は両方の言語で同じです。セットの一覧は `README.md` にあります。各セットは、次の形で書きます。

- 問題は、`## Q1. …は何をしますか` のようなレベル 2 の見出しで始め、1 から順に番号を付けます。日本語の問題の見出しは「。」で終えません。markdownlint が、句点で終わる見出しをエラーにするためです。
- 見出しの後に、4 つの選択肢を `- **A.** …` から `- **D.** …` までの箇条書きで、この順に書きます。
- 答えは、選択肢の後の `<details>` ブロックに書きます。答えは `**B.**` のような太字の記号で始め、続けて理由と、説明している手順、ラボ、ページへのリンクを書きます。

`npm run check:docs` は、すべてのセットでこの形を確かめ、各問題の答えが英語と日本語で同じであることも確かめます。答えは、読み手が確かめられるように、このガイドの記述か、ラボの検証の記録をもとに書きます。

## MXC のリクエストファイル

`npm run check:configs` は、[`schemas/mxc/`](schemas/mxc/README.md) にコピーした v1.3.0 のスキーマで、MXC のリクエスト JSON を検証します。スキーマは、MXC v1.3.0 が受け付ける 3 つの契約、`0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` のものです。対象は次のとおりです。

- `configs/` ディレクトリにあるすべての `.json` ファイルと、`<name>.invalid.json` という名前のすべてのファイル
- それ以外の `.json` ファイルで、`version` と、`containment`、`process`、`phase` のいずれかを含むもの
- Markdown の `json` コードブロックで、`version` と、`containment`、`process`、`phase` のいずれかを含むもの、および検証を指示するマーカーを付けたもの

次のルールに従ってください。

- 実行ツールでライフサイクルの操作を行うとき（`wxc-exec <file> --operation <phase> --container-id <id>`）は、ファイルに `phase` と ID を書きません。実行ツールがこれらを挿入し（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L53-L55)）、すでに含むリクエストは `malformed_request` で拒否するためです（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)）。このようなファイルは `<name>.<phase>.json`（例：`session.exec.json`）と名付けます。検証ツールは、このファイルの最上位に `phase`、`sandboxId`、`sessionId` があればエラーにし、フェーズと仮の ID を補ってから残りを検証します。
- このようなファイルの内容をコードブロックで示すときは、直前の行に `<!-- mxc-config: phase=<phase> -->`（例：`<!-- mxc-config: phase=provision -->`）と書きます。そのブロックは、`<name>.<phase>.json` のファイルと同じように検証されます。
- 検証で失敗するはずのファイルは `<name>.invalid.json` と名付けるか、コードブロックの直前の行に `<!-- mxc-config: invalid -->` と書きます。JSON の形式が正しくない、`version` が未知である、スキーマに合わないなど、どの理由で失敗しても検証は通ります。マーカーは `<!-- mxc-config: invalid phase=exec -->` のように組み合わせられます。
- リクエストの一部だけを示すコードブロックには、直前の行に `<!-- mxc-config: skip -->` と書きます。

## 書き方

### 英語

- 現在形の短く直接的な文で書き、読み手を "you" と呼びます。
- 見出しは sentence case にします。

### 日本語

- 本文は「です・ます」で書きます。見出し、表のセル、箇条書きは名詞句でもかまいません。
- 日本語と英数字の間には半角スペースを入れます（例：`MXC の SDK`）。
- コンテナー、サーバー、ユーザー、フォルダーは長音記号を付けて書き、ディレクトリ、メモリ、リポジトリは付けずに書きます。
- サンドボックス、ポリシー、ボトルネックのように日本語として定着した外来語はカタカナのまま、API や PR のようにアルファベットで書くのが一般的な語はそのまま書きます。和語に言い換えることはしません。
- 単語を置き換えるのではなく、意味が伝わるように訳します。

## 図

文書と講師用ガイドの図は [assets/figures/source](assets/figures/source/README.ja.md) から作ります。図の変え方は、そこで説明しています。図を置くには、`<!-- figure:F01 -->` のようなマーカーを、両方の言語で 1 行に置き、`node scripts/publish-figures.mjs` を実行します。マーカーを置けるのは、`docs/en/` と `docs/ja/` の文書と、`workshops/<名前>.en.md` と `workshops/<名前>.ja.md` という名前のガイドです。スクリプトが、図のマニフェストから画像と詳しい説明を書き込みます。書き込まれた部分は手で編集しないでください。マニフェストと違うと、`npm run check:figures` が失敗します。

## Agent Skills

[`.github/skills`](.github/skills/README.ja.md) の各スキルには、エージェントが読む `SKILL.md`、その日本語訳の `SKILL.ja.md`、`scripts/` のスクリプトと、`scripts/test/` のテストがあります。

- [Agent Skills の仕様](https://agentskills.io/specification)に従います。フロントマターの各フィールドは 1 行に書き、値は `MIT` のような単語か、内側に二重引用符もバックスラッシュも含まない 1 つの二重引用符の文字列にします。YAML でも JSON でも同じように読めるようにするためです。`description` には、英語に加えて日本語の頼み方も書きます。
- `SKILL.ja.md` にはフロントマターを付けません。スキルになるのは `SKILL.md` だけです。CI は、ほかの文書と同じように 2 つを比べます。
- `allowed-tools` でツールを事前に承認しません。Copilot がスクリプトを実行する前に確認を求めるようにするためです。
- スクリプトは読み取るだけです。ファイルとホストを読んでレポートを表示します。ワークロードは起動せず、管理者権限を使わず、一時フォルダーの外には何も書かず、ユーザー名、コンピューター名、プロファイルのパスを表示しません。
- スクリプトがこのガイドのページと同じことを述べるときは、そのページと照らし合わせてテストします。ページが変わったときに、スキルが合わなくなった箇所がわかるようにするためです。

`npm test` は、フロントマター、`SKILL.md` が実行するスクリプトが存在すること、`SKILL.md` とスクリプトの `--help` に同じオプションがあることを確かめます。

## 公開前の確認

このリポジトリは公開されています。次のものはコミットしないでください。

- `C:\Users\<name>` や `/home/<name>` のような個人のパス。代わりに `%USERPROFILE%` や `C:\mxc-lab` のようなプレースホルダーを使います。
- 社内のパッケージフィード、社内の URL、社内の情報
- トークン、キー、その他の資格情報
- ローカルのメモや実験に使う `.scratch/` ディレクトリ

`npm run check:docs` は、これらを検出します。また、`package-lock.json` のすべてのパッケージが registry.npmjs.org から取得され、sha512 の整合性ハッシュを持つことも確かめます。

## チェックの実行

```bash
npm ci
npm test
npm run check
```

- `npm test` は、チェック用スクリプトと [Agent Skills](.github/skills/README.ja.md) のテストを実行します。
- `npm run check` は、markdownlint、文書のチェック、リクエストの検証、図のチェックを実行します。
- `npm run typecheck:labs` は、ラボの TypeScript のプログラムを型チェックします。Node.js は、型をチェックせずにこれらを実行するためです。チェックには各ラボのパッケージが必要です。`npm run typecheck:labs -- --install` は、パッケージのないラボで先に `npm ci --ignore-scripts` を実行します。`-- --lab L100-03,L200-01` を付けると、そのラボだけをチェックします。
- `node scripts/release-watch.mjs` は、本ガイドが使うバージョンを最新のバージョンと比べます（[13 リリースと移行](docs/ja/13-releases-and-migration.md#本ガイドが新しいバージョンに気付くしくみ)）。
- 文書のチェックは、初回に microsoft/mxc の `v1.3.0` を `.cache/` に浅くクローンし、リンクを確かめます。手元にある `v1.3.0` のクローンを使う場合は、`MXC_SRC_DIR` にそのパスを設定します。オフラインのときは、`node scripts/check-docs.mjs --skip-upstream` で microsoft/mxc へのリンクの確認を省けます。

チェックには Node.js 24 以降が必要です。

## Pull request

- 1 つの pull request では 1 つの話題だけを扱い、両方の言語を更新します。
- 作成する前に、チェックを実行します。
- 説明には、確かめたことと、確かめられなかったことを書きます。

## ライセンス

コントリビューションは [MIT License](LICENSE) のもとで提供されるものとします。
