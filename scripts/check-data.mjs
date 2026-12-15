import fs from "node:fs";
import path from "node:path";
import { KIND, normalizeUrl } from "./relevance.mjs";

const root = process.cwd();
const errors = [];
const fail = (message) => errors.push(message);

const catalog = JSON.parse(fs.readFileSync(path.join(root, "data/sources.json"), "utf8"));
const seen = new Set();
for (const item of catalog.sources || []) {
  for (const key of ["id", "title", "url", "domain", "category", "kind", "checkedAt"]) {
    if (!item[key]) fail(`${item.id || item.url}: Feld ${key} fehlt`);
  }
  if (!KIND[item.category] || item.kind !== KIND[item.category]) {
    fail(`${item.id}: Kategorie oder Art passt nicht`);
  }
  if ("excerpt" in item || "kritisch" in item) fail(`${item.id}: Auszug oder Etikett im Datenbestand`);
  if (item.category === "gericht") {
    for (const key of ["court", "aktenzeichen", "date", "summary"]) {
      if (!item[key]) fail(`${item.id}: Gerichtsangabe ${key} fehlt`);
    }
    if (/\.{3,}/.test(item.summary || "")) fail(`${item.id}: Kurzinhalt enthält ausgelassene Namen`);
  }
  let key;
  try { key = normalizeUrl(item.url); } catch { fail(`${item.id}: Adresse ungültig`); continue; }
  if (seen.has(key)) fail(`Doppelt: ${item.url}`);
  seen.add(key);
  if (item.originalUrl) {
    try { seen.add(normalizeUrl(item.originalUrl)); } catch { /* optional */ }
  }
}

const queue = JSON.parse(fs.readFileSync(path.join(root, "data/review-queue.json"), "utf8"));
for (const item of queue.items || []) {
  if (!KIND[item.category]) fail(`Vorschlag ${item.id}: Kategorie nicht erlaubt`);
  if (item.status !== "vorschlag") fail(`Vorschlag ${item.id}: Status ist nicht vorschlag`);
}

const htmlFiles = fs.readdirSync(root).filter((name) => name.endsWith(".html"));
const banned = [
  /fontawesome|kit\.fontawesome/i,
  /Kritisch:/,
  /strafbar als Beihilfe/,
  /rechtswidrige anwaltliche/i,
  /Illegale Beratungen/,
  /so-verhindern-sie-das-wechselmodell-II\.pdf/,
];
for (const name of [...htmlFiles, "README.md", "assets/site.js", "assets/site.css"]) {
  const text = fs.readFileSync(path.join(root, name), "utf8");
  for (const pattern of banned) {
    if (pattern.test(text)) fail(`${name} enthält ${pattern}`);
  }
}

const impressum = fs.readFileSync(path.join(root, "impressum.html"), "utf8");
const datenschutz = fs.readFileSync(path.join(root, "datenschutz.html"), "utf8");
for (const [name, text] of [["impressum.html", impressum], ["datenschutz.html", datenschutz]]) {
  if (text.includes("Betreiber setzt ein") || text.includes("Platzhalter")) fail(`${name} enthält noch einen Platzhalter`);
  if (text.includes("info@exponyl.shop")) fail(`${name} enthält die E-Mail im Klartext`);
}
for (const needle of ["Exponyl GmbH", "Jens Noack", "Geibelstr. 13", "85055 Ingolstadt", "HRB 3252", "DE 813548219", "Amtsgericht Ingolstadt", "+49 841 1380150"]) {
  if (!impressum.includes(needle)) fail(`Impressum ohne ${needle}`);
}
for (const needle of ["Exponyl GmbH", "GitHub Inc.", "88 Colin P. Kelly Jr. St", "Bayerisches Landesamt für Datenschutzaufsicht", "Promenade 18", "91522 Ansbach"]) {
  if (!datenschutz.includes(needle)) fail(`Datenschutz ohne ${needle}`);
}

if (fs.existsSync(path.join(root, ".github/workflows/update.yml"))) {
  fail("Der alte Workflow update.yml ist noch da");
}
if (fs.existsSync(path.join(root, "so-verhindern-sie-das-wechselmodell-II.pdf"))) {
  fail("Das PDF des Fachbeitrags liegt noch im Baum");
}
const oldSearch = fs.readFileSync(path.join(root, "update-search.js"), "utf8");
if (oldSearch.includes("bestimmeKritischGrund") || oldSearch.includes("index.html")) {
  fail("update-search.js kann noch die Seite überschreiben oder Etiketten setzen");
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`Daten in Ordnung: ${catalog.sources.length} Quellen, ${queue.items.length} offene Vorschläge.`);
