import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 2: the facilitator guide's "Formats by role" as bars of lab time. The first look is a range (60 to 75
// minutes); its bar shows the upper end and its text the range. The aside says how to read the times, the caution that
// they have not been tried with a group.
export default [
  {
    id: "SB02", slug: "formats-by-role", archetype: "bars", anchor: "none",
    build({ figure, t, kit, lang }) {
      const f = figure({
        title: t({ ja: "役割別のコース：ラボの時間は 30〜325 分", en: "Formats by role: 30 to 325 minutes of labs" }),
        subtitle: t({ ja: "コースごとに、ラボの README にある時間を足した", en: "Each format adds up the times in its labs' READMEs" }),
        footer: footer(checkedWorkshops, t, { ja: "本ガイドの workshops/facilitator-guide.ja.md の「役割別のコース」", en: "This guide's workshops/facilitator-guide.en.md, \"Formats by role\"" }),
      });
      const text = (ja, en) => t({ ja, en });
      const min = value => (lang === "ja" ? `${value} 分` : `${value} min`);
      kit.bars(f, {
        labelWidth: lang === "ja" ? 330 : 300,
        max: 400,
        step: 100,
        tickText: value => min(value),
        groups: [{
          bars: [
            { label: text("入門", "First look"), value: 75, text: text("60〜75 分", "60 to 75 min") },
            { label: text("GitHub Copilot の利用者", "GitHub Copilot users"), value: 30, text: min(30) },
            { label: text("アプリ開発者", "App developers"), value: 250, text: min(250) },
            { label: text("AI エージェントの開発者", "AI agent developers"), value: 325, text: min(325), highlight: true },
            { label: text("セキュリティエンジニア", "Security engineers"), value: 205, text: min(205) },
            { label: text("プラットフォームと CI", "Platform and CI"), value: 180, text: min(180) },
            { label: text("IT 管理者", "IT administrators"), value: 45, text: min(45) },
            { label: text("エキスパート", "Experts"), value: 240, text: min(240) },
          ],
        }],
        aside: {
          title: text("時間の読み方", "Reading the times"), icon: "clock",
          blocks: [
            { text: text("1 人が、準備のできたホストで進める時間", "One person on a host that is ready") },
            { text: text("導入、休憩、質問の時間は別に足す", "Add the introduction, breaks and questions") },
            { text: text("Rust の最初のビルド：L400-01 は約 25 分、L400-02〜04 は各約 5 分", "The first Rust build: about 25 min for L400-01, about 5 min each for L400-02 to L400-04") },
          ],
        },
        caution: {
          tone: "neutral",
          title: text("どのコースも、グループではまだ試していない", "No format has been tried with a group yet"),
          text: text("頼る前に、リハーサルをする", "Do a dry run before you rely on the times"),
        },
      });
      f.desc(t({
        ja: "役割別のコースについて、ラボの時間を横棒で比べたスライドの図。各コースの時間は、ラボの README にある時間を足したもの。入門は 60〜75 分（棒は 75 分まで）、GitHub Copilot の利用者は 30 分、アプリ開発者は 250 分、AI エージェントの開発者は 325 分で、いちばん長いこの棒を強調した。セキュリティエンジニアは 205 分、プラットフォームと CI は 180 分、IT 管理者は 45 分、エキスパートは 240 分。右の欄は時間の読み方で、1 人が準備のできたホストで進める時間であること、導入、休憩、質問の時間は別に足すこと、Rust の最初のビルドに L400-01 は約 25 分、L400-02〜04 は各約 5 分かかること。下の帯は、どのコースもグループではまだ試していないので、頼る前にリハーサルをすること。",
        en: "A slide figure comparing the lab time of each format by role, as horizontal bars. Each format adds up the times in its labs' READMEs. First look takes 60 to 75 minutes (the bar shows 75), GitHub Copilot users 30 minutes, app developers 250 minutes, and AI agent developers 325 minutes, the longest, whose bar is highlighted. Security engineers take 205 minutes, platform and CI 180 minutes, IT administrators 45 minutes and experts 240 minutes. The aside explains the times: they are for one person on a host that is ready; add the introduction, breaks and questions; and the first Rust build takes about 25 minutes for L400-01 and about 5 minutes each for L400-02 to L400-04. A band at the bottom says that no format has been tried with a group yet, so do a dry run before you rely on the times.",
      }));
      return f;
    },
  },
];
