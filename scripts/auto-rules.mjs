const ACCUSATION = /kritisch\s*:|strafbar|rechtswidrig|illegal|beihilfe|verleumdung|oft ohne beweise|kinderklau|manipulation von|betrug am gericht/i;

export function isNeutralText(text) {
  return !ACCUSATION.test(String(text || ""));
}

export function isThematicallyRelevant(title, text, url = "") {
  const blob = `${title} ${text} ${url}`.toLowerCase();
  if (/wechselmodell|doppelresidenz/.test(blob)) return true;
  const family = /umgang|sorgerecht|elterliche sorge/.test(blob);
  const context = /familienrecht|trennung|scheidung|familiengericht|kind/.test(blob);
  return family && context;
}

export function titleKey(domain, title) {
  return `${String(domain || "").toLowerCase()}|${String(title || "").toLowerCase().replace(/\s+/g, " ").trim()}`;
}

export function nextFailCount(previousFails, status) {
  const prior = Number(previousFails) || 0;
  if (status >= 200 && status < 300) return 0;
  if (status === 0 || status === 404 || status === 410 || status >= 500) return prior + 1;
  return prior;
}

export function courtReady(court) {
  return Boolean(court?.relevant && court.court && court.date && court.aktenzeichen && court.summary && isNeutralText(`${court.title} ${court.summary}`));
}
