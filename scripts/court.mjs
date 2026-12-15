const HEADING = /((?:Bundesverfassungsgericht|BVerfG|Bundesgerichtshof|BGH|Brandenburgisches Oberlandesgericht|Brandenburgisches OLG|Kammergericht|Oberlandesgericht|Amtsgericht|OLG|KG|AG)(?:\s+[A-ZÄÖÜa-zäöüß][\wäöüÄÖÜß.\-]*){0,6}),\s*(?:Endbeschluss|Hinweisbeschluss|Beschluss|Urteil)\s+vom\s+(\d{2})\.(\d{2})\.(\d{4})\s*[-–]\s*((?:\d+\s+)?(?:[IVX]+\s+)?[A-Za-z]{1,8}\s+\d+\/\d+)/;

const TOPIC = /wechselmodell|doppelresidenz|umgang|elterliche[nrs]* sorge|sorgerecht|aufenthaltsbestimm/i;

export function parseCourtHeading(text) {
  const compact = String(text || "").replace(/\s+/g, " ");
  const match = compact.match(HEADING);
  if (!match) return null;
  const [, court, day, month, year, file] = match;
  const aktenzeichen = file.replace(/\s+/g, " ").trim();
  return {
    court: court.trim(),
    date: `${year}-${month}-${day}`,
    dateLabel: `${Number(day)}.${Number(month)}.${year}`,
    aktenzeichen,
    kindOfDecision: compact.slice(match.index, match.index + 80).includes("Urteil") ? "Urteil" : "Beschluss",
  };
}

function redact(value) {
  return String(value || "")
    .replace(/\b[A-ZÄÖÜ][A-Za-zäöüÄÖÜß]?\.{2,}/g, "")
    .replace(/\bgeb\. am [^,.]{0,40}/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.])/g, "$1")
    .trim();
}

function sentences(value) {
  return redact(value)
    .split(/(?<=[.!])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 40);
}

export function describeCourtDecision(text) {
  const compact = String(text || "").replace(/\s+/g, " ").trim();
  const heading = parseCourtHeading(compact);
  if (!heading) return { relevant: false, reason: "Gericht, Datum oder Aktenzeichen nicht lesbar." };
  if (!TOPIC.test(compact)) return { relevant: false, reason: "Nicht zu Wechselmodell, Umgang oder Sorge." };

  const tenorAt = compact.search(/\bTenor\b/);
  const before = tenorAt > 0 ? compact.slice(0, tenorAt) : compact.slice(0, 1800);
  const lead = sentences(before).filter((part) => TOPIC.test(part));
  const after = tenorAt > 0 ? compact.slice(tenorAt, tenorAt + 700) : "";
  const holding = sentences(after).filter((part) => TOPIC.test(part) && !/gerichtskosten|verfahrenswert|rechtsbeschwerde wird/i.test(part));
  const picked = [...lead.slice(-1), ...holding.slice(0, 1)].filter(Boolean).slice(0, 2);
  let summary = picked.join(" ");
  if (!summary) {
    summary = `Der ${heading.kindOfDecision} betrifft Umgang oder elterliche Sorge. Einzelheiten stehen in der verlinkten Entscheidung.`;
  }
  if (/kindesunterhalt/i.test(compact.slice(0, 1200)) && (compact.match(/wechselmodell/gi) || []).length < 2 && !/umgang|sorge/i.test(summary)) {
    return { relevant: false, reason: "Entscheidung zum Kindesunterhalt, nicht zu Wechselmodell, Umgang oder Sorge." };
  }
  summary = summary.slice(0, 500);
  return {
    relevant: true,
    ...heading,
    title: `${heading.court}, ${heading.kindOfDecision} vom ${heading.dateLabel} – ${heading.aktenzeichen}`,
    summary,
  };
}
