// Deck B: a workshop on the hands-on labs of this guide, for facilitators and participants. 25 slides, in the order
// approved at G2. The speaker notes add what the figure on the slide does not show, and point to the section of the
// facilitator guide that has the rest. Notes give facts from this guide only. English text stays ASCII, with dates in
// words, so that the English deck needs no Japanese font.
export default {
  id: "mxc-workshop",
  folder: "workshop",
  title: { en: "MXC hands-on workshop", ja: "MXC ハンズオンワークショップ" },
  audience: { en: "Workshop facilitators and participants", ja: "ワークショップの講師と参加者" },
  slides: [
    {
      cover: true,
      sourceIds: ["workshops", "facilitator-guide", "mxc-release"],
      paragraphs: {
        en: [
          "21 labs in four levels, on Windows and Linux. Every SDK lab does the same thing in TypeScript, C# and Rust.",
          "Based on MXC v1.3.0 and the labs' verification records of December 23 to 26, 2026.",
        ],
        ja: [
          "4 つのレベルに 21 のラボ。Windows と Linux で実行する。SDK を使うラボは、どれも TypeScript、C#、Rust で同じことをする。",
          "MXC v1.3.0 と、2026-12-23 から 2026-12-26 までの各ラボの検証の記録に基づく。",
        ],
      },
      link: {
        url: { en: "https://github.com/shinyay/getting-started-with-mxc/blob/main/workshops/README.md", ja: "https://github.com/shinyay/getting-started-with-mxc/blob/main/workshops/README.ja.md" },
        en: "The labs on GitHub: workshops/README.md", ja: "GitHub のラボ：workshops/README.ja.md",
      },
      notes: {
        en: "This deck runs a workshop on the hands-on labs of this guide. The formats, the times and the notes come from the facilitator guide. They have not been tried with a group yet, so do a dry run before you rely on them.",
        ja: "このデッキは、このガイドのハンズオンラボをワークショップとして進めるためのものです。コース、時間、注意点は講師用ガイドから取っています。まだグループで試していないので、当てにする前にリハーサルをしてください。",
      },
    },
    {
      figure: "SB02", sourceIds: ["facilitator-guide"],
      notes: {
        en: "Each format follows one of the paths by role in 00 Learning paths. Ask the participants to read the documents of their format before the workshop, so that the time together goes to the labs. Facilitator guide: Choose a format > Formats by role.",
        ja: "どのコースも、「00 学習パス」の役割別のパスの 1 つに沿っています。コースの文書はワークショップの前に読んでもらい、集まった時間はラボに充てましょう。講師用ガイド：コースを選ぶ > 役割別のコース",
      },
    },
    {
      figure: "SB03", sourceIds: ["workshops", "facilitator-guide"],
      notes: {
        en: "L100-01 runs only on Windows; on Linux, start with L100-03. TypeScript has no build step, because Node.js runs the .ts files directly, and Rust takes the longest the first time. Every lab needs Node.js 22 or later for its verify script. Facilitator guide: Choose a format > What each lab needs.",
        ja: "L100-01 は Windows でしか実行できないので、Linux では L100-03 から始めます。TypeScript にはビルドの手順がなく、Node.js が .ts ファイルを直接実行します。初回にいちばん時間がかかるのは Rust です。どのラボでも、検証スクリプトに Node.js 22 以降が必要です。講師用ガイド：コースを選ぶ > ラボごとに必要なもの",
      },
    },
    {
      figure: "SB04", sourceIds: ["facilitator-guide"],
      notes: {
        en: "Go through these rules before the first lab. Most labs need no administrator rights; the facilitator guide lists the exceptions. On Windows, Copilot's proxy certificate authority goes into the machine-wide store, and every user of the PC then trusts it. Copilot's sandbox inherits the shell's environment, apart from a fixed blocklist, so keep tokens out of it. Facilitator guide: Run the workshop > Safety on shared PCs.",
        ja: "最初のラボの前に、この約束を確かめます。ほとんどのラボに管理者の権限は不要で、例外は講師用ガイドの表にあります。Windows では、Copilot のプロキシの証明機関はコンピューター全体のストアに入り、その PC のすべてのユーザーが信頼するようになります。Copilot のサンドボックスは、決まったブロックリストにあるものを除いて、シェルの環境変数を引き継ぐので、そこにトークンを置かないでください。講師用ガイド：ワークショップを進める > 共用の PC での安全対策",
      },
    },
    {
      figure: "SB05", sourceIds: ["facilitator-guide"],
      notes: {
        en: "Weeks before, ask each participant to run the readiness check for the labs and languages of your workshop and to send you the report: it starts no sandbox and changes nothing. A week before, install and build on every PC; on Windows, the CI artifact rust-labs-windows can replace the Rust builds. The day before, run node verify.mjs for each lab on one PC of each kind. Facilitator guide: Prepare.",
        ja: "数週間前に、ワークショップで使うラボと言語を指定して準備状況の確認を実行し、レポートを送ってもらいます。確認はサンドボックスを起動せず、何も変更しません。1 週間前に、すべての PC でインストールとビルドを済ませます。Windows では、CI のアーティファクト rust-labs-windows で Rust のビルドを省けます。前日に、参加者が使う種類の PC ごとに 1 台で、各ラボの node verify.mjs を実行します。講師用ガイド：準備する",
      },
    },
    {
      figure: "SB06", sourceIds: ["facilitator-guide", "doc-02"],
      notes: {
        en: "Use the first minutes for these words; every lab uses them. For the process intent, the backend is ProcessContainer on Windows, Bubblewrap on Linux and Seatbelt on macOS. A backend can refuse a request that it cannot enforce, before anything starts. Facilitator guide: Run the workshop > Start with the words.",
        ja: "最初の数分で、どのラボでも使うこれらの用語を説明します。process のインテントでは、バックエンドは Windows で ProcessContainer、Linux で Bubblewrap、macOS で Seatbelt です。バックエンドは、強制できないリクエストを、何も起動しないうちに拒否できます。講師用ガイド：ワークショップを進める > 用語から始める",
      },
    },
    {
      figure: "SB07", sourceIds: ["doc-10", "l200-01", "l200-02", "facilitator-guide"],
      notes: {
        en: "Then give the one rule that every lab follows: test both sides. What the policy allows must work, and what it denies must fail for the expected reason: a read must fail because access is denied, not because the file is missing. A step ends in one of three ways, and you can tell them apart by what you see. 10 Troubleshooting has more.",
        ja: "続いて、どのラボも守るルールを伝えます。両方の側を確かめる、というルールです。ポリシーが許可することは動き、拒否することは想定どおりの理由で失敗しなければなりません。読み取りは、ファイルがないからではなく、アクセスが拒否されたから失敗する必要があります。手順の終わり方は 3 とおりで、表示で見分けられます。詳しくは「10 トラブルシューティング」にあります。",
      },
    },
    {
      figure: "SB08", sourceIds: ["facilitator-guide"],
      notes: {
        en: "Run each step as the README gives it, and compare with its output, which comes from a real run. If a result differs, first find out who failed; a slide near the end shows how. Then explain the result by the line of the request that allowed or denied it. Facilitator guide: Run the workshop > The lab loop: predict, run, compare.",
        ja: "各手順は README のとおりに実行し、実際に実行したときの README の出力と比べます。結果が違ったら、まずどこが失敗したかを見分けます。見分け方は終わりのほうのスライドにあります。そのうえで、リクエストのどの行が許可したか、拒否したかで結果を説明します。講師用ガイド：ワークショップを進める > ラボの進め方：予想し、実行し、比べる",
      },
    },
    {
      figure: "SB09", sourceIds: ["workshops", "facilitator-guide"],
      notes: {
        en: "L100 takes about 105 minutes in all: about 30 minutes each for L100-01 and L100-02, and about 45 for L100-03. L100-02 needs a Copilot sign-in, and its step 4 uses one premium request and AI credits; if that does not fit, run step 4 once on the projector. The next slide has the point to make in each lab and where people get stuck.",
        ja: "L100 は合わせて約 105 分で、L100-01 と L100-02 がそれぞれ約 30 分、L100-03 が約 45 分です。L100-02 には Copilot へのサインインが必要で、手順 4 はプレミアムリクエスト 1 回と AI クレジットを使います。合わない場合は、手順 4 をプロジェクターで 1 回だけ実行して見せます。次のスライドに、ラボごとに伝える要点と、つまずきやすいところをまとめました。",
      },
    },
    {
      figure: "SB10", sourceIds: ["facilitator-guide"],
      notes: {
        en: "People also get stuck in L100-01 when wxc-exec.exe is not on PATH. In L100-02, Copilot's permission checks decide whether a command runs, and the sandbox limits what it can reach; a -p run without --allow-all-paths stops at Copilot's path check, before MXC. In L100-03, changing one grant changes exactly one result, and npm ci --ignore-scripts skips the node-pty build. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "L100-01 では、wxc-exec.exe が PATH にないこともつまずきやすいところです。L100-02 では、コマンドを実行するかどうかは Copilot の権限チェックが決め、コマンドが届く範囲はサンドボックスが制限します。--allow-all-paths を付けない -p の実行は、MXC に届く前に Copilot のパスのチェックで止まります。L100-03 では、許可を 1 つ変えると、ちょうど 1 つの結果が変わります。npm ci --ignore-scripts なら node-pty をビルドしません。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB11", sourceIds: ["workshops", "facilitator-guide"],
      notes: {
        en: "L200 takes about 250 minutes in all. L200-01 and L200-02 take about 60 minutes each, L200-03 and L200-04 about 45, and L200-05 about 40. L200-02 needs direct access to 1.1.1.1 and a few other hosts, and L200-03 runs only on Windows, signed in at the desktop.",
        ja: "L200 は合わせて約 250 分で、L200-01 と L200-02 がそれぞれ約 60 分、L200-03 と L200-04 が約 45 分、L200-05 が約 40 分です。L200-02 には 1.1.1.1 などへの直接のアクセスが必要で、L200-03 は、デスクトップにサインインした Windows でだけ実行します。",
      },
    },
    {
      figure: "SB12", sourceIds: ["l200-01", "facilitator-guide"],
      notes: {
        en: "On Windows, enumeratePaths lists a folder without reading its files. Without workingDirectory, Windows starts the command in the first granted folder, and Linux in a folder that depends on where the program runs. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "Windows では、enumeratePaths を使うと、ファイルは読めないまま、フォルダーの一覧を取得できます。workingDirectory がない場合、Windows は最初に許可したフォルダーでコマンドを起動し、Linux はプログラムを実行した場所で決まるフォルダーで起動します。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB13", sourceIds: ["l200-02", "facilitator-guide"],
      notes: {
        en: "Rules name addresses, not host names, and deny wins. To allow host names, send the workload through a proxy that the host controls, as the last rows show. Behind a proxy or a firewall that blocks the lab's destinations, the steps that should succeed fail for reasons that have nothing to do with MXC. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "ルールはホスト名ではなくアドレスを指定し、拒否が優先されます。ホスト名で許可するには、最後の行のように、ホストが管理するプロキシを経由させます。ラボの接続先をブロックするプロキシやファイアウォールがあると、成功するはずの手順が、MXC とは関係のない理由で失敗します。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB14", sourceIds: ["l200-03", "facilitator-guide"],
      notes: {
        en: "In PowerShell 7, the 0xC0000142 failure shows as a dialog, and the run waits until its timeout: call SetErrorMode(0x8003) first, or run from Node.js. The lab runs on Windows 11 with ProcessContainer, signed in at the desktop, and it replaces the text on the clipboard. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "PowerShell 7 では、0xC0000142 の失敗がダイアログとして表示され、実行はタイムアウトまで待ちます。先に SetErrorMode(0x8003) を呼ぶか、Node.js から実行してください。このラボは、デスクトップにサインインした、ProcessContainer の使える Windows 11 で実行し、クリップボードのテキストを置き換えます。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB15", sourceIds: ["l200-04", "facilitator-guide"],
      notes: {
        en: "run returns everything at the end, and spawn gives the streams while the command runs. A timeout keeps the output so far, and a kill gives exit code -1. Steps 7 and 12 run on Windows only. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "run は最後にすべてを返し、spawn はコマンドの実行中にストリームを渡します。タイムアウトしても、それまでの出力は残り、強制終了すると終了コードは -1 になります。手順 7 と 12 は Windows でだけ実行します。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB16", sourceIds: ["workshops", "facilitator-guide"],
      notes: {
        en: "L300 takes about 240 minutes in all: about 60 minutes for L300-01 and about 45 for each of the others. Some labs need a specific host. L300-02 needs a Windows build with IsolationSession, signed in at the desktop, and L300-03 needs WSL 3.0.5 or later. The LXC part of L300-04 changes the host as root, so give it a VM that you throw away, or show it from the CI runs.",
        ja: "L300 は合わせて約 240 分で、L300-01 が約 60 分、ほかがそれぞれ約 45 分です。特定のホストが必要なラボもあります。L300-02 には IsolationSession を使える Windows のビルドとデスクトップへのサインインが、L300-03 には WSL 3.0.5 以降が必要です。L300-04 の LXC の部分は root としてホストを変更するので、使い捨ての VM で実行するか、CI の実行結果で見せます。",
      },
    },
    {
      figure: "SB17", sourceIds: ["l300-01", "facilitator-guide"],
      notes: {
        en: "A block record lists the check that failed, often a folder that the tool listed rather than the file that it wanted. Grant what the tool needs, record again, and repeat until it runs; then remove the learning settings and run a final enforcing test. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "block の記録には、失敗した確認が載ります。多くの場合、ツールが欲しかったファイルではなく、ツールが一覧を取得したフォルダーです。必要なものを許可して記録し直すことを、ツールが動くまで繰り返し、最後に学習の設定を外して、強制するテストを実行します。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB18", sourceIds: ["arch-10", "mxc-container-lifecycle", "facilitator-guide"],
      notes: {
        en: "L300-02 runs the lifecycle with IsolationSession: a container is a new local account with a session of its own, and its network is open. Each container that starts leaves a hidden folder in C:\\Users that only an administrator can remove. L300-03 runs it with WSLc, whose daemon keeps its slot until it has been idle for 300 seconds. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "L300-02 は IsolationSession でライフサイクルを実行します。コンテナーは、専用のセッションを持つ新しいローカルアカウントで、ネットワークは開いています。起動したコンテナーごとに、管理者しか削除できない隠しフォルダーが C:\\Users に残ります。L300-03 は WSLc で実行し、デーモンは 300 秒アイドルになるまでスロットを保持します。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB19", sourceIds: ["l300-05", "facilitator-guide"],
      notes: {
        en: "Pair a participant on Windows with one on Linux, and let them compare their outputs. A host that cannot reach 1.1.1.1 or 1.0.0.1 reports those checks as not run. In Git Bash, whoami fails with an extra operand error, so use PowerShell. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "Windows の参加者と Linux の参加者を組にして、出力を比べてもらいましょう。1.1.1.1 や 1.0.0.1 に届かないホストでは、それらの確認が実行されなかったと報告されます。Git Bash では whoami が extra operand のエラーになるので、PowerShell を使います。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB20", sourceIds: ["workshops", "facilitator-guide"],
      notes: {
        en: "L400 takes about 430 minutes in all, from about 30 minutes for L400-04 to about 90 for L400-06. Four labs need time for the first Rust build: L400-01 needs about 25 minutes, and L400-02, L400-03 and L400-04 about 5 minutes each. L400-07 and L400-08 start VMs, so PCs that are VMs themselves need nested virtualization.",
        ja: "L400 は合わせて約 430 分で、L400-04 の約 30 分から L400-06 の約 90 分までです。4 つのラボでは、Rust の最初のビルドにも時間がかかります。L400-01 で約 25 分、L400-02、L400-03、L400-04 でそれぞれ約 5 分です。L400-07 と L400-08 は VM を起動するので、PC そのものが VM の場合は、入れ子の仮想化が必要です。",
      },
    },
    {
      figure: "SB21", sourceIds: ["l400-01", "facilitator-guide"],
      notes: {
        en: "On a busy PC, the C# agent's turn timed out after 5 minutes. On Linux, the Rust build needs pkg-config and the OpenSSL headers. The optional step 8 uses a real Copilot model. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "負荷の高い PC では、C# のエージェントのターンが 5 分でタイムアウトしました。Linux では、Rust のビルドに pkg-config と OpenSSL のヘッダーが要ります。任意の手順 8 は、実際の Copilot のモデルを使います。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB22", sourceIds: ["l400-03", "facilitator-guide"],
      notes: {
        en: "On Windows, the default environment comes from the user profile, with any token saved there, so give the workload an environment of its own. The sandbox needs curl 8.3.0 or later, and a run can take minutes on a busy PC. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "Windows では、既定の環境変数がユーザープロファイルから作られ、そこに保存したトークンも含まれるので、ワークロードには専用の environment を渡します。サンドボックスの中の curl は 8.3.0 以降が必要で、負荷の高い PC では 1 回の実行に数分かかることがあります。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB23", sourceIds: ["arch-09", "backend-matrix", "facilitator-guide"],
      notes: {
        en: "L400-04 shows the contract and the opt-in without starting a VM. L400-07 starts Windows Sandbox, and only one VM runs at a time: check before each step that starts a VM, never close another tool's sandbox, and do not run wsb commands during the lab. L400-08 runs MicroVM and Hyperlight on Windows x64. Facilitator guide: Run the workshop > Notes for each lab.",
        ja: "L400-04 は、VM を起動せずに、契約とオプトインを確かめます。L400-07 は Windows Sandbox を起動し、一度に動かせる VM は 1 つだけです。VM を起動する手順の前に毎回確かめ、ほかのツールのサンドボックスは決して閉じず、ラボの間は wsb のコマンドを実行しないでください。L400-08 は、Windows x64 で MicroVM と Hyperlight を実行します。講師用ガイド：ワークショップを進める > ラボごとの注意点",
      },
    },
    {
      figure: "SB24", sourceIds: ["doc-10", "facilitator-guide"],
      notes: {
        en: "Then read the lab's own table: labs L300-03 to L400-08 have a section When a step fails. Or run the triage script on the saved output with the exit code; it names the part that failed and lists the matching rows of 10 Troubleshooting. If a check that passed in your dry run fails, check the load and run it again when the PC is less busy. Facilitator guide: Run the workshop > When something fails.",
        ja: "次にラボの表を読みます。L300-03〜L400-08 のラボには「手順が失敗したとき」の節があります。保存した出力と終了コードを渡して切り分けのスクリプトを実行すると、失敗した部分を示し、当てはまる「10 トラブルシューティング」の行を一覧にします。リハーサルで成功した確認が失敗したら、負荷を確かめ、PC が空いてからもう一度実行します。講師用ガイド：ワークショップを進める > うまくいかないとき",
      },
    },
    {
      figure: "SB25", sourceIds: ["facilitator-guide"],
      notes: {
        en: "Use a set of knowledge checks at the end of its level, or the concepts set at the end of a short workshop, and let pairs discuss the questions that they answered differently before you show the answers. Every SDK lab leaves its packages and build output, and some labs leave more; the facilitator guide says what to do with each. Facilitator guide: Close.",
        ja: "理解度チェックは、各レベルの終わりにそのレベルのセットを、短いワークショップの終わりには概念のセットを使います。答えを見せる前に、答えが分かれた問題をペアで話し合ってもらいましょう。SDK を使うラボはどれもパッケージとビルドの出力を残し、さらに残すものがあるラボもあります。それぞれの扱いは講師用ガイドの表にあります。講師用ガイド：締めくくる",
      },
    },
  ],
};
