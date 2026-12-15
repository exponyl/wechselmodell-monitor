import test from "node:test";
import assert from "node:assert/strict";
import { assessSource, normalizeUrl } from "./relevance.mjs";
import { parseSearchHtml } from "./quellen-vorschlag.mjs";

test("Tracking-Parameter fallen aus der Vergleichsadresse", () => {
  const a = normalizeUrl("https://www.example.de/pfad/?fbclid=abc&language=cs_CZ");
  const b = normalizeUrl("https://example.de/pfad");
  assert.equal(a, b);
});

test("Themenfremde Treffer fallen weg", () => {
  const nature = assessSource({
    url: "https://www.deutschlandfunk.de/doppelt-blind-nature-anonymisiert-sein-100.html",
    title: "Doppelt blind – Nature anonymisiert sein Begutachtungsverfahren",
    text: "So soll verhindert werden, dass Vorurteile der Gutachter eine Arbeit beeinflussen.",
    status: 200,
  });
  assert.equal(nature.keep, false);
  const ad = assessSource({
    url: "https://www.degruyterbrill.com/document/doi/10.9785/mdtr-2022-760641/html",
    title: "Unzulässige Werbung für ärztliche Fernbehandlung",
    text: "40% Rabatt auf Fachbücher",
    status: 200,
  });
  assert.equal(ad.keep, false);
});

test("Quellen zum Wechselmodell bleiben, auch wenn sie es befürworten", () => {
  const guide = assessSource({
    url: "https://example.de/so-verhindern-sie-das-wechselmodell",
    title: "So verhindern Sie das Wechselmodell",
    text: "Ein Blogbeitrag über das Wechselmodell.",
    status: 200,
  });
  assert.equal(guide.keep, true);
  assert.equal(guide.kind.includes("Kritisch"), false);
  const support = assessSource({
    url: "https://www.advocado.de/ratgeber/familienrecht/umgangsrecht/wechselmodell-einklagen.html",
    title: "Wechselmodell einklagen",
    text: "Voraussetzungen für ein Wechselmodell.",
    status: 200,
  });
  assert.equal(support.keep, true);
  assert.equal(support.category, "ratgeber");
});

test("Tote Adressen ohne Archiv fallen weg, mit Archiv nicht", () => {
  const dead = assessSource({
    url: "https://example.de/wechselmodell-alt",
    title: "Wechselmodell",
    status: 404,
  });
  assert.equal(dead.keep, false);
  const archived = assessSource({
    url: "https://example.de/wechselmodell-alt",
    title: "Experten gegen Festlegung auf das Wechselmodell",
    status: 404,
    archiveUrl: "https://web.archive.org/web/20200101000000/https://example.de/wechselmodell-alt",
  });
  assert.equal(archived.keep, true);
  assert.match(archived.url, /web\.archive\.org/);
});

test("Foren und soziale Netzwerke werden nicht vorgeschlagen", () => {
  const social = assessSource({
    url: "https://www.facebook.com/example/posts/1",
    title: "Wechselmodell",
    text: "Wechselmodell Wechselmodell",
    status: 200,
  });
  assert.equal(social.keep, false);
});

test("Bundestag wird Parlament, nicht eine Warnung", () => {
  const item = assessSource({
    url: "https://www.bundestag.de/webarchiv/textarchiv/2019/kw07-pa-recht-591622",
    title: "Experten gegen Festlegung auf das Wechselmodell der Kinderbetreuung",
    text: "Der Bundestag hat das Wechselmodell beraten.",
    status: 200,
  });
  assert.equal(item.keep, true);
  assert.equal(item.category, "parlament");
});

test("Suchtreffer aus der DuckDuckGo-Seite werden gelesen", () => {
  const html = `<a class="result__a" href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.bundestag.de%2Fwechselmodell&amp;rut=1">Experten zum Wechselmodell</a>`;
  const parsed = parseSearchHtml(html);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].url, "https://www.bundestag.de/wechselmodell");
});

test("keine Bewertungsetiketten im Ergebnis", () => {
  const item = assessSource({
    url: "https://www.zeit.de/gesellschaft/familie/2017-02/wechselmodell",
    title: "Bundesgerichtshof zum Wechselmodell",
    text: "Bericht über das Wechselmodell.",
    status: 200,
  });
  assert.equal(Object.hasOwn(item, "kritisch"), false);
  assert.equal(JSON.stringify(item).includes("strafbar"), false);
});
