import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 01: the four kinds of clients and the one engine they all reach. The center box holds the request
// flow that every client shares; the output side lists where the engine sends a request, and the note says why a
// request document cannot authorize an experimental backend.
export default [
  {
    id: "A01", slug: "clients-and-engine", archetype: "fanIn", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "4 種類のクライアントは、入り口が違っても同じエンジンに届く", en: "Four kinds of clients take different doors to the same engine" }),
        subtitle: t({ ja: "Rust はプロセス内で、Node と .NET は mxc_ffi で、実行ツールは別のプログラムとしてエンジンを呼ぶ", en: "Rust calls it in process, Node and .NET through mxc_ffi, and the executors as separate programs" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の docs/development/architecture/repository-architecture.md", en: "microsoft/mxc v1.3.0 docs/development/architecture/repository-architecture.md" },
          { ja: "src/ffi/mxc_ffi/src/lib.rs", en: "src/ffi/mxc_ffi/src/lib.rs" },
          { ja: "src/mxc-sdk/src の lib.rs と core/mxc_engine/run.rs", en: "src/mxc-sdk/src: lib.rs, core/mxc_engine/run.rs" },
          { ja: "sdk/node/src の v1/platform.ts と bindings/process-container-pty.ts", en: "sdk/node/src: v1/platform.ts, bindings/process-container-pty.ts" },
          { ja: "sdk/dotnet/Microsoft.Mxc.Sdk/V1/Dev/MxcContainer.cs", en: "sdk/dotnet/Microsoft.Mxc.Sdk/V1/Dev/MxcContainer.cs" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.fanIn(f, {
        inputWidth: 620, outputWidth: 330, gap: 80,
        inputs: [
          { icon: "code", title: text("Rust SDK（mxc-sdk クレート）", "Rust SDK (the mxc-sdk crate)"),
            text: text("プロセス内で動く。run、spawn、spawn_with_pty がエンジンを直接呼ぶ", "Runs in process: run, spawn and spawn_with_pty call the engine directly") },
          { icon: "package", title: text("Node SDK（@microsoft/mxc-sdk）", "Node SDK (@microsoft/mxc-sdk)"),
            text: text("mxc_ffi を読み込む。対応状況の確認と ProcessContainer の PTY では、同梱の実行ツールも起動する", "Loads mxc_ffi, and also starts its bundled executors for platform discovery and ProcessContainer PTYs") },
          { icon: "package", title: text(".NET SDK（Microsoft.Mxc.Sdk）", ".NET SDK (Microsoft.Mxc.Sdk)"),
            text: text("mxc_ffi を読み込む。型付きの V1 は experimental に 0 を、V1.Dev は呼び出し側の指定を渡す", "Loads mxc_ffi. Typed V1 passes 0 for experimental; V1.Dev passes the caller's option") },
          { icon: "terminal", title: text("実行ツール", "Executors"),
            text: text("wxc-exec、lxc-exec、mxc-exec-mac は別のプログラム。--experimental を受け取り、--operation は wxc-exec だけ", "wxc-exec, lxc-exec and mxc-exec-mac: separate programs that take --experimental; only wxc-exec takes --operation") },
        ],
        center: {
          icon: "cpu", title: text("1 つのパーサーと 1 つのエンジン", "One parser, one engine"),
          subtitle: text("mxc-sdk の中の mxc_common と mxc_engine", "mxc_common and mxc_engine, inside mxc-sdk"),
          blocks: [
            { text: text("probe_version → 版ごとのパーサー → アダプター → CommonRequestIR → ExecutionRequest", "probe_version → exact\u00a0parser\n→ version adapter\n→ CommonRequestIR\n→ ExecutionRequest") },
            { space: 8 },
            { text: text("resolve_runner は、実験的なバックエンドの許可を確かめ、ホストのバックエンドを選ぶ", "resolve_runner checks the experimental opt-in, then picks the host's backend") },
          ],
        },
        output: {
          icon: "container", title: text("バックエンドのランナー", "A backend runner"),
          blocks: [{ bullets: [
            text("Windows：ProcessContainer、IsolationSession、WSLc", "Windows: ProcessContainer, IsolationSession, WSLc"),
            text("Linux：Bubblewrap、LXC", "Linux: Bubblewrap, LXC"),
            text("macOS：Seatbelt", "macOS: Seatbelt"),
            text("実験的なバックエンドは、許可したときだけ", "Experimental backends only with the opt-in"),
          ] }],
        },
        note: {
          icon: "shield-lock", title: text("リクエストは自分を許可できない", "A request cannot opt itself in"),
          text: text("mxc_ffi は experimental と dry-run を、リクエストの JSON とは別の引数で受け取る", "mxc_ffi takes experimental and dry-run as arguments outside the request JSON"),
        },
      });
      f.desc(t({
        ja: "4 種類のクライアントが、左から中央の 1 つの箱へ集まる図。左には入り口を 4 つ積んである。いちばん上の Rust SDK（mxc-sdk クレート）はプロセス内で動き、run、spawn、spawn_with_pty がエンジンを直接呼ぶ。Node SDK（@microsoft/mxc-sdk）は mxc_ffi を読み込み、対応状況の確認と ProcessContainer の PTY では同梱の実行ツールも起動する。.NET SDK（Microsoft.Mxc.Sdk）も mxc_ffi を読み込む。型付きの V1 は experimental に 0 を渡し、V1.Dev は呼び出し側の指定を渡す。いちばん下の実行ツール（wxc-exec、lxc-exec、mxc-exec-mac）は、リクエストのファイルを読む別のプログラムで、--experimental を受け取る。--operation を受け取るのは wxc-exec だけ。4 本の矢印が集まる中央の強調した箱は、1 つのパーサーと 1 つのエンジンで、mxc-sdk の中の mxc_common と mxc_engine にあたる。中の流れは probe_version、版ごとのパーサー、アダプター、CommonRequestIR、ExecutionRequest の順。resolve_runner は、実験的なバックエンドの許可を確かめてから、ホストのバックエンドを選ぶ。中央から右へ出る矢印の先はバックエンドのランナーで、Windows は ProcessContainer、IsolationSession、WSLc、Linux は Bubblewrap と LXC、macOS は Seatbelt。実験的なバックエンドは許可したときだけ使われる。その下の注は、リクエストは自分を許可できないこと。mxc_ffi は experimental と dry-run を、リクエストの JSON とは別の引数で受け取る。",
        en: "Four kinds of clients converge from the left on one box in the center. Four inputs are stacked on the left. At the top, the Rust SDK (the mxc-sdk crate) runs in process, and run, spawn and spawn_with_pty call the engine directly. The Node SDK (@microsoft/mxc-sdk) loads mxc_ffi, and also starts its bundled executors for platform discovery and ProcessContainer PTYs. The .NET SDK (Microsoft.Mxc.Sdk) loads mxc_ffi too; typed V1 passes 0 for experimental, and V1.Dev passes the caller's option. At the bottom, the executors (wxc-exec, lxc-exec and mxc-exec-mac) are separate programs that read a request file and take --experimental; only wxc-exec also takes --operation. Four arrows lead to the highlighted box in the center, one parser and one engine: mxc_common and mxc_engine inside mxc-sdk. Its flow is probe_version, the exact parser, the version adapter, CommonRequestIR and ExecutionRequest. resolve_runner checks the experimental opt-in, then picks the host's backend. One arrow leaves the center to the right, to a backend runner: ProcessContainer, IsolationSession and WSLc on Windows, Bubblewrap and LXC on Linux, and Seatbelt on macOS. Experimental backends are used only with the opt-in. A note below it says that a request cannot opt itself in: mxc_ffi takes experimental and dry-run as arguments outside the request JSON.",
      }));
      return f;
    },
  },
];
