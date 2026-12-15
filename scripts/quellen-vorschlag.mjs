import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assessSource, normalizeUrl, KIND } from "./relevance.mjs";
import { describeCourtDecision } from "./court.mjs";
import { refineCategory } from "./model.mjs";

const ROOT = process.cwd();
const QUERIES = [
  "Wechselmodell Doppelresidenz",
  "Wechselmodell Umgang Familiengericht",
  "Eltern-Kind-Entfremdung Umgang Trennung",
  "Doppelresidenz Bundesgerichtshof Beschluss",
];

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
  } catch {
    return fallback;
  }
}

function knownUrls() {
  const known = new Set();
  const add = (url) => {
    if (!url) return;
    try { known.add(normalizeUrl(url)); } catch { /* ungültige Altadresse */ }
  };
  for (const item of readJson("data/sources.json", { sources: [] }).sources || []) {
    add(item.url);
    add(item.originalUrl);
  }
  for (const item of readJson("data/review-queue.json", { items: [] }).items || []) add(item.url);
  const removed = fs.existsSync("data/removed.md") ? fs.readFileSync("data/removed.md", "utf8") : "";
  for (const match of removed.matchAll(/https?:\/\/[^\s)]+/g)) add(match[0]);
  if (fs.existsSync("bekannte_urls.json")) {
    for (const url of JSON.parse(fs.readFileSync("bekannte_urls.json", "utf8"))) add(url);
  }
  return known;
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseSearchHtml(html) {
  const found = [];
  const re = /<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = re.exec(html))) {
    const raw = match[1].replaceAll("&amp;", "&");
    let link = raw;
    try {
      const parsed = new URL(raw, "https://duckduckgo.com");
      if (parsed.searchParams.get("uddg")) link = parsed.searchParams.get("uddg");
    } catch {
      continue;
    }
    if (!/^https?:\/\//i.test(link)) continue;
    if (/duckduckgo\.com/i.test(link)) continue;
    const title = stripHtml(match[2]);
    if (!title || title.length < 8) continue;
    found.push({ url: link, title });
  }
  const unique = [];
  const seen = new Set();
  for (const item of found) {
    let key;
    try { key = normalizeUrl(item.url); } catch { continue; }
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

export async function searchQuery(query) {
  const response = await fetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "Wechselmodell-Monitor/2 (Quellenpruefung)",
      accept: "text/html",
    },
    body: new URLSearchParams({ q: query, kl: "de-de" }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Suche antwortet mit ${response.status}`);
  return parseSearchHtml(await response.text()).slice(0, 6);
}

export async function fetchPage(url) {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": "Mozilla/5.0 (compatible; Wechselmodell-Monitor/2; +https://github.com/exponyl/wechselmodell-monitor)", accept: "text/html,application/pdf" },
    signal: AbortSignal.timeout(15000),
  });
  const bytes = new Uint8Array(await response.arrayBuffer());
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 120000));
  const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {
    status: response.status,
    title: titleMatch ? stripHtml(titleMatch[1]) : "",
    text: stripHtml(text).slice(0, 5000),
    url: response.url || url,
  };
}

async function archiveFor(url) {
  const api = `https://archive.org/wayback/available?url=${encodeURIComponent(url)}`;
  const response = await fetch(api, { signal: AbortSignal.timeout(20000), headers: { "user-agent": "Wechselmodell-Monitor/2" } });
  if (!response.ok) return null;
  const data = await response.json();
  const snap = data?.archived_snapshots?.closest;
  if (!snap?.available || !snap.url) return null;
  return snap.url.startsWith("http://") ? `https://${snap.url.slice(7)}` : snap.url;
}

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

export async function propose({ dryRun = false, fixture = null } = {}) {
  const known = knownUrls();
  const candidates = [];
  let searchNote = "Suche ausgeführt.";
  try {
    const batches = fixture
      ? [fixture]
      : await Promise.all(QUERIES.map(async (query, index) => {
        await new Promise((resolve) => setTimeout(resolve, index * 400));
        return searchQuery(query);
      }));
    for (const batch of batches) candidates.push(...batch);
  } catch (error) {
    searchNote = `Suche nicht erreichbar: ${error.message}`;
    if (!fixture) return { proposed: [], note: searchNote, status: null };
  }

  const fresh = [];
  for (const item of candidates) {
    let key;
    try { key = normalizeUrl(item.url); } catch { continue; }
    if (known.has(key)) continue;
    known.add(key);
    fresh.push(item);
    if (fresh.length >= 8) break;
  }

  const accepted = [];
  let modelName = null;
  let method = "regeln";
  for (const item of fresh) {
    if (accepted.length >= 5) break;
    let page = { status: 0, title: item.title, text: "", url: item.url };
    try {
      page = await fetchPage(item.url);
    } catch {
      page = { status: 0, title: item.title, text: "", url: item.url };
    }
    let archiveUrl = null;
    if ([0, 404, 410, 500, 502, 503].includes(page.status)) {
      try { archiveUrl = await archiveFor(item.url); } catch { archiveUrl = null; }
    }
    const decision = assessSource({
      url: item.url,
      title: page.title || item.title,
      text: page.text,
      status: page.status,
      archiveUrl,
    });
    if (!decision.keep) continue;
    const court = /openjur\.de|bundesgerichtshof|bundesverfassungsgericht/.test(`${decision.domain} ${item.url}`)
      || decision.category === "gericht"
      ? describeCourtDecision(`${page.title || ""} ${page.text || ""}`)
      : null;
    if (court && !court.relevant) continue;
    if (court?.relevant) {
      decision.category = "gericht";
      decision.kind = KIND.gericht;
      decision.title = court.title;
    }
    const refined = court?.relevant ? null : await refineCategory(`${decision.title}. ${page.text.slice(0, 1200)}`);
    if (refined?.category && !refined.error) {
      decision.category = refined.category;
      decision.kind = KIND[refined.category];
      method = "embeddings";
      modelName = refined.model;
    }
    accepted.push({
      id: `v-${stamp().replaceAll("-", "")}-${accepted.length + 1}`,
      title: decision.title,
      url: decision.url,
      domain: decision.domain,
      category: decision.category,
      kind: decision.kind,
      date: court?.date || null,
      dateLabel: court?.dateLabel || "nicht angegeben",
      court: court?.court || null,
      aktenzeichen: court?.aktenzeichen || null,
      summary: court?.summary || null,
      aiAssisted: true,
      method: refined?.category && !refined.error ? "embeddings" : "regeln",
      model: modelName,
      proposedAt: stamp(),
      status: "vorschlag",
      reason: decision.reason,
    });
  }

  const queue = readJson("data/review-queue.json", { items: [] });
  queue.items = [...(queue.items || []), ...accepted];
  const status = {
    lastRun: new Date().toISOString(),
    proposed: accepted.length,
    method: accepted.length ? method : null,
    model: modelName,
    summary: accepted.length
      ? `Prüflauf am ${stamp()}: ${accepted.length} Vorschlag/Vorschläge, noch nicht freigegeben. Einordnung: ${method === "embeddings" ? "lokales Sprachmodell und Regeln" : "feste Regeln"}. ${searchNote}`
      : `Prüflauf am ${stamp()} ohne neue Vorschläge. ${searchNote}`,
  };
  if (!dryRun && accepted.length) {
    fs.writeFileSync(path.join(ROOT, "data/review-queue.json"), `${JSON.stringify(queue, null, 2)}\n`);
    fs.writeFileSync(path.join(ROOT, "data/ai-status.json"), `${JSON.stringify(status, null, 2)}\n`);
  }
  return { proposed: accepted, note: searchNote, status };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  const dryRun = process.argv.includes("--dry-run");
  const fixtureArg = process.argv.find((arg) => arg.startsWith("--fixture="));
  const fixture = fixtureArg ? JSON.parse(fs.readFileSync(fixtureArg.slice("--fixture=".length), "utf8")) : null;
  if (process.argv.includes("--no-model")) process.env.WM_NO_MODEL = "1";
  const result = await propose({ dryRun, fixture });
  console.log(result.note);
  for (const item of result.proposed) {
    console.log(`- ${item.category}: ${item.title} <${item.url}>`);
  }
  console.log(`PROPOSED=${result.proposed.length}`);
}
