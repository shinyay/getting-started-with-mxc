import { checkedArchitecture, footerAt } from "./_shared.mjs";

// Architecture 05: the IsolationSession lifecycle as a table. Each phase row says what happens to the Windows
// account and to the OS session, and what this guide saw on one PC. The caution band is where creation fails.
export default [
  {
    id: "A05", slug: "isolationsession-lifecycle", archetype: "rows", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "IsolationSession は、サンドボックスごとに専用のアカウントとセッションを作る", en: "IsolationSession gives each sandbox its own Windows account and session" }),
        subtitle: t({ ja: "provision でアカウントを作り、deprovision で消す。ID は呼び出し側が持つ", en: "Provision creates the account and deprovision removes it; the caller keeps the ID" }),
        footer: footerAt(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の docs/development/architecture/backends/isolation-session/state-aware-rust.md、docs/backends/isolation-session/availability.md", en: "microsoft/mxc v1.3.0 docs/development/architecture/backends/isolation-session/state-aware-rust.md, docs/backends/isolation-session/availability.md" },
          { ja: "本ガイドの実行：wxc-exec v1.3.0、Windows 11 26H2（ビルド 26300.10191）、対話的なサインイン", en: "this guide's runs: wxc-exec v1.3.0 on Windows 11 26H2 (build 26300.10191), interactive sign-in" }),
      });
      const text = (ja, en) => t({ ja, en });
      const phase = (icon, name) => ({ icon, heading: name });
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("フェーズ", "Phase"), weight: 0.7 },
          { title: text("Windows のアカウント", "Windows account"), weight: 1.6 },
          { title: text("OS のセッション", "OS session"), weight: 1.05 },
          { title: text("この PC で", "On this PC"), weight: 1.1 },
        ],
        rows: [
          [phase("person-add", "provision"),
            text("作る。名前は OS が決める", "Created, with an OS-assigned name"),
            text("まだない", "None yet"),
            text("11 秒。アカウントは M2-H2", "11 s; account M2-H2")],
          [phase("sign-in", "start"),
            text("変わらない", "Unchanged"),
            text("そのアカウントで始まる", "Started for that account"),
            text("42 秒", "42 s")],
          [phase("terminal", "exec"),
            text("1 つのプロセスを動かす", "Runs one process"),
            text("動いている。stdout を流す", "Running; stdout streamed"),
            text("15 秒。whoami は m2-h2 と表示", "15 s; whoami printed m2-h2")],
          [phase("sign-out", "stop"),
            text("残る", "Remains"),
            text("止まる", "Stopped"),
            text("22 秒", "22 s")],
          [phase("trash", "deprovision"),
            text("プロファイルごと消え、ID は stale_id になる", "Removed with its profile; the ID becomes stale_id"),
            text("まだ動いていれば終わる", "Ended, if still running"),
            text("12 秒。M2-H2 は消えた", "12 s; M2-H2 was gone")],
        ],
        caution: {
          title: text("作れない場所", "Where creation fails"),
          text: text("Session 0 では provision が通り、start が 0x80040233 で失敗するので、アカウントを deprovision する。サインインなしのスケジュールタスクは ActivateInstance が 0x80070005 で失敗する（文書による。未実行）", "In Session 0, provision succeeds and start fails with 0x80040233, so deprovision the account. A scheduled task without a sign-in fails at ActivateInstance with 0x80070005 (documented, not run here)"),
        },
      });
      f.desc(t({
        ja: "IsolationSession のライフサイクルの 5 つのフェーズを行にし、Windows のアカウント、OS のセッション、この PC での結果を列にした表の図。provision：アカウントを作り、名前は OS が決める。セッションはまだない。この PC では 11 秒かかり、アカウントは M2-H2 だった。start：アカウントは変わらず、そのアカウントでセッションが始まる。42 秒。exec：1 つのプロセスを動かし、セッションは動いていて stdout を流す。15 秒で、whoami は m2-h2 と表示した。stop：アカウントは残り、セッションは止まる。22 秒。deprovision：アカウントはプロファイルごと消え、ID は stale_id になる。セッションがまだ動いていれば終わる。12 秒かかり、M2-H2 は消えていた。下の赤い帯は作れない場所。Session 0 では provision が通り、start が 0x80040233 で失敗するので、アカウントを deprovision する。サインインなしで動くスケジュールタスクは ActivateInstance が 0x80070005 で失敗する。これは文書によるもので、このガイドでは実行していない。",
        en: "A table with the five phases of the IsolationSession lifecycle as rows, and the Windows account, the OS session and the result on this PC as columns. Provision: the account is created, with an OS-assigned name, and there is no session yet; on this PC it took 11 s, and the account was M2-H2. Start: the account is unchanged, and the session starts for that account; 42 s. Exec: one process runs, the session is running and stdout is streamed; 15 s, and whoami printed m2-h2. Stop: the account remains and the session stops; 22 s. Deprovision: the account is removed with its profile, the ID becomes stale_id, and a session still running ends; 12 s, and M2-H2 was gone. A red band at the bottom says where creation fails: in Session 0, provision succeeds and start fails with 0x80040233, so deprovision the account; a scheduled task that runs without a sign-in fails at ActivateInstance with 0x80070005. That case is documented and was not run for this guide.",
      }));
      return f;
    },
  },
];
