// Genera assets/stats.svg, repos.svg, stack.svg y contributions.svg con datos reales de la API de GitHub.
// Sin dependencias (Node 18+). Con DEMO=1 usa una foto de datos reales (17/12/2026), sin red.
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";

const DEMO = process.env.DEMO === "1";
// PROFILE_LANG=en genera la versión en inglés (assets/en/* y README.en.md); sin definir, la versión en español.
const EN = process.env.PROFILE_LANG === "en";
const A = EN ? "assets/en/" : "assets/";
const RM = EN ? "README.en.md" : "README.md";
mkdirSync(A, { recursive: true });
const NOW = DEMO ? Date.parse("2026-12-17T23:50:00Z") : Date.now();
const T = EN
  ? { stats: ["public repos", "active repos (90 days)", "contributions (12 months)", "languages"], signals: "GitHub signals",
      contrib: (n) => `${n} CONTRIBUTIONS IN THE LAST YEAR`, less: "Less", more: "More", lastWeeks: (n) => `LAST ${n} WEEKS`, contribAria: "Contribution activity",
      repo: "Repository", upd: "updated", subL: "GITHUB + MARKDOWN, WEIGHTED BY SIZE", subE: "CODE AND TEXT FILES, NO IMAGES", nodata: "No data yet",
      stackAria: "Languages and file types", stackM: "GITHUB + MARKDOWN, BY SIZE",
      ago: (d) => (d < 1 ? "today" : d === 1 ? "1 day ago" : d < 30 ? `${d} days ago` : Math.floor(d / 30) === 1 ? "1 month ago" : `${Math.floor(d / 30)} months ago`) }
  : { stats: ["repos públicos", "repos activos (90 días)", "contribuciones (12 meses)", "lenguajes"], signals: "Señales de GitHub",
      contrib: (n) => `${n} CONTRIBUCIONES EN EL ÚLTIMO AÑO`, less: "Menos", more: "Más", lastWeeks: (n) => `ÚLTIMAS ${n} SEMANAS`, contribAria: "Actividad de contribuciones",
      repo: "Repositorio", upd: "actualizado", subL: "GITHUB + MARKDOWN, PONDERADO POR TAMAÑO", subE: "ARCHIVOS DE CÓDIGO Y TEXTO, SIN IMÁGENES", nodata: "Sin datos todavía",
      stackAria: "Lenguajes y tipos de archivo", stackM: "GITHUB + MARKDOWN, POR TAMAÑO",
      ago: (d) => (d < 1 ? "hoy" : d === 1 ? "hace 1 día" : d < 30 ? `hace ${d} días` : Math.floor(d / 30) === 1 ? "hace 1 mes" : `hace ${Math.floor(d / 30)} meses`) };
const token = process.env.GITHUB_TOKEN;
const login = process.env.GH_USER || process.env.GITHUB_REPOSITORY_OWNER || "";
if (!DEMO) {
  if (!token || !login) throw new Error("Faltan GITHUB_TOKEN o GH_USER");
  // Un usuario de GitHub solo tiene letras, números y guiones.
  if (!/^[A-Za-z0-9-]{1,39}$/.test(login)) throw new Error("GH_USER inválido");
}

const FONT = "-apple-system,Segoe UI,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const DAY = 864e5;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------- datos ----------
const query = `
query($login: String!) {
  user(login: $login) {
    contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { contributionCount date } } } }
    repositories(ownerAffiliation: OWNER, isFork: false, first: 100, privacy: PUBLIC, orderBy: {field: PUSHED_AT, direction: DESC}) {
      totalCount
      nodes {
        name description pushedAt stargazerCount isArchived
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name } } }
        repositoryTopics(first: 3) { nodes { topic { name } } }
      }
    }
  }
}`;

function demoCalendar() {
  // DEMO_CAL: JSON {"end":"AAAA-MM-DD","days":{"AAAA-MM-DD":cantidad}} con las contribuciones reales.
  const cal = process.env.DEMO_CAL ? JSON.parse(readFileSync(process.env.DEMO_CAL, "utf8")) : { end: new Date(NOW).toISOString().slice(0, 10), days: {} };
  const offs = cal.days;
  const days = [];
  for (let i = 364; i >= 0; i--) {
    const d = new Date(Date.parse(cal.end + "T12:00:00Z") - i * DAY);
    const date = d.toISOString().slice(0, 10);
    days.push({ date, contributionCount: offs[date] || 0 });
  }
  const weeks = [];
  let cur = [];
  for (const d of days) {
    if (new Date(d.date).getUTCDay() === 0 && cur.length) { weeks.push({ contributionDays: cur }); cur = []; }
    cur.push(d);
  }
  if (cur.length) weeks.push({ contributionDays: cur });
  return { totalContributions: Object.values(offs).reduce((a, b) => a + b, 0), weeks };
}

