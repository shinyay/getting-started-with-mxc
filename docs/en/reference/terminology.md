# Terminology

English | [日本語](../../ja/reference/terminology.md)

This page lists the terms this guide uses in English and Japanese. The English terms follow MXC's own [consumer glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md) and [developer glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md). The Japanese terms follow the Japanese pages of Microsoft Learn where they read naturally. Where this guide chooses a different word, the notes say so.

Some words are never translated:

- Backend and product names, such as ProcessContainer, IsolationSession, WSLc, Bubblewrap, LXC, Seatbelt, MicroVM (NVX), Windows Sandbox, Hyperlight, Windows 365 for Agents, Nanvix, AppContainer and BaseContainer.
- JSON keys and values, API names, commands, options, file names and error codes, such as `containment`, `processcontainer`, `wxc-exec --probe` and `backend_unavailable`.
- Learning Mode. Microsoft Learn calls it 学習モード in Japanese. This guide keeps the English name in both languages because the settings and options that turn it on are in English.

This guide writes WSLc as Microsoft Learn does ([architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)). The MXC repository writes both WSLC and WSLc, and the JSON value is `wslc`.

## MXC and its parts

| English | Japanese | Notes |
|---|---|---|
| MXC (Microsoft eXecution Container) | MXC（Microsoft eXecution Container） | The project [README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md) spells it Microsoft eXecution Container. Microsoft Learn calls it Microsoft Execution Containers in English and Microsoft実行コンテナー in Japanese. |
| host app | ホストアプリ | The app that uses an MXC SDK, chooses the policy and starts the workload. Microsoft Learn writes ホスト アプリ in Japanese. |
| workload | ワークロード | The command or program that runs inside the container ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L11)). |
| container | コンテナー | The isolated environment in which a workload runs. Depending on the backend, it is process isolation, a Linux container, a user session or a VM ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L9)). |
| backend | バックエンド | MXC's implementation of one container technology ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L10)). The `containment` value of a request selects it. |
| containment | 封じ込め | Limiting what a workload can reach. In a request, the `containment` key names the backend, for example `"processcontainer"`. Microsoft Learn also uses コンテインメント in Japanese. |
| executor | 実行ツール | A command-line program that runs a request: `wxc-exec` on Windows ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L9)), `lxc-exec` on Linux ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/Cargo.toml#L9)) and `mxc-exec-mac` on macOS ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/Cargo.toml#L9)). `lxc-exec` runs Bubblewrap requests too ([example](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L234)). |
| SDK | SDK | .NET `Microsoft.Mxc.Sdk`, Node `@microsoft/mxc-sdk` and Rust `mxc-sdk`. |

## Requests, contracts and policy

| English | Japanese | Notes |
|---|---|---|
| MXC request JSON | MXC のリクエスト JSON | The versioned JSON that describes the containment rules and the operation ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L18)). |
| request | リクエスト | |
| contract | 契約 | The format a request follows, named by its `version` field. MXC v1.3.0 accepts exactly `0.9.0-alpha`, `1.0.0` and `1.1.0-alpha`, and rejects any other value or a missing one ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L164-L167)). |
| stable contract | 安定版の契約 | `1.0.0`. Published contracts are immutable ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L16)), and the V1 SDKs target this one ([schema-version.json](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json#L8-L10)). |
| development contract | 開発用の契約 | `1.1.0-alpha`. It includes experimental features and may change without notice ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L8-L10)). |
| policy | ポリシー | The access rules the container enforces, such as `FilesystemPolicy` ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L12)). |
| deny by default | 既定で拒否 | MXC blocks access that the policy does not grant ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)). |
| allow / deny | 許可 / 拒否 | |
| read-only, read-write and denied paths | 読み取り専用、読み書き可能、拒否するパス | `readonlyPaths`, `readwritePaths` and `deniedPaths`. |
| capability | ケーパビリティ | Windows capabilities, such as `internetClient` in `processContainer.capabilities`, and Linux capabilities. Written in katakana so that it is not confused with 機能 (feature). |

## Running workloads

