import { footer } from "./_shared.mjs";

// Doc 02: the four layers of an MXC integration, from the Microsoft Learn architecture page. The order matters:
// the request goes down from the host that decides to the backend that enforces.
export default [
  {
    id: "F02", slug: "four-layers", archetype: "layers", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "4 つの層：ホストが決め、バックエンドが強制する", en: "Four layers: the host decides, the backend enforces" }),
        subtitle: t({ ja: "層ごとに役割が決まっていて、リクエストはホストからバックエンドへ下りていく", en: "Each layer has one job, and a request goes down from the host to the backend" }),
        footer: footer(t,
          { ja: "Microsoft Learn「Architecture and containment models」", en: "Microsoft Learn: Architecture and containment models" },
          { ja: "microsoft/mxc v1.3.0 の docs/containment-policy/README.md と docs/development/architecture/repository-architecture.md", en: "microsoft/mxc v1.3.0 docs/containment-policy/README.md and docs/development/architecture/repository-architecture.md" }),
      });
      const side = (main, more) => [{ text: t(main), weight: 700 }, { text: t(more), role: "label", fill: "sub" }];
      kit.layers(f, {
        heads: { content: t({ ja: "役割", en: "Responsibility" }), side: t({ ja: "例", en: "Examples" }) },
        top: "quiet",
        sideWidth: 400,
        arrows: true,
        layers: [
          { label: t({ ja: "ホストのアプリ", en: "Host app" }), sub: t({ ja: "エージェントのランタイムも。信頼される側", en: "Or agent runtime; trusted" }),
            title: t({ ja: "ポリシーを決める", en: "Decides the policy" }),
            text: t({ ja: "作業を分類し、既定値を選び、入力を渡し、出力と承認を扱う", en: "Classifies tasks, picks defaults, supplies input, handles output and approval" }),
            side: side({ ja: "GitHub Copilot、あなたのアプリ", en: "GitHub Copilot, your app" }, { ja: "ワークロードに権限を選ばせない", en: "The workload never picks its own access" }) },
          { label: t({ ja: "SDK とポリシーの契約", en: "SDK and policy contract" }), sub: t({ ja: "契約には版がある", en: "Versioned contract" }),
            title: t({ ja: "ワークロードをリクエストにする", en: "Turns the workload into a request" }),
            text: t({ ja: "対応状況を調べ、版のあるリクエストを作り、サンドボックスを起動する", en: "Discovers support, builds a versioned request, starts the sandbox" }),
            side: side({ ja: "@microsoft/mxc-sdk、Microsoft.Mxc.Sdk、mxc-sdk", en: "@microsoft/mxc-sdk, Microsoft.Mxc.Sdk, mxc-sdk" }, { ja: "SDK 1.3.0 の型付き V1 API：契約 1.0.0", en: "Typed V1 requests in\nSDK 1.3.0 use contract 1.0.0" }) },
          { label: t({ ja: "MXC の実行層", en: "MXC execution layer" }), sub: t({ ja: "エンジン", en: "The engine" }),
            title: t({ ja: "検証して、バックエンドを選ぶ", en: "Validates and resolves a backend" }),
            text: t({ ja: "契約を、プラットフォームの操作に変換する", en: "Translates the contract into platform operations" }),
            side: side({ ja: "主にアプリのプロセスの中で動く", en: "Mostly runs in your app's process" }, { ja: "Rust は直接、Node と .NET は mxc_ffi 経由で、Node は一部の場面で実行ツールを起動する", en: "Rust directly; Node and .NET through mxc_ffi. Node runs an executor in a few cases" }) },
          { label: t({ ja: "封じ込めのバックエンド", en: "Containment backend" }), sub: t({ ja: "OS のしくみ", en: "An OS mechanism" }),
            title: t({ ja: "環境を作り、ポリシーを強制する", en: "Creates the environment and enforces" }),
            text: t({ ja: "対応する範囲でポリシーを強制する。形の正しいリクエストでも断ることがある", en: "Enforces what it supports, and can refuse even a well-formed request" }),
            side: side({ ja: "ProcessContainer、Bubblewrap、Seatbelt など", en: "ProcessContainer, Bubblewrap, Seatbelt" }, { ja: "強制できる範囲はバックエンドごとに違う", en: "What each can enforce differs" }) },
        ],
      });
      f.desc(t({
        ja: "MXC を組み込んだアプリの 4 つの層を、上から下へ積んだ図。名前の欄の間の下向きの矢印は、リクエストがホストからバックエンドへ下りていくことを示す。列は役割と例。いちばん上のホストのアプリ（エージェントのランタイムも。信頼される側）はポリシーを決める層で、作業を分類し、既定値を選び、入力を渡し、出力と承認を扱う。例は GitHub Copilot やあなたのアプリで、ワークロードに権限を選ばせない。2 段目の SDK とポリシーの契約（契約には版がある）は、ワークロードをリクエストにする層で、対応状況を調べ、版のあるリクエストを作り、サンドボックスを起動する。例は @microsoft/mxc-sdk、Microsoft.Mxc.Sdk、mxc-sdk で、SDK 1.3.0 の型付き V1 API は契約 1.0.0 を使う。3 段目の MXC の実行層（エンジン）は、検証してバックエンドを選び、契約をプラットフォームの操作に変換する。主にアプリのプロセスの中で動き、Rust は直接、Node と .NET は mxc_ffi 経由で使う。Node は一部の場面で実行ツールを起動する。いちばん下の封じ込めのバックエンド（OS のしくみ）は、環境を作ってポリシーを強制する層で、対応する範囲で強制し、形の正しいリクエストでも断ることがある。例は ProcessContainer、Bubblewrap、Seatbelt などで、強制できる範囲はバックエンドごとに違う。",
        en: "The four layers of an app that uses MXC, stacked from top to bottom. Down arrows between the name boxes show that a request goes down from the host to the backend. The columns are the responsibility and examples. The top layer, the host app (or agent runtime, the trusted side), decides the policy: it classifies tasks, picks defaults, supplies input, and handles output and approval. Examples are GitHub Copilot and your app, and the workload never picks its own access. The second layer, the SDK and policy contract (a versioned contract), turns the workload into a request: it discovers support, builds a versioned request and starts the sandbox. Examples are @microsoft/mxc-sdk, Microsoft.Mxc.Sdk and mxc-sdk, and typed V1 requests in SDK 1.3.0 use contract 1.0.0. The third layer, the MXC execution layer (the engine), validates the request, resolves a backend and translates the contract into platform operations. It mostly runs in your app's process: Rust directly, Node and .NET through mxc_ffi, and Node runs an executor in a few cases. The bottom layer, the containment backend (an OS mechanism), creates the environment and enforces the policy: it enforces what it supports, and can refuse even a well-formed request. Examples are ProcessContainer, Bubblewrap and Seatbelt, and what each can enforce differs.",
      }));
      return f;
    },
  },
];
