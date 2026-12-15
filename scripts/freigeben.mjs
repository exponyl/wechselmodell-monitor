import fs from "node:fs";
import path from "node:path";
import { KIND } from "./relevance.mjs";

const root = process.cwd();
const idArg = process.argv.find((arg) => arg.startsWith("--id="));
const id = idArg?.slice("--id=".length);
if (!id) {
  console.error("Aufruf: node scripts/freigeben.mjs --id=v-...");
  process.exit(1);
}

const queuePath = path.join(root, "data/review-queue.json");
const sourcePath = path.join(root, "data/sources.json");
const queue = JSON.parse(fs.readFileSync(queuePath, "utf8"));
const catalog = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
const item = (queue.items || []).find((entry) => entry.id === id);
if (!item) {
  console.error(`Kein Vorschlag mit der Kennung ${id}.`);
  process.exit(1);
}
if (!KIND[item.category]) {
  console.error("Kategorie ist nicht erlaubt. Freigabe abgebrochen.");
  process.exit(1);
}
if ((catalog.sources || []).some((entry) => entry.url === item.url)) {
  console.error("Diese Adresse steht schon im Verzeichnis.");
  process.exit(1);
}

const next = (catalog.sources?.length || 0) + 1;
catalog.sources.push({
  id: `src-${String(next).padStart(3, "0")}`,
  title: item.title,
  url: item.url,
  domain: item.domain,
  category: item.category,
  kind: KIND[item.category],
  date: item.date || null,
  dateLabel: item.dateLabel || "nicht angegeben",
  court: item.court || null,
  aktenzeichen: item.aktenzeichen || null,
  summary: item.summary || null,
  fundstelle: item.fundstelle || null,
  linkNote: null,
  aiAssisted: true,
  method: item.method || "regeln",
  model: item.model || null,
  checkedAt: new Date().toISOString().slice(0, 10),
  origin: "freigabe",
});
queue.items = queue.items.filter((entry) => entry.id !== id);
fs.writeFileSync(sourcePath, `${JSON.stringify(catalog, null, 2)}\n`);
fs.writeFileSync(queuePath, `${JSON.stringify(queue, null, 2)}\n`);
console.log(`Freigegeben als ${catalog.sources.at(-1).id}. index.html wurde nicht verändert und kein Etikett gesetzt.`);