// Tipo de cada repo (rótulo chico de arriba) y subtítulo si el repo no tiene descripción en GitHub.
// Para sumar un repo nuevo: agregá una línea acá (kind: "web" | "app" | "script" | ...).
// "en" es la descripción para la versión en inglés (si falta, se usa la de GitHub).
const META = {
  "proyecto.final.web": { kind: "web", es: "Entrega para curso de diseño web sobre front-end y arquitectura inicial de datos del proyecto Materia Sur", en: "Web design course submission on front-end and initial data architecture for the Materia Sur project" },
  "proyecto.materia.sur": { kind: "web", en: "Design, history and material culture in Latin America" },
  "nova.app": { kind: "app", sub: "Ayudante universitario", en: "University teaching assistant" },
  "checklist.entregables.pm.es": { kind: "docs", en: "The checklist you need to deliver every PM document. Spanish version" },
  "ux.discovery.manufactura.es": { kind: "docs", en: "UX Discovery process applied to manufacturing business logic. Spanish version" },
  "prd.manufactura.es": { kind: "docs", en: "PRD (Product Requirements Document) applied to manufacturing considerations. Spanish version" },
  "en.checklist.deliverables.pm": { kind: "docs" },
  "en.ux.discovery.manufacture": { kind: "docs" },
  "en.prd.manufacture": { kind: "docs" },
};
// Orden fijo de las tarjetas (igual en las dos versiones): herramientas PM en inglés, herramientas PM en español (mismo orden), Materia Sur, Nova y al final proyecto.final.web. Un repo nuevo que no figure acá va al final.
const ORDER = [
  "en.checklist.deliverables.pm", "en.prd.manufacture", "en.ux.discovery.manufacture",
  "checklist.entregables.pm.es", "prd.manufactura.es", "ux.discovery.manufactura.es",
  "proyecto.materia.sur", "nova.app", "proyecto.final.web",
];

// Foto de tus repos públicos tomada el 17/12/2026 (lenguajes de GitHub + Markdown contado desde los archivos).
const SNAP = {
  "proyecto.final.web": { pushedAt: "2026-12-17T03:14:25Z", description: "Las industrias de cada país de Latinoamérica, puestas en mapa histórico, social, cultural y político.",
    gh: { HTML: 257746, CSS: 29992 }, md: 2015, exts: { md: 1, png: 1, html: 14, svg: 22, ico: 1, jpg: 24, webp: 3, css: 1 } },
  "proyecto.materia.sur": { pushedAt: "2026-12-17T03:15:29Z", description: "Diseño, historia y cultura material en América Latina",
    gh: { HTML: 602043, CSS: 83341, Python: 54705, JavaScript: 2491 }, md: 36793, exts: { html: 9, md: 3, js: 1, png: 4, ico: 1, svg: 45, jpg: 22, webp: 3, py: 1, css: 1 } },
  "nova.app": { pushedAt: "2026-12-17T03:14:53Z", description: null,
    gh: { JavaScript: 100268, CSS: 67318, HTML: 30543, Python: 6295 }, md: 34982, exts: { md: 5, js: 6, html: 18, png: 10, woff2: 4, zip: 1, css: 2, svg: 1, kml: 1, yaml: 1, py: 1 } },
  "checklist.entregables.pm.es": { pushedAt: "2026-12-17T23:37:46Z", description: "El check list necesario para tener todos los entregables como PM. Versión español", gh: {}, md: 11347, exts: { md: 6 } },
  "ux.discovery.manufactura.es": { pushedAt: "2026-12-17T23:37:09Z", description: "Proceso de UX Discovery aplicado a lógica de empresas de manufactura. Versión Español", gh: {}, md: 10405, exts: { md: 5 } },
  "prd.manufactura.es": { pushedAt: "2026-12-17T23:30:31Z", description: "PRD (Product Requirements Document) aplicado a consideraciones de manufactura. Versión en español", gh: {}, md: 16599, exts: { md: 4 } },
  "en.ux.discovery.manufacture": { pushedAt: "2026-12-17T23:27:05Z", description: "UX Discovery for Manufacture Business Processes. English version", gh: {}, md: 10063, exts: { md: 5 } },
  "en.checklist.deliverables.pm": { pushedAt: "2026-12-17T23:17:26Z", description: "The only check-list you need to be able to deliver every document as PM. English version", gh: {}, md: 10846, exts: { md: 6 } },
  "en.prd.manufacture": { pushedAt: "2026-12-17T23:15:41Z", description: "PRD (Product Requirements Document) manufacture focus with the considerations a PM needs to account for. English version", gh: {}, md: 15624, exts: { md: 4 } },
};

