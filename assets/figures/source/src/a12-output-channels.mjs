import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 12: where wxc-exec's output goes. The executor is the hub; on the left is what the caller sees on its
// own streams (the error and warning envelopes, and the diagnostic prose), on the right what goes to a file, a pipe or
// ETW (local audit records and telemetry). The caution is the pair of similar names that are different things.
export default [
  {
    id: "A12", slug: "output-channels", archetype: "hub", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "エラー、監査レコード、テレメトリは別々の経路に出て、有効にする方法も違う", en: "Errors, audit records and telemetry take separate paths, each turned on differently" }),
        subtitle: t({ ja: "左は呼び出し元のストリームに出るもの、右はファイル、パイプ、ETW に出るもの", en: "Left: what reaches the caller's streams. Right: what goes to a file, a pipe or ETW" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/tools/wxc/src/main.rs、src/mxc-sdk/src/core/mxc_common の script_runner.rs、audit.rs、mxc_error.rs", en: "microsoft/mxc v1.3.0 src/tools/wxc/src/main.rs; src/mxc-sdk/src/core/mxc_common: script_runner.rs, audit.rs, mxc_error.rs" },
          { ja: "docs/telemetry.md、docs/development/guides/diagnostics.md、docs/development/architecture/telemetry.md", en: "docs/telemetry.md, docs/development/guides/diagnostics.md, docs/development/architecture/telemetry.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.hub(f, {
        hubWidth: 380,
        center: {
          icon: "terminal", title: "wxc-exec", subtitle: text("MXC の実行ツール", "The MXC executor"),
          blocks: [{ text: text("ワークロードの stdout と\nstderr は、そのまま\n呼び出し元に流れる", "The workload's own stdout and stderr flow to the caller unchanged") }],
        },
        left: [
          { icon: "code", title: text("構造化された診断", "Structured diagnostics"),
            blocks: [
              { text: text("常に有効。{\"error\":…} と {\"warning\":…} を 1 行に 1 つ、stderr に出す。\nexec を除き、状態を持つ操作のエラーは stdout", "Always on: one {\"error\":…} or {\"warning\":…} per line, on stderr; errors of state-aware operations, except exec, go to stdout") },
              { text: text("終了コードは、呼び出し側の誤りで 1、ホストと実行時の障害で -1", "Exit status: 1 for caller faults, -1 for host and runtime faults") }] },
          { icon: "comment", title: text("説明文", "Diagnostic prose"),
            blocks: [
              { text: text("--debug を付けると、ワンショットでは stdout に出る", "With --debug, a one-shot prints it on stdout") },
              { text: text("付けなければ保持し、起動前に断られたときだけ stderr に出す", "Without it, the prose is held and printed on stderr only when the request is refused before launch") }] },
        ],
        right: [
          { icon: "log", title: text("ローカルの監査レコード", "Local audit records"),
            blocks: [
              { text: text("{\"event\":\"mxc.…\"} を、--log-file のファイルと、診断コンソールのパイプ（MXC_DIAG_CONSOLE=1 と MXC_DIAG_PIPE_TOKEN）だけに書く", "{\"event\":\"mxc.…\"} lines, only in the --log-file file and the diagnostic console pipe (MXC_DIAG_CONSOLE=1 and MXC_DIAG_PIPE_TOKEN)") },
              { text: text("stdout には出ず、ホストの外にも出ない", "Never on stdout; nothing leaves the host") }] },
          { icon: "pulse", title: text("テレメトリ", "Telemetry"),
            blocks: [
              { text: text("Microsoft.MXC の ETW イベント。必須イベントに同意は要らない", "ETW events of Microsoft.MXC; Required events need no consent") },
              { text: text("対象のビルドでだけ Microsoft に送られる。リクエストでは変えられない", "Routed to Microsoft only on eligible builds; no request setting changes it") }] },
        ],
        caution: {
          tone: "neutral",
          title: text("似た名前でも、別のもの", "Similar names, different things"),
          text: text("mxc.ProcessExited はローカルの監査レコード、MXC.ProcessExited はテレメトリのイベント。ローカルの出力先をつないでも、ETW は有効にならない", "mxc.ProcessExited is a local audit record, MXC.ProcessExited a telemetry event; attaching a local sink does not turn on ETW"),
        },
      });
      f.desc(t({
        ja: "wxc-exec の出力がどこに出るかを、中央の wxc-exec と左右の 4 つの枠で示した図。中央の強調した箱は MXC の実行ツール wxc-exec で、ワークロードの stdout と stderr は、そのまま呼び出し元に流れる。左は呼び出し元のストリームに出るもの。1 つ目は構造化された診断で、常に有効。{\"error\":…} と {\"warning\":…} を 1 行に 1 つ、stderr に出す。状態を持つ操作のエラーは stdout で、exec のエラーは stderr。終了コードは、呼び出し側の誤りで 1、ホストと実行時の障害で -1。2 つ目は説明文で、--debug を付けるとワンショットでは stdout に出る。付けなければ保持し、起動前に断られたときだけ stderr に出す。右はファイル、パイプ、ETW に出るもの。1 つ目はローカルの監査レコードで、{\"event\":\"mxc.…\"} を、--log-file のファイルと、診断コンソールのパイプ（MXC_DIAG_CONSOLE=1 と MXC_DIAG_PIPE_TOKEN が要る）だけに書く。stdout には出ず、ホストの外にも出ない。2 つ目はテレメトリで、Microsoft.MXC の ETW イベント。必須イベントに同意は要らず、対象のビルドでだけ Microsoft に送られ、リクエストでは変えられない。下の帯は、似た名前でも別のものであること。mxc.ProcessExited はローカルの監査レコード、MXC.ProcessExited はテレメトリのイベントで、ローカルの出力先をつないでも ETW は有効にならない。",
        en: "Where wxc-exec's output goes, as wxc-exec in the middle and four frames on the left and right. The highlighted box in the middle is wxc-exec, the MXC executor; the workload's own stdout and stderr flow to the caller unchanged. On the left is what reaches the caller's streams. The first frame is structured diagnostics, which are always on: one {\"error\":…} or {\"warning\":…} per line, on stderr; errors of state-aware operations, except exec, go to stdout; the exit status is 1 for caller faults and -1 for host and runtime faults. The second is the diagnostic prose: with --debug, a one-shot prints it on stdout; without it, the prose is held and printed on stderr only when the request is refused before launch. On the right is what goes to a file, a pipe or ETW. The first frame is local audit records: {\"event\":\"mxc.…\"} lines, written only to the --log-file file and the diagnostic console pipe, which needs MXC_DIAG_CONSOLE=1 and MXC_DIAG_PIPE_TOKEN; they never go to stdout, and nothing leaves the host. The second is telemetry: ETW events of the Microsoft.MXC provider; Required events need no consent, they are routed to Microsoft only on eligible builds, and no request setting changes that. A band at the bottom says that similar names are different things: mxc.ProcessExited is a local audit record and MXC.ProcessExited a telemetry event, and attaching a local sink does not turn on ETW.",
      }));
      return f;
    },
  },
];
