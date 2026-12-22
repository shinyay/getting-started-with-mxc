import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 04: the launch path of a ProcessContainer request, by actor. The runner decides and builds, the PSEC
// exports in processmodel.dll report the supported versions and create the environment, and Windows creates and runs
// the process. The takeaway is the v1.1.0 rule (no fallback); the caution is the fail-closed job object.
export default [
  {
    id: "A04", slug: "processcontainer-launch", archetype: "lanes", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ProcessContainer は、PSEC の環境を付けて Windows のプロセスを作る", en: "ProcessContainer starts a Windows process with a PSEC environment attached" }),
        subtitle: t({ ja: "ランナーが決めて組み立て、processmodel.dll が環境を作り、Windows がその中でプロセスを動かす", en: "The runner decides and builds, processmodel.dll creates the environment, and Windows runs the process inside it" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/backends/process_container/common の base_container_runner.rs、base_container_helpers.rs、secenv.rs、job_object.rs", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/backends/process_container/common: base_container_runner.rs, base_container_helpers.rs, secenv.rs, job_object.rs" },
          { ja: "docs/development/guides/process-container-adding-os-features.md", en: "docs/development/guides/process-container-adding-os-features.md" },
          { ja: "v1.1.0 のリリースノート", en: "the v1.1.0 release notes" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.lanes(f, {
        laneWidth: 264,
        lanes: [
          { icon: "cpu", title: text("MXC のランナー", "MXC runner"), sub: text("wxc-exec か SDK の中", "In wxc-exec or the SDK") },
          { icon: "shield-lock", title: "processmodel.dll", sub: text("PSEC の関数", "The PSEC exports") },
          { icon: "device-desktop", title: "Windows", sub: text("プロセスを作って動かす", "Creates and runs it") },
        ],
        steps: [
          { lane: 0, label: text("強制できるか確かめる", "Check PSEC can enforce it") },
          { lane: 1, label: text("対応する PSEC の版を答える", "Report supported PSEC versions") },
          { lane: 0, label: text("FlatBuffer を組み立てる", "Build the FlatBuffer") },
          { lane: 1, label: text("セキュリティ環境を作る", "Create the environment") },
          { lane: 2, label: text("停止した状態で作る", "Create it suspended") },
          { lane: 0, label: text("ジョブに入れる", "Assign a job object") },
          { lane: 2, label: text("再開して動かす", "Resume and run") },
        ],
        takeaway: {
          icon: "stop", lead: text("代わりの手段はない", "No fallback"),
          text: text("v1.1.0 から、PSEC が強制できない要求は、コンテナーを作る前に拒否する。AppContainer や DACL の変更には切り替えない", "Since v1.1.0, a request PSEC cannot enforce is refused before any container exists; no AppContainer or DACL fallback"),
        },
        caution: {
          title: text("ジョブに入れられなければ止める", "No job object, no run"),
          text: text("プロセスは停止した状態で作り、kill-on-close のジョブに入れてから再開する。ジョブに入れられなければ、プロセスを終了して起動を拒否する", "The process starts suspended and resumes only inside a kill-on-close job. If the job cannot be set up, the runner ends the process and refuses the launch"),
        },
      });
      f.desc(t({
        ja: "ProcessContainer のリクエストがプロセスになるまでの 7 つの手順を、担い手ごとのレーンに置いた図。レーンは上から、MXC のランナー（wxc-exec か SDK の中）、processmodel.dll（PSEC の関数）、Windows（プロセスを作って動かす）。矢印が番号の順に丸をつなぐ。（1）ランナーが、PSEC で強制できるか確かめる。（2）processmodel.dll が、ホストの対応する PSEC の版を答える。（3）ランナーが FlatBuffer を組み立てる。（4）processmodel.dll がセキュリティ環境を作る。（5）Windows がプロセスを停止した状態で作る。（6）ランナーがプロセスをジョブに入れる。（7）Windows が再開してプロセスを動かす。下の赤い帯は、ジョブに入れられなければ止めること。プロセスは停止した状態で作り、kill-on-close のジョブに入れてから再開する。ジョブに入れられなければ、プロセスを終了して起動を拒否する。いちばん下の強調した帯は、代わりの手段がないこと。v1.1.0 から、PSEC が強制できない要求はコンテナーを作る前に拒否し、AppContainer や DACL の変更には切り替えない。",
        en: "The seven steps from a ProcessContainer request to a process, placed in lanes by actor. The lanes are, from the top, the MXC runner (in wxc-exec or the SDK), processmodel.dll (the PSEC exports) and Windows (creates and runs the process). Arrows join the numbered circles in order. Step 1: the runner checks that PSEC can enforce the request. Step 2: processmodel.dll reports which PSEC versions the host supports. Step 3: the runner builds the FlatBuffer. Step 4: processmodel.dll creates the security environment. Step 5: Windows creates the process suspended. Step 6: the runner assigns it to a job object. Step 7: Windows resumes and runs it. A red band says there is no run without a job object. The process starts suspended and resumes only inside a kill-on-close job. If the job cannot be set up, the runner ends the process and refuses the launch. The highlighted band at the bottom says there is no fallback: since v1.1.0, a request PSEC cannot enforce is refused before any container exists, with no AppContainer or DACL fallback.",
      }));
      return f;
    },
  },
];
