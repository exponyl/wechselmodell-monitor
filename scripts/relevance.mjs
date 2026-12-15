export const KIND = {
  parlament: "Parlament und öffentliche Stelle",
  medien: "Medienbericht",
  fachliteratur: "Fachliteratur",
  verband: "Verband, Initiative oder Projekt",
  blog: "Blog oder Meinungsbeitrag",
  ratgeber: "Rechtsinformation",
  gericht: "Gerichtsentscheidung",
};

const CORE = /wechselmodell|doppelresidenz|residenzmodell|eltern-?kind-?entfremd|umgangsvereitel|umgangsboykott|parental alienation/gi;
const JUNK = /ärztliche fernbehandlung|doppelt blind|nature anonymisiert|40\s*%\s*rabatt/i;
const BLOCKED_HOSTS = [
  "facebook.com",
  "instagram.com",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "scribd.com",
  "urbia.de",
  "forum.isuv.de",
  "allein-erziehend.net",
  "trennungsfaq.com",
  "stadtlandmama.de",
  "reddit.com",
];

export function normalizeUrl(value) {
  const url = new URL(value);
  url.hash = "";
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  const drop = new Set(["fbclid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "language", "ref", "ref_src"]);
  [...url.searchParams.keys()].forEach((key) => {
    if (drop.has(key.toLowerCase())) url.searchParams.delete(key);
  });
  url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  return url.toString();
}

export function cleanTitle(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "")
    .replace(/\+?\d[\d\s/()-]{6,}\d/g, "")
    .trim()
    .slice(0, 180);
}

function hostOf(url) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

function blockedHost(host) {
  return BLOCKED_HOSTS.some((item) => host === item || host.endsWith(`.${item}`));
}

export function guessCategory(host, title = "") {
  const blob = `${host} ${title}`.toLowerCase();
  if (/bundestag|bundesregierung|bmfsfj|bmjv|bund\.de/.test(blob)) return "parlament";
  if (/openjur|bundesgerichtshof|rechtsprechung-im-internet|dejure\.org/.test(blob)) return "gericht";
  if (/spiegel\.|zeit\.de|faz\.net|welt\.de|sueddeutsche|taz\.de|focus\.de|ndr\.de|deutschlandfunk|tagesspiegel|stern\.de/.test(blob)) return "medien";
  if (/springer|degruyter|doi\.org|pubmed|jstor|nomos/.test(blob)) return "fachliteratur";
  if (/anwalt|kanzlei|rechtsanwalt|(^|\.)ra-|scheidung|\/ratgeber\/|rechtsinformation/.test(blob)) return "ratgeber";
  if (/frauenhaus|juristinnenbund|djb\.|vaeter|isuv|vamv|familienverband|doppelresidenz\.org|vaeternotruf/.test(blob)) return "verband";
  return "blog";
}

function reject(reason) {
  return { keep: false, reason, category: null, kind: null, title: "", domain: "", url: "" };
}

export function assessSource(input) {
  let url;
  try {
    url = new URL(input.url);
  } catch {
    return reject("Keine gültige Adresse.");
  }
  const host = hostOf(url);
  if (blockedHost(host)) {
    return reject("Forum, soziales Netzwerk oder Erfahrungsbericht wird nicht automatisch vorgeschlagen.");
  }
  const status = Number(input.status ?? 200);
  const dead = [0, 404, 410, 500, 502, 503].includes(status);
  if (dead && !input.archiveUrl) return reject("Nicht erreichbar und kein Archiv.");

  const title = cleanTitle(input.title || "");
  const body = String(input.text || "");
  const blob = `${title}\n${body}\n${decodeURIComponent(url.pathname)}`;
  if (JUNK.test(blob) && !CORE.test(title)) {
    return reject("Themenfremd (Werbung oder anderer Gegenstand).");
  }
  CORE.lastIndex = 0;
  const inTitle = CORE.test(`${title} ${decodeURIComponent(url.pathname)}`);
  CORE.lastIndex = 0;
  const hits = blob.match(CORE)?.length || 0;
  if (!inTitle && hits < 2) {
    return reject("Kein ausreichender Bezug zum Wechselmodell, zur Doppelresidenz, zu Entfremdung oder zu einem dokumentierten Fall.");
  }
  const plain = body.replace(/\s+/g, " ").trim();
  if (/maintenance mode|is under maintenance|sind sie ein mensch|enable javascript to proceed/i.test(plain) && plain.length < 500 && !inTitle) {
    return reject("Inhalt nicht prüfbar (Sperrseite oder Wartung).");
  }
  const category = KIND[input.category] ? input.category : guessCategory(`${host} ${url.pathname}`, title);
  return {
    keep: true,
    reason: "Titel oder Text nennt das Thema. Noch nicht redaktionell freigegeben.",
    category,
    kind: KIND[category],
    title: title || host,
    domain: host,
    url: input.archiveUrl || url.toString(),
  };
}