| English | Japanese | Notes |
|---|---|---|
| create-and-run (transient, one-shot) | 作成して実行（一時的、ワンショット） | Setup, execution and cleanup in one call, for example Node V1 `run` or `spawn` ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L13)). |
| lifecycle | ライフサイクル | Provision, start, execute, stop and deprovision as separate operations ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L14)). |
| persistent / transient container | 永続コンテナー / 一時コンテナー | Kept between calls / cleaned up after a run. Neither is promised to survive a host reboot ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L15)). |
| provision / deprovision | プロビジョニング / プロビジョニング解除 | Allocate / release container resources ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L16)). |
| container ID | コンテナー ID | Returned by provision. Pass it on unchanged; never parse or construct it ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L17)). |
| captured output | キャプチャした出力 | The whole output, returned after the program ends, for example by Node V1 `run` ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L19)). |
| streaming output | ストリーミング出力 | Output you can read while the program runs, for example from Node V1 `spawn` ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L20)). |
| PTY (pseudoterminal) | PTY（疑似端末） | An interactive terminal with input, combined output and resizing, for example Node V1 `spawnWithPty` ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L21)). |
| combined stdout/stderr pipe | stdout と stderr の統合パイプ | One pipe that carries both streams. ProcessContainer only, for example .NET `SpawnStdio.MergedPipes` ([API reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L16)). |
| timeout | タイムアウト | `process.timeout`, in milliseconds ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json#L920-L924)). |
| probe | プローブ | `wxc-exec --probe` checks whether this Windows supports native ProcessContainer and prints JSON without starting a workload ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170)). |
| dry run | ドライラン | Checking support without launching a container ([samples](https://github.com/microsoft/mxc/blob/v1.3.0/samples/README.md?plain=1#L24)). |
| experimental | 実験的 | Backends and features that MXC marks as experimental, such as MicroVM and Hyperlight on Windows ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L55-L59)). They need an explicit opt-in when they run, for example `wxc-exec --experimental`. |
| opt in | オプトイン | |

## Networking

| English | Japanese | Notes |
|---|---|---|
| egress / ingress | 外向き / 内向き | `network.egress` and `network.ingress`. Also called アウトバウンド / インバウンド in Japanese. |
| host loopback | ホストのループバック | Loopback traffic between the container and the host, not access from other machines. Set with `network.ingress.hostLoopback` ([glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L22)). |
| proxy | プロキシ | |
| allowlist | 許可リスト | |
| port mapping | ポートマッピング | |

## Learning Mode and diagnostics

| English | Japanese | Notes |
|---|---|---|
| Learning Mode | Learning Mode | Turns access that the policy denies into records you can inspect ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L11)), which helps you build a least-privilege policy. Supported on Windows through ProcessContainer and on macOS through Seatbelt ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L18)). |
| deny and record | 拒否して記録 | Denied access stays denied and is recorded, for example with `captureDenials` in `mode: "block"` ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L97)). |
| allow and record | 許可して記録 | Access is allowed and recorded, so deny by default is not enforced during the run, for example with `wxc-exec --audit` or `captureDenials` in `mode: "allow"` ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L175)). |
| denial record | 拒否の記録 | For example, `--audit` writes `denials.json`, `denials.verbose.json`, `trace.etl` and an adjusted request, `Adjusted_*.json` ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L110-L112)). |
| least privilege | 最小権限 | Microsoft Learn writes 最小特権 in Japanese. |
| diagnostics | 診断 | |
| telemetry | テレメトリ | |

## Security

| English | Japanese | Notes |
|---|---|---|
| sandbox | サンドボックス | |
| isolation | 分離 | Microsoft Learn also uses 隔離 in Japanese, as in 隔離環境 (isolated environment). |
| threat model | 脅威モデル | |
| defense in depth | 多層防御 | |
| attack surface | 攻撃対象領域 | |
| sandbox escape | サンドボックスからの脱出 | |
| prompt injection | プロンプトインジェクション | |
| secret / credential | シークレット / 資格情報 | |

## GitHub Copilot and administration

| English | Japanese | Notes |
|---|---|---|
| local sandboxing | ローカルサンドボックス | The session stays on your machine, and Copilot runs the commands it invokes inside an operating-system sandbox ([GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing)). |
| cloud sandbox | クラウドサンドボックス | An isolated Linux environment that GitHub hosts and creates for a Copilot session. The whole session runs there instead of on your machine ([GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes)). |
| managed settings | managed settings | Copilot settings that administrators deploy, including the `sandbox` key ([GitHub Docs](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)). Kept in English. |
| agent | エージェント | |
| tool call | ツール呼び出し | |

## This guide

| English | Japanese | Notes |
|---|---|---|
| lab | ラボ | |
| workshop | ワークショップ | |
| hands-on | ハンズオン | |
| learning path | 学習パス | |
| persona | ペルソナ | |
| verify script | 検証スクリプト | The script in each lab that checks that allowed operations succeed and that denied operations fail for the expected reason. |
| checkpoint | チェックポイント | |
| facilitator | 講師 | |
| knowledge check | 理解度チェック | |
