# MXC のための Agent Skills

[English](README.md) | 日本語

GitHub Copilot などの AI エージェントが MXC v1.3.0 とこのガイドのラボを扱うときに使う、3 つの Agent Skills です。スキルは、`SKILL.md` に書いた指示と、その指示が使うスクリプトをまとめたフォルダーです。Copilot は作業に必要なときにスキルを読み込み、リポジトリのスキルを `.github/skills` から見つけます（[GitHub Docs](https://docs.github.com/en/copilot/concepts/customizations/agent-skills#finding-and-storing-skills)）。形式は [Agent Skills の仕様](https://agentskills.io/specification)に従っています。

| スキル | すること | 頼み方の例 |
|---|---|---|
| [mxc-lab-readiness](mxc-lab-readiness/SKILL.ja.md) | この PC でどのラボを実行できるか、ほかのラボにはまだ何が必要かを伝える | 「この PC で実行できる MXC のラボはどれ？」 |
| [mxc-error-triage](mxc-error-triage/SKILL.ja.md) | 失敗した実行の出力を読んで、どの部分が失敗したかを伝え、その原因を説明している [10 トラブルシューティング](../../docs/ja/10-troubleshooting.md)の行を探す | 「wxc-exec がこのエラーを出した。原因は？」 |
| [mxc-policy-check](mxc-policy-check/SKILL.ja.md) | リクエストのファイルを実行する前に確かめ、Learning Mode が提案したポリシーを見直す | 「MXC はこのリクエストを受け付ける？最小権限になっている？」 |

## 使い方

- **Copilot で使う**：このリポジトリのクローンを、GitHub Copilot CLI、GitHub Copilot app、またはエディターのエージェントモードで開いて頼みます。どのスキルをいつ使うかは、Copilot がプロンプトとスキルの説明から決めます。名前を指定して使わせるには、`/mxc-lab-readiness` のように、スキルの名前の前にスラッシュを付けます。Copilot CLI では、見つかったスキルの一覧を `/skills list` で表示できます（[GitHub Docs](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills#using-agent-skills)）。
- **エージェントを使わない**：スクリプトを自分で実行します。コマンドとオプションは各スキルの `SKILL.md`（日本語訳は `SKILL.ja.md`）にあり、各スクリプトは `--help` でオプションを表示します。

スクリプトに必要なのは Node.js 22 以降だけで、パッケージは要りません。例外は `mxc-policy-check` のスキーマの確認で、クローンで `npm ci` を実行しておく必要があります。スクリプトはファイルとホストを読み、レポートを表示します。MXC のワークロードは実行しません。管理者権限は不要で、何も変更しません。どのスキルも `allowed-tools` でツールを事前に承認していないため、Copilot はスクリプトを実行する前に確認を求めます。ただし、権限の設定や以前の承認ですでに許可されているときは、確認を求めません（[GitHub Docs](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills#enabling-a-skill-to-run-a-script)）。

## 正確さを保つしくみ

- 各スクリプトは、実行時にこのガイドを読むか、このガイドと照らし合わせてテストしています。対象は、トラブルシューティングのページ、ラボの README、記録したドライランです。ガイドが変わると、スキルがガイドと合わなくなった箇所をテストが示します。
- 各 `SKILL.md` の最後に、確かめた内容を日付と版とともに書いています。
- `npm test` は、リポジトリのチェックのテストと一緒に、スキルのテストも実行します。

`SKILL.md` は英語で書いています。エージェントが読むのはこのファイルだからです。`SKILL.ja.md` は、人が読むための日本語訳です。
