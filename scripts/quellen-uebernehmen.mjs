import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assessSource, normalizeUrl, KIND, cleanTitle, guessCategory } from "./relevance.mjs";
import { describeCourtDecision } from "./court.mjs";
import { refineCategory } from "./model.mjs";
import { searchQuery, fetchPage } from "./quellen-vorschlag.mjs";
import { courtReady, isNeutralText, isThematicallyRelevant, nextFailCount, titleKey } from "./auto-rules.mjs";

const ROOT = process.cwd();
const MAX_NEW = 10;
const QUERIES = [
  "Wechselmodell Doppelresidenz",
  "Wechselmodell Umgang Familiengericht",
  "Umgang Familienrecht Trennung",
  "Doppelresidenz Bundesgerichtshof Beschluss",
];

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  fs.writeFileSync(path.join(ROOT, file), `${JSON.stringify(value, null, 2)}\n`);
}

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

function nextSourceId(sources, offset) {
  let max = 0;
  for (const item of sources) {
    const number = Number(String(item.id || "").replace(/\D/g, ""));
    if (number > max) max = number;
  }
  return `src-${String(max + 1 + offset).padStart(3, "0")}`;
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function isCourtUrl(url, category) {
  return category === "gericht" || /openjur\.de|bundesgerichtshof\.de|bundesverfassungsgericht\.de/.test(url);
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let index = 0;
  async function run() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await worker(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

function appendLog(lines) {
  const file = path.join(ROOT, "data/lauf-log.md");
  const header = fs.existsSync(file) ? "" : "# Laufprotokoll\n\nAbgelehnte Funde und entfernte tote Links.\n\n";
  fs.appendFileSync(file, `${header}${lines.join("\n")}\n`);
}

function appendRemoved(entries) {
  if (!entries.length) return;
  const file = path.join(ROOT, "data/removed.md");
  const block = [
    "",
    `## Automatisch entfernt am ${stamp()}`,
    "",
    ...entries.flatMap((entry) => [`- ${entry.url}`, `  - Grund: ${entry.reason}`]),
    "",
  ].join("\n");
  fs.appendFileSync(file, block);
}

export async function run({ dryRun = false } = {}) {
  const catalog = readJson("data/sources.json", { sources: [] });
  const statusFile = readJson("data/link-status.json", {});
  const removed = [];
  const rejected = [];
  const today = stamp();

  const checked = await mapPool(catalog.sources || [], 6, async (item) => {
    let status = 0;
    try {
      const page = await fetchPage(item.url);
      status = page.status;
    } catch {
      status = 0;
    }
    const prior = statusFile[item.url]?.fails || 0;
    const fails = nextFailCount(prior, status);
    return { url: item.url, status, fails };
  });

  const dead = new Set();
  for (const item of checked) {
    statusFile[item.url] = { fails: item.fails, lastStatus: item.status, lastChecked: today };
    if (item.fails >= 2) {
      dead.add(item.url);
      removed.push({ url: item.url, reason: `Zwei Läufe in Folge nicht erreichbar (zuletzt Status ${item.status}).` });
    }
  }
  catalog.sources = (catalog.sources || []).filter((item) => !dead.has(item.url));

  const knownUrls = new Set();
  const knownTitles = new Set();
  const remember = (url, title, domain) => {
    try { knownUrls.add(normalizeUrl(url)); } catch { /* ignore */ }
    knownTitles.add(titleKey(domain || domainOf(url), title));
  };
  for (const item of catalog.sources) remember(item.url, item.title, item.domain);
  if (fs.existsSync(path.join(ROOT, "data/removed.md"))) {
    const text = fs.readFileSync(path.join(ROOT, "data/removed.md"), "utf8");
    for (const match of text.matchAll(/https?:\/\/[^\s)]+/g)) {
      try { knownUrls.add(normalizeUrl(match[0])); } catch { /* ignore */ }
    }
  }

  let searchNote = "Suche ausgeführt.";
  const candidates = [];
  try {
    for (const query of QUERIES) {
      const batch = await searchQuery(query);
      candidates.push(...batch);
    }
  } catch (error) {
    searchNote = `Suche nicht erreichbar: ${error.message}`;
    rejected.push({ url: "", reason: searchNote });
  }

  const added = [];
  let modelName = null;
  for (const candidate of candidates) {
    if (added.length >= MAX_NEW) break;
    let key;
    try { key = normalizeUrl(candidate.url); } catch { rejected.push({ url: candidate.url, reason: "Keine gültige Adresse." }); continue; }
    if (knownUrls.has(key)) {
      rejected.push({ url: candidate.url, reason: "Duplikat (gleiche Adresse)." });
      continue;
    }
    let page;
    try {
      page = await fetchPage(candidate.url);
    } catch (error) {
      rejected.push({ url: candidate.url, reason: `Nicht erreichbar: ${error.message}` });
      continue;
    }
    if (!(page.status >= 200 && page.status < 300)) {
      rejected.push({ url: candidate.url, reason: `Kein Erfolgscode (Status ${page.status}).` });
      continue;
    }
    if (/sind sie ein mensch|maintenance mode|enable javascript to proceed|cookies_not_supported/i.test(`${page.text} ${page.url}`) && (page.text.length < 900 || /cookies_not_supported/.test(page.url || ""))) {
      rejected.push({ url: candidate.url, reason: "Inhalt nicht prüfbar (Sperrseite, Wartung oder Cookie-Wand)." });
      continue;
    }
    const title = cleanTitle(page.title || candidate.title);
    const domain = domainOf(page.url || candidate.url);
    if (knownTitles.has(titleKey(domain, title))) {
      rejected.push({ url: candidate.url, reason: "Duplikat (gleiche Domain und gleicher Titel)." });
      continue;
    }
    const decision = assessSource({
      url: page.url || candidate.url,
      title,
      text: page.text,
      status: page.status,
    });
    const relevant = isThematicallyRelevant(title, page.text, page.url || candidate.url);
    if (!decision.keep && !/ausreichender Bezug/.test(decision.reason || "")) {
      rejected.push({ url: candidate.url, reason: decision.reason });
      continue;
    }
    if (!decision.keep && !relevant) {
      rejected.push({ url: candidate.url, reason: "Nicht thematisch relevant (Wechselmodell, Umgang oder Familienrecht)." });
      continue;
    }
    if (!relevant && !decision.keep) {
      rejected.push({ url: candidate.url, reason: "Nicht thematisch relevant." });
      continue;
    }
    let category = KIND[decision.category] ? decision.category : guessCategory(`${domain} ${candidate.url}`, title);
    let kind = KIND[category];
    let finalTitle = title || decision.title;
    let court = null;
    if (isCourtUrl(candidate.url, category) || isCourtUrl(page.url || "", category)) {
      court = describeCourtDecision(`${title} ${page.text}`);
      if (!courtReady(court)) {
        rejected.push({ url: candidate.url, reason: court?.reason || "Gerichtsentscheidung ohne Gericht, Datum, Aktenzeichen oder neutralen Inhalt." });
        continue;
      }
      category = "gericht";
      kind = KIND.gericht;
      finalTitle = court.title;
    } else if (!KIND[category]) {
      rejected.push({ url: candidate.url, reason: "Art der Quelle nicht bestimmt." });
      continue;
    } else if (process.env.WM_NO_MODEL !== "1") {
      const refined = await refineCategory(`${finalTitle}. ${page.text.slice(0, 800)}`);
      if (refined?.category && !refined.error && KIND[refined.category]) {
        category = refined.category;
        kind = KIND[category];
        modelName = refined.model;
      }
    }
    if (!isNeutralText(`${finalTitle} ${court?.summary || ""}`)) {
      rejected.push({ url: candidate.url, reason: "Text ist nicht neutral (Wertung oder Vorwurf)." });
      continue;
    }
    const entry = {
      id: nextSourceId(catalog.sources, 0),
      title: finalTitle,
      url: page.url || candidate.url,
      originalUrl: null,
      domain,
      category,
      kind,
      date: court?.date || null,
      dateLabel: court?.dateLabel || "nicht angegeben",
      court: court?.court || null,
      aktenzeichen: court?.aktenzeichen || null,
      summary: court?.summary || null,
      fundstelle: null,
      linkNote: null,
      aiAssisted: Boolean(modelName) && !court,
      method: modelName && !court ? "embeddings" : "regeln",
      model: modelName,
      checkedAt: today,
      origin: "automatisch",
    };
    added.push(entry);
    catalog.sources.push(entry);
    remember(entry.url, entry.title, entry.domain);
  }

  const summary = `Automatische Ergänzung am ${today}: ${added.length} neu, ${rejected.length} abgelehnt, ${removed.length} entfernt. ${searchNote}`;
  const log = [
    `## ${today}`,
    "",
    summary,
    "",
    "### Abgelehnt",
    ...(rejected.length ? rejected.map((item) => `- ${item.url || "(Suche)"} — ${item.reason}`) : ["- keine"]),
    "",
    "### Entfernt",
    ...(removed.length ? removed.map((item) => `- ${item.url} — ${item.reason}`) : ["- keine"]),
    "",
  ];
  if (!dryRun) {
    writeJson("data/sources.json", catalog);
    writeJson("data/link-status.json", statusFile);
    writeJson("data/ai-status.json", {
      lastRun: new Date().toISOString(),
      added: added.length,
      rejected: rejected.length,
      removed: removed.length,
      summary,
    });
    appendRemoved(removed);
    appendLog(log);
  }
  return { added: added.length, rejected: rejected.length, removed: removed.length, summary };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  if (process.argv.includes("--no-model")) process.env.WM_NO_MODEL = "1";
  const dryRun = process.argv.includes("--dry-run");
  const result = await run({ dryRun });
  console.log(result.summary);
  console.log(`ADDED=${result.added}`);
  console.log(`REJECTED=${result.rejected}`);
  console.log(`REMOVED=${result.removed}`);
}
