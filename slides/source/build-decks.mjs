// Builds the HTML slide decks in slides/ from the figure project in slides/source/figures and the deck definitions in
// slides/source/decks. It uses two Agent Skills: github-brand-svg-figures (export-html, which turns the detailed figures
// into infographic slides) and github-brand-html-artifacts (init-input, build and validate).
//
//   node slides/source/build-decks.mjs --work <new folder> [--deck intro,workshop] [--lang en,ja] [--scale 1.5|2] [--publish]
//
// Build and render the figures first (see slides/source/README.md). For each deck and language, the script makes an input
// folder in <work>, writes the cover and the simple slides with init-input, exports the detailed figures into it, adds
// their slides in the deck's order with the notes and the sources, and builds and validates the deck. --publish copies
// each presentation.html to slides/<deck>/<lang>/. Nothing is written outside <work> without --publish. The detailed
// figures are embedded as PNG files at --scale times their size: 1.5 (the default, used for the published decks) makes
// the four HTML files about 9 MB smaller in total than 2.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import intro from "./decks/intro.mjs";
import workshop from "./decks/workshop.mjs";
import { sourceEntry, sourceIdForName } from "./decks/sources.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const figuresDir = path.join(here, "figures");
const decks = { intro, workshop };

function parseArgs(argv) {
  const args = { deck: "intro,workshop", lang: "en,ja", scale: "1.5", publish: false, skills: path.join(os.homedir(), ".copilot", "skills") };
  const valued = new Set(["--work", "--deck", "--lang", "--scale", "--skills"]);
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (name === "--publish") args.publish = true;
    else if (valued.has(name) && argv[i + 1]) args[name.slice(2)] = argv[++i];
    else throw new Error(`Unknown or incomplete argument: ${name}`);
  }
  if (!args.work) throw new Error("Use --work <new folder>.");
  if (!["1.5", "2"].includes(args.scale)) throw new Error("--scale is 1.5 or 2.");
  return args;
}

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const readJson = file => JSON.parse(readFileSync(file, "utf8"));
const escapeHtml = text => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;");

// The author line on the cover of every deck, in English in both languages (ASCII, as the English decks require).
const author = { name: "Shinya Yanagihara", affiliation: "AI Apps & Dev Global Black Belt, Microsoft Corporation", lang: "en" };

// Japanese decks: a word joiner (U+2060) on both sides of a hyphen between ASCII letters or digits keeps dates, lab IDs
// and names such as 1.1.0-alpha on one line. English decks stay ASCII instead (see assertAscii).
const joinHyphens = text => text.replace(/(?<=[A-Za-z0-9.])-(?=[A-Za-z0-9])/gu, "\u2060-\u2060");

// English decks: the figures give their dates as YYYY-MM-DD, the format that github-brand-svg-figures requires. In the
// captions and credits that the deck shows as text, such a date breaks at its hyphens, so it is written in words
// ("Status as of December 21, 2026"), with a comma after the year when the sentence goes on.
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const datesInWords = text => text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b( (?=[a-z]))?/gu,
  (_, year, month, day, goesOn) => `${months[Number(month) - 1]} ${Number(day)}, ${year}${goesOn ? ", " : ""}`);

function assertAscii(where, text) {
  const found = text.match(/[^\u0000-\u007f]/u);
  if (found) throw new Error(`${where} has the non-ASCII character U+${found[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}; English decks must stay ASCII so that no Japanese font is embedded.`);
}

