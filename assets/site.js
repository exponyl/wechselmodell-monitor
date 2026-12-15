const CATEGORIES = [
  ["alle", "Alle"],
  ["parlament", "Parlament"],
  ["medien", "Medien"],
  ["fachliteratur", "Fachliteratur"],
  ["verband", "Verbände"],
  ["blog", "Blogs"],
  ["ratgeber", "Rechtsinformation"],
  ["gericht", "Gerichte"],
];

const only = document.body.dataset.only || "";
const listEl = document.querySelector("#liste");
const staticEl = document.querySelector("#statisch");
const countEl = document.querySelector("#treffer");
const searchEl = document.querySelector("#q");
const filterEl = document.querySelector("#filter");
const proposalEl = document.querySelector("#vorschlaege");
const aiEl = document.querySelector("#ki-stand");

let sources = [];
let active = only || "alle";

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function safeUrl(url) {
  try {
    const parsed = new URL(url, location.href);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  } catch {
    /* ignore */
  }
  return "";
}

function card(item, proposal) {
  const href = safeUrl(item.url);
  const date = item.dateLabel && item.dateLabel !== "nicht angegeben" ? ` · ${esc(item.dateLabel)}` : "";
  const az = item.aktenzeichen ? ` · ${esc(item.aktenzeichen)}` : "";
  const note = item.linkNote ? `<p class="linknote">${esc(item.linkNote)}</p>` : "";
  const summary = item.summary ? `<p class="summary">${esc(item.summary)}</p>` : "";
  const badge = proposal
    ? `<p class="check">Vorschlag, nicht freigegeben · ${esc(item.method === "embeddings" ? "Einordnung mit lokalem Sprachmodell" : "Einordnung mit festen Regeln")}${item.proposedAt ? ` · ${esc(item.proposedAt)}` : ""}</p>`
    : `<p class="check">${item.aiAssisted ? "KI-unterstützt, redaktionell freigegeben" : "Redaktionell geprüft, ohne automatische Bewertung"} · ${esc(item.checkedAt || "")}</p>`;
  return `<article class="card${proposal ? " proposal" : ""}" data-cat="${esc(item.category)}" data-search="${esc(`${item.title} ${item.domain} ${item.kind} ${item.dateLabel || ""} ${item.aktenzeichen || ""} ${item.court || ""} ${item.summary || ""}`.toLowerCase())}">
    <p class="kind">${esc(item.kind || "")}</p>
    <h3>${esc(item.title)}</h3>
    <p class="meta">${esc(item.domain || "")}${date}${az}</p>
    ${summary}
    ${note}
    ${badge}
    ${href ? `<p><a class="quelle" href="${esc(href)}">Zur Quelle</a></p>` : ""}
  </article>`;
}

function render() {
  const query = (searchEl?.value || "").trim().toLowerCase();
  const pool = sources.filter((item) => {
    if (only && item.category !== only) return false;
    if (active !== "alle" && item.category !== active) return false;
    if (!query) return true;
    const hay = `${item.title} ${item.domain} ${item.kind} ${item.dateLabel || ""} ${item.aktenzeichen || ""} ${item.summary || ""}`.toLowerCase();
    return hay.includes(query);
  });
  if (listEl) {
    listEl.innerHTML = pool.map((item) => card(item, false)).join("") || `<p class="note">Keine Quelle passt auf diese Suche.</p>`;
  }
  if (staticEl) staticEl.classList.add("hidden");
  if (countEl) {
    const noun = pool.length === 1 ? "Quelle" : "Quellen";
    countEl.textContent = `${pool.length} ${noun}`;
  }
}

function bindFilters() {
  if (!filterEl) return;
  filterEl.innerHTML = CATEGORIES.filter(([id]) => (only ? id === only : true))
    .map(([id, label]) => {
      const pressed = (only ? id === only : id === active) ? "true" : "false";
      return `<button type="button" data-cat="${id}" aria-pressed="${pressed}">${label}</button>`;
    })
    .join("");
  filterEl.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-cat]");
    if (!button || only) return;
    active = button.dataset.cat;
    for (const item of filterEl.querySelectorAll("button")) {
      item.setAttribute("aria-pressed", item === button ? "true" : "false");
    }
    render();
  });
}

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response.json();
}

function readStatic() {
  if (!staticEl) return [];
  return [...staticEl.querySelectorAll("[data-json]")].map((node) => JSON.parse(node.dataset.json));
}

function setupTheme() {
  const button = document.querySelector("#theme");
  if (!button) return;
  const apply = (dark) => {
    document.documentElement.toggleAttribute("data-theme", dark);
    if (dark) document.documentElement.setAttribute("data-theme", "dunkel");
    else document.documentElement.removeAttribute("data-theme");
    button.setAttribute("aria-pressed", dark ? "true" : "false");
    button.querySelector("span").textContent = dark ? "Hell" : "Dunkel";
  };
  apply(document.documentElement.getAttribute("data-theme") === "dunkel");
  button.addEventListener("click", () => {
    const dark = document.documentElement.getAttribute("data-theme") !== "dunkel";
    apply(dark);
    try {
      localStorage.setItem("wm-darstellung", dark ? "dunkel" : "hell");
    } catch {
      /* lokale Speicherung blockiert */
    }
  });
}

async function init() {
  setupTheme();
  bindFilters();
  document.querySelector("#suche")?.addEventListener("submit", (event) => event.preventDefault());
  searchEl?.addEventListener("input", render);
  try {
    const data = await loadJson("data/sources.json");
    sources = Array.isArray(data.sources) ? data.sources : [];
  } catch {
    sources = readStatic();
  }
  render();
  try {
    const status = await loadJson("data/ai-status.json");
    if (aiEl && status && status.summary) {
      aiEl.textContent = status.summary;
    }
  } catch {
    /* Stand im HTML bleibt */
  }
  if (!proposalEl) return;
  try {
    const queue = await loadJson("data/review-queue.json");
    const items = Array.isArray(queue.items) ? queue.items : [];
    if (!items.length) {
      proposalEl.innerHTML = `<h2>Vorschläge zur Prüfung</h2><p>Derzeit keine offenen Vorschläge. Neue Funde werden hier gezeigt, bevor sie jemand freigibt. Sie gehören nicht zum Verzeichnis.</p>`;
      return;
    }
    proposalEl.innerHTML = `<h2>Vorschläge zur Prüfung</h2>
      <div class="note proposal-banner"><p>Diese Einträge sind nicht freigegeben und nicht Teil des Verzeichnisses. Die Aufnahme wäre keine Bewertung. Ein Mensch entscheidet.</p></div>
      <div class="cards">${items.map((item) => card(item, true)).join("")}</div>`;
  } catch {
    proposalEl.innerHTML = "";
  }
}

init();