async function load() {
  if (DEMO) {
    const mk = (name) => ({
      name, description: SNAP[name].description, pushedAt: SNAP[name].pushedAt, stargazerCount: 0, isArchived: false,
      languages: { edges: Object.entries(SNAP[name].gh).map(([n, size]) => ({ size, node: { name: n } })) },
      repositoryTopics: { nodes: [] },
    });
    return { total: Object.keys(SNAP).length + 1, calendar: demoCalendar(), repos: Object.keys(SNAP).map(mk) };
  }
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  const u = json.data.user;
  return { total: u.repositories.totalCount, calendar: u.contributionsCollection.contributionCalendar, repos: u.repositories.nodes };
}

// Extensión -> lenguaje. GitHub no cuenta Markdown como lenguaje, por eso se calcula desde los archivos.
const EXT_LANG = {
  html: "HTML", htm: "HTML", css: "CSS", scss: "SCSS", js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", jsx: "JavaScript",
  ts: "TypeScript", tsx: "TypeScript", md: "Markdown", markdown: "Markdown", dart: "Dart", java: "Java", py: "Python", sh: "Shell", gs: "Apps Script",
};
const NON_CODE = new Set(["png", "jpg", "jpeg", "gif", "svg", "webp", "ico", "woff", "woff2", "ttf", "otf", "eot", "zip", "gz", "pdf", "mp4", "mp3"]);
const LANGCOL = { HTML: "#e34c26", CSS: "#a371f7", JavaScript: "#f1e05a", Markdown: "#58a6ff", TypeScript: "#3178c6", Dart: "#00b4ab", Java: "#b07219", Python: "#3fb950", SCSS: "#c6538c", Shell: "#89e051", "Apps Script": "#4285f4" };
const LFALL = ["#58a6ff", "#3fb950", "#d29922", "#db61a2", "#79c0ff", "#ffa657"];
const SKIP_DIR = /(^|\/)(node_modules|\.git|vendor|dist|build|\.next|coverage)\//;