function run(script, args, { allowFailure = false } = {}) {
  try {
    return execFileSync(process.execPath, [script, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    if (allowFailure) return error.stdout ?? "";
    throw new Error(`${path.basename(script)} ${args[0] ?? ""} failed:\n${error.stdout ?? ""}${error.stderr ?? ""}`);
  }
}

function buildDeck(deck, lang, args) {
  const local = value => ({ [lang]: lang === "ja" ? joinHyphens(value) : value });
  const text = value => lang === "ja" ? joinHyphens(value) : value;
  const htmlSkill = path.join(args.skills, "github-brand-html-artifacts", "scripts");
  const figuresCli = path.join(args.skills, "github-brand-svg-figures", "scripts", "figures.mjs");
  const outLang = path.join(figuresDir, "out", lang);
  const manifest = readJson(path.join(outLang, "manifest.json"));
  const figureOf = id => {
    const item = manifest.figures.find(entry => entry.id === id);
    if (!item) throw new Error(`Figure ${id} is not built in ${lang}.`);
    return item;
  };

  const work = path.join(args.work, `${deck.folder}-${lang}`);
  const input = path.join(work, "input");
  if (existsSync(work)) throw new Error(`${work} exists; use a new --work folder.`);
  mkdirSync(path.join(input, "illustrations"), { recursive: true });

  // The cover and the simple slides, with their illustrations; the detailed figures come later through export-html.
  // The decks set no asOf: the header would show it as an ISO date, and the cover gives the dates instead.
  const usedSources = new Set();
  const illustrations = [];
  const units = new Map();
  const contents = new Map();
  for (const slide of deck.slides) {
    for (const id of slide.sourceIds) usedSources.add(id);
    if (slide.cover) {
      const link = slide.link;
      const url = typeof link.url === "string" ? link.url : link.url[lang];
      units.set("cover", { id: "cover", format: "presentation", composition: "cover", part: "main", title: local(deck.title[lang]), sourceIds: slide.sourceIds, visibility: "public", notes: local(slide.notes[lang]) });
      contents.set("cover", [...slide.paragraphs[lang].map(paragraph => `<p>${escapeHtml(text(paragraph))}</p>`), `<p><a href="${escapeHtml(url)}">${escapeHtml(text(link[lang]))}</a></p>`].join(""));
      continue;
    }
    const figure = figureOf(slide.figure);
    if (figure.style !== "simple") continue;
    const fragment = readJson(path.join(outLang, `${figure.slug}.illustration.json`));
    const svg = readFileSync(path.join(outLang, fragment.file.path));
    if (sha256(svg) !== fragment.file.sha256) throw new Error(`${fragment.file.path} differs from its fragment; build the figures again.`);
    const file = `illustrations/${figure.slug}.svg`;
    writeFileSync(path.join(input, file), svg, { flag: "wx" });
    // A simple slide shows one sources line, the illustration's: the sources of the picture and those of the slide's
    // notes. A sources line under the slide would take its height from the picture, which is drawn at its designed size.
    const sourceIds = [...new Set([...fragment.sources.map(sourceIdForName), ...slide.sourceIds])];
    for (const id of sourceIds) usedSources.add(id);
    const id = `ill-${figure.slug}`;
    illustrations.push({
      id, files: [{ path: file, sha256: sha256(svg), language: lang }],
      alt: { [lang]: fragment.alt }, caption: local(fragment.caption),
      ...(fragment.description ? { description: local(fragment.description) } : {}),
      ...(fragment.points?.length ? { points: fragment.points.map(point => local(point)) } : {}),
      decorative: false, visibility: "public", sourceIds,
    });
    const composition = { "slide-visual": "visual", "slide-artwork": "artwork" }[fragment.target];
    if (!composition) throw new Error(`${slide.figure} is drawn for ${fragment.target}, not for a slide.`);
    units.set(figure.slug, { id: figure.slug, format: "presentation", composition, part: "main", title: local(figure.title), sourceIds: [], visibility: "public", notes: local(slide.notes[lang]) });
    contents.set(figure.slug, `<div data-illustration="${id}" data-occurrence="${figure.slug}-picture"></div>`);
  }

  const draft = {
    schemaVersion: 1, id: deck.id, formats: ["presentation"], theme: "primary", languages: [lang], defaultLanguage: lang,
    audience: local(deck.audience[lang]), title: local(deck.title[lang]), visibility: "public", author,
    sources: [...usedSources].map(id => ({ ...sourceEntry(id, lang), title: local(sourceEntry(id, lang).title[lang]) })),
    facts: [], diagrams: [], images: [], illustrations, units: [...units.values()],
  };
  const draftFile = path.join(work, "draft.json");
  writeFileSync(draftFile, `${JSON.stringify(draft, null, 2)}\n`, { flag: "wx" });
  run(path.join(htmlSkill, "init-input.mjs"), ["--draft", draftFile, "--input", input]);

  // The detailed figures become infographic slides; export-html writes their PNGs and reports the registration.
  const detailed = deck.slides.filter(slide => slide.figure && figureOf(slide.figure).style !== "simple").map(slide => slide.figure);
  const exported = JSON.parse(run(figuresCli, ["export-html", "--dir", figuresDir, "--deck", input, "--only", detailed.join(","), "--scale", args.scale], { allowFailure: true }) || "{}");
  writeFileSync(path.join(work, "export-html.json"), `${JSON.stringify(exported, null, 2)}\n`);
  if (exported.status !== "passed") throw new Error(`export-html failed for ${deck.folder}-${lang}: ${JSON.stringify(exported.issues ?? exported, null, 2)}`);

  const artifact = readJson(path.join(input, "artifact.json"));
  // The captions and credits of the figure slides show in the sources dialog and in print. The Japanese decks join their
  // hyphens; the English decks write their dates in words. The transcripts stay as the figures' words.
  artifact.images = exported.images.map(image => ({
    ...image,
    caption: lang === "ja" ? local(image.caption[lang]) : { [lang]: datesInWords(image.caption[lang]) },
    credit: lang === "ja" ? local(image.credit[lang]) : { [lang]: datesInWords(image.credit[lang]) },
  }));
  const exportedUnits = new Map(exported.units.map(unit => [unit.id, unit]));
  artifact.units = deck.slides.map(slide => {
    if (slide.cover) return units.get("cover");
    const figure = figureOf(slide.figure);
    if (figure.style === "simple") return units.get(figure.slug);
    const htmlId = /^[a-z]/u.test(figure.slug) ? figure.slug : `fig-${figure.slug}`;
    const unit = exportedUnits.get(htmlId);
    if (!unit) throw new Error(`export-html did not register ${slide.figure} (${htmlId}).`);
    contents.set(htmlId, `<div data-image="${htmlId}" data-occurrence="${htmlId}"></div>`);
    return { ...unit, title: lang === "ja" ? local(unit.title[lang]) : unit.title, sourceIds: slide.sourceIds, notes: local(slide.notes[lang]) };
  });
  const content = artifact.units.map(unit => `<section data-unit="${unit.id}">${contents.get(unit.id)}</section>`).join("\n");
  if (lang === "en") {
    assertAscii(`${deck.folder}-en artifact.json`, JSON.stringify(artifact));
    assertAscii(`${deck.folder}-en content`, content);
    for (const item of illustrations) assertAscii(item.files[0].path, readFileSync(path.join(input, item.files[0].path), "utf8"));
  }
  writeFileSync(path.join(input, "artifact.json"), `${JSON.stringify(artifact, null, 2)}\n`);
  writeFileSync(path.join(input, `content.${lang}.html`), `${content}\n`, { flag: "wx" });

  const output = path.join(work, "out");
  run(path.join(htmlSkill, "build.mjs"), ["--input", input, "--output", output]);
  const validation = run(path.join(htmlSkill, "validate.mjs"), ["--input", input, "--output", output], { allowFailure: true });
  writeFileSync(path.join(work, "validate.json"), validation);
  const validationStatus = JSON.parse(validation || "{}").status;
  if (validationStatus !== "passed") throw new Error(`validate.mjs did not pass ${deck.folder}-${lang}; see ${path.join(work, "validate.json")}.`);
  const html = path.join(output, "presentation.html");
  const bytes = statSync(html).size;
  const japaneseFont = /noto-sans-jp/u.test(readFileSync(html, "utf8"));
  const result = { deck: deck.folder, lang, slides: artifact.units.length, images: artifact.images.length, illustrations: illustrations.length, scale: Number(args.scale), bytes, japaneseFont, input, html };
  if (lang === "en" && japaneseFont) throw new Error(`${html} embeds Noto Sans JP; find the non-ASCII text.`);
  if (args.publish) {
    const target = path.join(repo, "slides", deck.folder, lang, "presentation.html");
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(html, target);
    result.published = path.relative(repo, target);
  }
  return { ...result, validation: validationStatus };
}

const args = parseArgs(process.argv.slice(2));
mkdirSync(args.work, { recursive: true });
const results = [];
for (const name of args.deck.split(",")) {
  const deck = decks[name];
  if (!deck) throw new Error(`Unknown deck ${name}; use intro or workshop.`);
  for (const lang of args.lang.split(",")) results.push(buildDeck(deck, lang, args));
}
console.log(JSON.stringify(results, null, 2));