async function scanRepo(name) {
  const res = await fetch(`https://api.github.com/repos/${login}/${encodeURIComponent(name)}/git/trees/HEAD?recursive=1`, {
    headers: { Authorization: `bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  });
  if (!res.ok) return null;
  const langs = {};
  const exts = {};
  for (const f of (await res.json()).tree || []) {
    if (f.type !== "blob" || SKIP_DIR.test(f.path)) continue;
    const base = f.path.split("/").pop();
    const i = base.lastIndexOf(".");
    if (i <= 0) continue;
    const ext = base.slice(i + 1).toLowerCase();
    if (!/^[a-z0-9]{1,8}$/.test(ext)) continue;
    exts[ext] = (exts[ext] || 0) + 1;
    if (EXT_LANG[ext]) langs[EXT_LANG[ext]] = (langs[EXT_LANG[ext]] || 0) + (f.size || 0);
  }
  return { langs, exts };
}

const { total, calendar, repos: all } = await load();
const repos = all.filter((r) => !r.isArchived && r.name.toLowerCase() !== login.toLowerCase());

const langBytes = {};
const extCount = {};
for (const r of repos) {
  let scan = null;
  if (DEMO) scan = { langs: SNAP[r.name].md ? { Markdown: SNAP[r.name].md } : {}, exts: SNAP[r.name].exts };
  else {
    try { scan = await scanRepo(r.name); } catch { scan = null; }
  }
  // Lenguajes: los que calcula GitHub (descarta librerías y archivos minificados) + Markdown, que GitHub no cuenta.
  const gh = Object.fromEntries(r.languages.edges.map((e) => [e.node.name, e.size]));
  if (Object.keys(gh).length) {
    r.langMap = { ...gh };
    if (scan && scan.langs.Markdown) r.langMap.Markdown = scan.langs.Markdown;
  } else r.langMap = scan ? { ...scan.langs } : {};
  for (const [k, v] of Object.entries(r.langMap)) langBytes[k] = (langBytes[k] || 0) + v;
  // Tipos de archivo: solo código y texto (sin imágenes, fuentes ni comprimidos).
  if (scan) for (const [k, v] of Object.entries(scan.exts)) if (!NON_CODE.has(k)) extCount[k] = (extCount[k] || 0) + v;
}

// ---------- helpers ----------
function ago(iso) {
  return T.ago(Math.floor((NOW - new Date(iso).getTime()) / DAY));
}
function wrap(text, width, maxLines) {
  const lines = [];
  let cur = "";
  for (const w of String(text).split(/\s+/)) {
    if ((cur + " " + w).trim().length > width) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    let last = cut[maxLines - 1];
    while (last.length > width - 1 && last.includes(" ")) last = last.slice(0, last.lastIndexOf(" "));
    cut[maxLines - 1] = last.replace(/[ ,.;:]+$/, "") + "…";
    return cut;
  }
  return lines;
}
const glow = (u, a = "#2f6feb", b = "#a371f7") =>
  `<radialGradient id="ga${u}" cx="0.2" cy="0" r="0.6"><stop offset="0" stop-color="${a}" stop-opacity="0.3"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient><radialGradient id="gb${u}" cx="0.9" cy="1" r="0.6"><stop offset="0" stop-color="${b}" stop-opacity="0.25"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient><radialGradient id="gc${u}" cx="0.5" cy="1.05" r="0.55"><stop offset="0" stop-color="#2ea043" stop-opacity="0.32"/><stop offset="1" stop-color="#2ea043" stop-opacity="0"/></radialGradient>`;
// Marco de vidrio para las versiones móviles (mismos colores, radios chicos).
const mframe = (u, w, h, inner = 0) => `
  <rect width="${w}" height="${h}" rx="12" fill="#0b0f14"/>
  <rect width="${w}" height="${h}" rx="12" fill="url(#ga${u})"/>
  <rect width="${w}" height="${h}" rx="12" fill="url(#gc${u})"/>
  <rect width="${w}" height="${h}" rx="12" fill="url(#gb${u})"/>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="11.5" fill="none" stroke="#1f4a8a"/>${inner ? `
  <rect x="${inner}" y="${inner}" width="${w - 2 * inner}" height="${h - 2 * inner}" rx="8" fill="#0d1117" fill-opacity="0.78" stroke="#1f4a8a"/>` : ""}`;
const msvg = (w, h, aria, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(aria)}">
  <style>text{font-family:${FONT}}</style>
  <defs>${glow(1)}</defs>${body}
</svg>
`;
const frame = (u, w, h) => `
    <rect width="${w}" height="${h}" rx="12" fill="#0b0f14"/>
    <rect width="${w}" height="${h}" rx="12" fill="url(#ga${u})"/>
    <rect width="${w}" height="${h}" rx="12" fill="url(#gc${u})"/>
    <rect width="${w}" height="${h}" rx="12" fill="url(#gb${u})"/>
    <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="11.5" fill="none" stroke="#1f4a8a"/>
    <rect x="28" y="28" width="${w - 56}" height="${h - 56}" rx="8" fill="#0d1117" fill-opacity="0.78" stroke="#1f4a8a"/>`;

const active = repos.filter((r) => NOW - new Date(r.pushedAt).getTime() < 90 * DAY);
const langNames = Object.keys(langBytes);

// ---------- stats.svg ----------
const stats = [
  [T.stats[0], String(total)],
  [T.stats[1], String(active.length)],
  [T.stats[2], String(calendar.totalContributions)],
  [T.stats[3], String(langNames.length)],
];
const TW = 204;
const cells = stats
  .map(([label, value], i) => `
  <g transform="translate(${24 + i * (TW + 12)},18)">
    <rect width="${TW}" height="64" rx="7" fill="#161b22" stroke="#30363d"/>
    <text x="18" y="38" font-size="22" font-weight="700" fill="#e6edf3">${esc(value)}</text>
    <text x="${18 + 14 + String(value).length * 12.5}" y="37" font-size="11.5" fill="#8b949e">${esc(label)}</text>
  </g>`)
  .join("");
writeFileSync(A + "stats.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="100" viewBox="0 0 900 100" role="img" aria-label="${T.signals}">
  <style>text{font-family:${FONT}}</style>
  <defs>${glow(1)}</defs>
  <rect width="900" height="100" rx="12" fill="#0b0f14"/>
  <rect width="900" height="100" rx="12" fill="url(#ga1)"/>
  <rect width="900" height="100" rx="12" fill="url(#gc1)"/>
  <rect width="900" height="100" rx="12" fill="url(#gb1)"/>
  <rect x="0.5" y="0.5" width="899" height="99" rx="11.5" fill="none" stroke="#1f4a8a"/>${cells}
</svg>
`);

// stats móvil (2x2)
{
  const TWm = 161, THm = 58;
  const tiles = stats.map(([label, value], i) => `
  <g transform="translate(${14 + (i % 2) * (TWm + 10)},${14 + Math.floor(i / 2) * (THm + 10)})">
    <rect width="${TWm}" height="${THm}" rx="7" fill="#161b22" stroke="#30363d"/>
    <text x="14" y="26" font-size="20" font-weight="700" fill="#e6edf3">${esc(value)}</text>
    <text x="14" y="45" font-size="10.5" fill="#8b949e">${esc(label)}</text>
  </g>`).join("");
  const Hm = 14 * 2 + THm * 2 + 10;
  writeFileSync(A + "m-stats.svg", msvg(360, Hm, T.signals, mframe(1, 360, Hm) + tiles));
}

// ---------- contributions.svg ----------
{
  const weeks = calendar.weeks;
  const counts = weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount));
  const max = Math.max(1, ...counts);
  const lvl = (c) => (c === 0 ? 0 : c <= max * 0.25 ? 1 : c <= max * 0.5 ? 2 : c <= max * 0.75 ? 3 : 4);
  const COL = ["#1b1f24", "#2a4a73", "#2f5f96", "#3b82f6", "#58a6ff"];
  const S = 12, G = 3.2;
  const gridW = weeks.length * (S + G) - G;
  const x0 = 32 + Math.max(0, (836 - gridW) / 2);
  const rects = weeks
    .map((w, wi) =>
      w.contributionDays.map((d) => {
        const row = new Date(d.date).getUTCDay();
        return `<rect x="${(x0 + wi * (S + G)).toFixed(1)}" y="${(76 + row * (S + G)).toFixed(1)}" width="${S}" height="${S}" rx="3" fill="${COL[lvl(d.contributionCount)]}"/>`;
      }).join("")
    )
    .join("");
  const H = 76 + 7 * (S + G) + 32;
  const legend = COL.map((c, i) => `<rect x="${724 + i * 18}" y="32" width="12" height="12" rx="3" fill="${c}"/>`).join("");
  writeFileSync(A + "contributions.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${H}" viewBox="0 0 900 ${H}" role="img" aria-label="${T.contribAria}">
  <style>text{font-family:${FONT}}</style>
  <defs>${glow(1, "#2f6feb", "#3fb950")}</defs>${mframe(1, 900, H)}
  <text x="32" y="44" font-size="12" font-weight="700" letter-spacing="1.6" fill="#8b949e">${T.contrib(calendar.totalContributions)}</text>
  <text x="716" y="43" text-anchor="end" font-size="13" fill="#8b949e">${T.less}</text>${legend}
  <text x="820" y="43" font-size="13" fill="#8b949e">${T.more}</text>
  ${rects}
</svg>
`);
  // versión móvil: últimas 24 semanas
  const MW = 24, MS = 10, MG = 2.8;
  const mweeks = weeks.slice(-MW);
  const mx0 = 14 + Math.max(0, (332 - (mweeks.length * (MS + MG) - MG)) / 2);
  const mrects = mweeks.map((w, wi) => w.contributionDays.map((d) => {
    const row = new Date(d.date).getUTCDay();
    return `<rect x="${(mx0 + wi * (MS + MG)).toFixed(1)}" y="${(52 + row * (MS + MG)).toFixed(1)}" width="${MS}" height="${MS}" rx="2" fill="${COL[lvl(d.contributionCount)]}"/>`;
  }).join("")).join("");
  const my = 52 + 7 * (MS + MG) + 12;
  const mleg = COL.map((c, i) => `<rect x="${252 + i * 15}" y="${my}" width="10" height="10" rx="2" fill="${c}"/>`).join("");
  const mH = my + 24;
  writeFileSync(A + "m-contributions.svg", msvg(360, mH, T.contribAria, mframe(1, 360, mH) + `
  <text x="14" y="34" font-size="9" font-weight="700" letter-spacing="1.2" fill="#8b949e">${T.contrib(calendar.totalContributions)}</text>
  ${mrects}
  <text x="14" y="${my + 9}" font-size="9.5" fill="#8b949e">${T.lastWeeks(mweeks.length)}</text>
  <text x="${246}" y="${my + 9}" text-anchor="end" font-size="9.5" fill="#8b949e">${T.less}</text>${mleg}
  <text x="${252 + 5 * 15 + 4}" y="${my + 9}" font-size="9.5" fill="#8b949e">${T.more}</text>`));
}

// ---------- una tarjeta clickeable por repo (repo-<nombre>.svg) + bloque del README ----------
{
  const rank = (n) => { const i = ORDER.indexOf(n); return i < 0 ? 999 : i; };
  const shown = repos
    .filter((r) => /^[A-Za-z0-9._-]+$/.test(r.name))
    .sort((a, b) => rank(a.name) - rank(b.name) || new Date(b.pushedAt) - new Date(a.pushedAt))
    .slice(0, 12);
  const CW = 876, CH = 184, M = 12;
  const links = [];
  for (const r of shown) {
    const isActive = NOW - new Date(r.pushedAt).getTime() < 90 * DAY;
    const name = r.name.length > 40 ? r.name.slice(0, 39) + "…" : r.name;
    const meta = META[r.name] || {};
    const kind = meta.kind || "repo";
    const subtitle = ((EN && meta.en) || (!EN && meta.es) || r.description || meta.sub || "").trim();
    const desc = subtitle ? wrap(subtitle, 98, 2) : [];
    const ranked = Object.entries(r.langMap).sort((a, b) => b[1] - a[1]);
    const sum = ranked.reduce((acc, [, v]) => acc + v, 0);
    const share = ranked.map(([n, v], k) => ({ name: n, pct: sum ? (v / sum) * 100 : 0, color: LANGCOL[n] || LFALL[k % LFALL.length] }));
    const fmt = (p) => (p < 1 ? "<1%" : `${Math.round(p)}%`);
    let tx = 20;
    const pills = share.slice(0, 3).map((l) => {
      const t = `${l.name} ${fmt(l.pct)}`;
      const w = Math.ceil(t.length * 6.9 + 34);
      const g = `<g transform="translate(${tx},118)"><rect width="${w}" height="24" rx="6" fill="#10223f" stroke="#1f4a8a"/><circle cx="13" cy="12" r="3.5" fill="${l.color}"/><text x="24" y="16" font-size="11.5" fill="#9fc4f5" font-family="${MONO}">${esc(t)}</text></g>`;
      tx += w + 8;
      return g;
    }).join("");
    const C = 2 * Math.PI * 30;
    let acc = 0;
    const arcs = share.map((l) => {
      const len = (C * l.pct) / 100;
      const seg = `<circle r="30" fill="none" stroke="${l.color}" stroke-width="7" stroke-dasharray="${Math.max(len - 1.2, 0.5).toFixed(2)} ${(C - Math.max(len - 1.2, 0.5)).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90)"/>`;
      acc += len;
      return seg;
    }).join("");
    const ring = !share.length ? "" : `<g transform="translate(${CW - 66},96)">
      <circle r="30" fill="none" stroke="#21262d" stroke-width="7"/>${arcs}
      <text y="5" text-anchor="middle" font-size="14" font-weight="700" fill="#e6edf3">${Math.round(share[0].pct)}%</text>
      <text y="48" text-anchor="middle" font-size="10" fill="#8b949e" font-family="${MONO}">${esc(share[0].name)}</text>
    </g>`;
    const foot = `${r.stargazerCount > 0 ? `★ ${r.stargazerCount}   ` : ""}${T.upd} ${ago(r.pushedAt)}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CW + 2 * M}" height="${CH + 2 * M}" viewBox="0 0 ${CW + 2 * M} ${CH + 2 * M}" role="img" aria-label="${T.repo} ${esc(r.name)}">
  <defs>${glow(1)}</defs>
  <rect width="${CW + 2 * M}" height="${CH + 2 * M}" rx="12" fill="#0b0f14"/>
  <rect width="${CW + 2 * M}" height="${CH + 2 * M}" rx="12" fill="url(#ga1)"/>
  <rect width="${CW + 2 * M}" height="${CH + 2 * M}" rx="12" fill="url(#gc1)"/>
  <rect width="${CW + 2 * M}" height="${CH + 2 * M}" rx="12" fill="url(#gb1)"/>
  <rect x="0.5" y="0.5" width="${CW + 2 * M - 1}" height="${CH + 2 * M - 1}" rx="11.5" fill="none" stroke="#1f4a8a"/>
  <g transform="translate(${M},${M})">
    <rect width="${CW}" height="${CH}" rx="8" fill="#0d1117" stroke="#1f4a8a"/>
    <line x1="0" y1="40" x2="${CW}" y2="40" stroke="#1f4a8a"/>
    <text x="20" y="26" font-size="12" fill="#8b949e" font-family="${MONO}">• ${esc(kind)}</text>
    <circle cx="${CW - 22}" cy="21" r="5" fill="${isActive ? "#2ea043" : "#6e7681"}"/>
    <text x="20" y="74" font-size="20" font-weight="700" fill="#e6edf3" font-family="${MONO}">${esc(name)}<tspan fill="#3b82f6">_</tspan></text>
    ${desc.map((l, k) => `<text x="20" y="${(desc.length > 1 ? 92 : 96) + k * 15}" font-size="12.5" fill="#8b949e" font-family="${MONO}">${esc(l)}</text>`).join("\n    ")}
    ${pills}
    <text x="20" y="168" font-size="12" fill="#8b949e" font-family="${MONO}">${esc(foot)}</text>${ring}
  </g>
</svg>
`;
    writeFileSync(`${A}repo-${r.name}.svg`, svg);
    // versión móvil (360 de ancho, una por fila)
    {
      const mC = 2 * Math.PI * 24;
      let macc = 0;
      const marcs = share.map((l) => {
        const len = (mC * l.pct) / 100;
        const seg = `<circle r="24" fill="none" stroke="${l.color}" stroke-width="6" stroke-dasharray="${Math.max(len - 1, 0.5).toFixed(2)} ${(mC - Math.max(len - 1, 0.5)).toFixed(2)}" stroke-dashoffset="${(-macc).toFixed(2)}" transform="rotate(-90)"/>`;
        macc += len;
        return seg;
      }).join("");
      const mring = !share.length ? "" : `<g transform="translate(298,62)"><circle r="24" fill="none" stroke="#21262d" stroke-width="6"/>${marcs}<text y="4" text-anchor="middle" font-size="11.5" font-weight="700" fill="#e6edf3">${Math.round(share[0].pct)}%</text></g>`;
      const mdesc = subtitle ? wrap(subtitle, 38, 4) : [];
      const mx3 = Math.max(0, mdesc.length - 2) * 13; // tercera línea de subtítulo: la tarjeta crece para que no se corte
      let mx = 14;
      const mpills = share.slice(0, 3).map((l) => {
        const t = `${l.name} ${fmt(l.pct)}`;
        const w = Math.ceil(t.length * 6.4 + 30);
        const g = `<g transform="translate(${mx.toFixed(1)},${102 + mx3})"><rect width="${w}" height="22" rx="6" fill="#10223f" stroke="#1f4a8a"/><circle cx="12" cy="11" r="3.2" fill="${l.color}"/><text x="22" y="15" font-size="10.5" fill="#9fc4f5" font-family="${MONO}">${esc(t)}</text></g>`;
        mx += w + 6;
        return g;
      }).join("");
      const mname = r.name.length > 28 ? r.name.slice(0, 27) + "…" : r.name;
      writeFileSync(`${A}m-repo-${r.name}.svg`, msvg(360, 156 + mx3, `${T.repo} ${r.name}`, mframe(1, 360, 156 + mx3) + `
  <g transform="translate(8,8)">
    <rect width="344" height="${140 + mx3}" rx="8" fill="#0d1117" fill-opacity="0.78" stroke="#1f4a8a"/>
    <line x1="0" y1="30" x2="344" y2="30" stroke="#1f4a8a"/>
    <text x="14" y="20" font-size="11" fill="#8b949e" font-family="${MONO}">• ${esc(kind)}</text>
    <circle cx="326" cy="15" r="4" fill="${isActive ? "#2ea043" : "#6e7681"}"/>
    <g transform="translate(-8,-8)">
      <text x="14" y="62" font-size="15" font-weight="700" fill="#e6edf3" font-family="${MONO}">${esc(mname)}<tspan fill="#3b82f6">_</tspan></text>
      ${mdesc.map((l, k) => `<text x="14" y="${80 + k * 13}" font-size="10.5" fill="#8b949e" font-family="${MONO}">${esc(l)}</text>`).join("\n      ")}
      ${mring}${mpills}
      <text x="14" y="${140 + mx3}" font-size="10" fill="#8b949e" font-family="${MONO}">${esc(foot)}</text>
    </g>
  </g>`));
    }
    links.push(`  <a href="https://github.com/${login || "OyarvideConsueloScript"}/${r.name}"><picture><source media="(max-width: 480px)" srcset="${A}m-repo-${r.name}.svg"><img src="${A}repo-${r.name}.svg" alt="${T.repo} ${r.name}" width="100%"/></picture></a>`);
  }
  const block = `<!-- REPOS:START -->\n<p>\n${links.join("\n")}\n</p>\n<!-- REPOS:END -->`;
  const readme = readFileSync(RM, "utf8");
  if (readme.includes("<!-- REPOS:START -->") && readme.includes("<!-- REPOS:END -->")) {
    writeFileSync(RM, readme.replace(/<!-- REPOS:START -->[\s\S]*?<!-- REPOS:END -->/, () => block));
  }
}

// ---------- stack.svg ----------
{
  const LANG_COLORS = { HTML: "#e34c26", CSS: "#a371f7", JavaScript: "#f1e05a", Markdown: "#58a6ff", TypeScript: "#3178c6", Dart: "#00b4ab", Java: "#b07219", Python: "#3fb950", SCSS: "#c6538c", Shell: "#89e051", "Apps Script": "#4285f4" };
  const EXT_COLORS = { ".html": "#e34c26", ".css": "#a371f7", ".js": "#f1e05a", ".ts": "#3178c6", ".dart": "#00b4ab", ".java": "#b07219", ".md": "#58a6ff", ".py": "#3fb950", ".json": "#8b949e", ".png": "#3fb950", ".jpg": "#3fb950", ".jpeg": "#3fb950", ".svg": "#db61a2", ".webp": "#3fb950" };
  const FALLBACK = ["#58a6ff", "#3fb950", "#d29922", "#db61a2", "#79c0ff", "#ffa657"];

  function toItems(map, colorFor, max = 6) {
    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    const sum = entries.reduce((a, [, v]) => a + v, 0) || 1;
    let list = entries.map(([name, v], i) => ({ name, pct: (v / sum) * 100, color: colorFor(name, i) }));
    if (list.length > max) {
      const rest = list.slice(max - 1);
      list = list.slice(0, max - 1);
      list.push({ name: "Otros", pct: rest.reduce((a, x) => a + x.pct, 0), color: "#6e7681" });
    }
    return list;
  }
  const pend = (names, colors) => names.map((n, i) => ({ name: n, pct: null, color: colors[n] || FALLBACK[i] }));

  const langItems = toItems(langBytes, (n, i) => LANG_COLORS[n] || FALLBACK[i % FALLBACK.length]);
  const extItems = toItems(Object.fromEntries(Object.entries(extCount).map(([k, v]) => ["." + k, v])), (n, i) => EXT_COLORS[n] || FALLBACK[i % FALLBACK.length]);
  const subL = T.subL;
  const subE = T.subE;

  function card(title, sub, cmd, items, top, uid, h) {
    const body = items.length
      ? items.map((it, k) => {
          const y = 92 + k * 40;
          const has = it.pct !== null;
          const w = has ? Math.max(6, (508 * it.pct) / 100) : 0;
          return `
    <circle cx="44" cy="${y - 5}" r="7" fill="${it.color}"/>
    <text x="64" y="${y}" font-size="16" font-weight="700" fill="#f0f6fc">${esc(it.name)}</text>
    <text x="336" y="${y}" text-anchor="end" font-size="15" font-weight="700" fill="${has ? it.color : "#6e7681"}">${has ? Math.round(it.pct) + "%" : "···"}</text>
    <rect x="360" y="${y - 10}" width="508" height="10" rx="3" fill="#2a2f36"/>${has ? `
    <rect x="360" y="${y - 10}" width="${w.toFixed(1)}" height="10" rx="3" fill="${it.color}"/>` : ""}`;
        }).join("")
      : `<text x="44" y="92" font-size="14" fill="#8b949e">${T.nodata}</text>`;
    return `
  <g transform="translate(0,${top})">${mframe(uid, 900, h)}
    <text x="32" y="44" font-size="12" font-weight="700" letter-spacing="1.6" fill="#8b949e">${esc(sub)}</text>${body}
  </g>`;
  }
  const h1 = 84 + Math.max(langItems.length, 1) * 40;
  const TH = h1;
  writeFileSync(A + "stack.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${TH}" viewBox="0 0 900 ${TH}" role="img" aria-label="${T.stackAria}">
  <style>text{font-family:${FONT}}</style>
  <defs>${glow(1)}</defs>${card("Stack", subL, "stack.scan", langItems, 0, 1, h1)}
</svg>
`);
  {
    const rowsM = langItems.map((it, k) => {
      const y = 70 + k * 44;
      const w = Math.max(6, (332 * it.pct) / 100);
      return `
  <circle cx="26" cy="${y - 4}" r="5" fill="${it.color}"/>
  <text x="38" y="${y}" font-size="13" font-weight="700" fill="#f0f6fc">${esc(it.name)}</text>
  <text x="338" y="${y}" text-anchor="end" font-size="13" font-weight="700" fill="${it.color}">${Math.round(it.pct)}%</text>
  <rect x="14" y="${y + 9}" width="332" height="7" rx="3" fill="#2a2f36"/>
  <rect x="14" y="${y + 9}" width="${w.toFixed(1)}" height="7" rx="3" fill="${it.color}"/>`;
    }).join("");
    const Hm = 70 + Math.max(langItems.length, 1) * 44 + 8;
    writeFileSync(A + "m-stack.svg", msvg(360, Hm, T.stackAria, mframe(1, 360, Hm) + `
  <text x="14" y="34" font-size="9.5" font-weight="700" letter-spacing="1.2" fill="#8b949e">${T.stackM}</text>${rowsM}`));
  }
}

console.log("SVG actualizados", DEMO ? "(foto 17/12/2026)" : `para ${login}`);
