import { readFileSync, writeFileSync } from "node:fs";

const source = readFileSync("index.html", "utf8")
  .replace('<a href="#prompt-builder">Prompt Builder</a>', '<a href="#prompt-builder">Prompt Builder</a><a href="#sermon-studio">Sermon Studio</a>')
  .replace("</main>", () => readFileSync("sermon-studio.html", "utf8") + "</main>")
  .replace("</body>", '<script src="/sermon-studio.js?v=vault1"></script></body>');
const routes = {
  "sermon-studio": ["/sermon-studio", "Sermon Studio"],
  library: ["/resources", "Resources"],
  start: ["/start-here", "Start Here"],
  "prompt-builder": ["/prompt-builder", "Prompt Builder"],
  learning: ["/learning", "What I’m Learning"],
  "church-communications": ["/church-communications", "Local Church Communications"],
  comunicaciones: ["/comunicaciones-para-iglesias", "Comunicaciones para la iglesia local"],
  "board-toolkit-es": ["/recursos-junta-de-iglesia", "Recursos para la junta de iglesia"],
  "board-toolkit": ["/church-board-toolkit", "Church Board Toolkit"],
  "church-tech": ["/church-technology", "Church Technology"],
  "compare-ai": ["/compare-ai", "Compare AI Tools"],
  ethics: ["/responsible-ai", "Responsible AI"],
  about: ["/about", "About"],
  privacy: ["/privacy", "Privacy"],
  guardrails: ["/adventist-ai-guardrails", "Adventist-specific AI guardrails"],
};
const mainStart = source.indexOf("<main>") + "<main>".length;
const mainEnd = source.indexOf("</main>", mainStart);
const main = source.slice(mainStart, mainEnd);
const sections = [...main.matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].filter(match => Object.hasOwn(routes, match[1]));
if (sections.length !== Object.keys(routes).length) throw new Error("AdAI section routes are incomplete");
const hero = main.slice(0, sections[0].index);
const pages = new Map(sections.map((match, index) => [
  match[1], main.slice(match.index, sections[index + 1]?.index ?? main.length),
]));
const destinations = new Map();
for (const [id, body] of pages) {
  for (const match of body.matchAll(/\bid="([^"]+)"/g)) {
    const anchor = match[1];
    destinations.set(anchor, [id, routes[id][0] + (id === anchor ? "" : "#" + anchor)]);
  }
}
const pageScripts = {
  "sermon-studio": ["sermon-studio.js"],
  library: ["resources.js", "app.js"],
  "prompt-builder": ["prompt-builder.js"],
  learning: ["learning.js"],
  "": ["start-prompts.js"],
  start: ["start-prompts.js"],
  "church-tech": ["av-budget.js", "category-sort.js"],
};
const pageDialogs = {
  library: ["reader"],
  learning: ["learning-reader"],
  "church-tech": ["av-plan-editor"],
};
const adminIds = new Set(["edit-site", "manage", "manage-prompts", "add-learning-post", "edit-learning-post"]);
function stripControls(html) {
  return html.replace(/<button id="([^"]+)"[^>]*>[^<]*<\/button>/g,
    (button, id) => adminIds.has(id) ? "" : button);
}
const normalizeLinks = (html, page) => html.replace(/href="#([^"]*)"/g, (full, anchor) => {
  if (!anchor) return 'href="/"';
  if (["start", "ethics"].includes(anchor)) return 'href="/#' + anchor + '"';
  const target = destinations.get(anchor);
  return target && target[0] !== page ? 'href="' + target[1] + '"' : full;
});
const origin = "https://adai.glennmelnichenko.workers.dev";
function metadata(path, title) {
  const name = title ? title + " | AdAI" : "AdAI | AI for Ministry";
  const url = origin + path;
  const image = origin + "/social-preview.png";
  return '<link rel="canonical" href="' + url + '">' +
    '<meta property="og:type" content="website"><meta property="og:title" content="' + name + '">' +
    '<meta property="og:description" content="Practical AI guides, prompts, and tools for Adventist ministry.">' +
    '<meta property="og:url" content="' + url + '"><meta property="og:image" content="' + image + '">' +
    '<meta property="og:image:alt" content="AdAI, practical AI resources for Adventist ministry.">' +
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + name + '">' +
    '<meta name="twitter:description" content="Practical AI guides, prompts, and tools for Adventist ministry.">' +
    '<meta name="twitter:image" content="' + image + '">';
}
function accessibility(html) {
  return html.replace(/<body([^>]*)>/, '<body$1><a class="skip-content" href="#main-content">Skip to content</a>')
    .replace("<main>", '<main id="main-content" tabindex="-1">')
    .replace(/(<a\b[^>]*>[^<]*?)([→↗])(<\/a>)/g, '$1<span aria-hidden="true">$2</span>$3');
}
function renderPage(page, title, body) {
  let html = source.slice(0, mainStart) + body + source.slice(mainEnd);
  if (title) html = html.replace(/<title>[^<]*<\/title>/, "<title>" + title + " | AdAI</title>");
  html = normalizeLinks(html, page);
  html = html.replace("</head>", metadata(page ? routes[page][0] : "/", title) + "</head>");
  html = html.replace(/<dialog\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/dialog>/g,
    (full, id) => pageDialogs[page]?.includes(id) ? full : "");
  html = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (full, src) => {
    const script = src.replace(/^\//, "").split("?")[0];
    return ["site-editor.js", "ad-blocks.js", "adai-clipboard.js"].includes(script) || pageScripts[page]?.includes(script) ? full : "";
  });
  html = stripControls(html);
  html = html.replace('aria-label="Site tools">', 'aria-label="Site tools"><a class="btn" href="/admin">Admin sign-in</a>');
  if (page) {
    const current = routes[page][0];
    html = html.replace(/<nav>[\s\S]*?<\/nav>/, nav =>
      nav.replace(new RegExp('href="' + current + '"|href="#' + page + '"'), 'href="' + current + '" aria-current="page"'));
  }
  if (page === "library") html = html.replace('id="library">', 'id="library"><span id="count" hidden></span>');
  html = accessibility(html);
  if (["board-toolkit-es", "comunicaciones"].includes(page)) {
    html = html.replace('<html lang="en">', '<html lang="es">')
      .replace("<header>", '<header lang="en">').replace("<footer>", '<footer lang="en">')
      .replace(">Skip to content</a>", ">Ir al contenido</a>");
  }
  return html;
}

const legacy = Object.fromEntries([...destinations].filter(([, [page]]) => !["start", "ethics"].includes(page)).map(([id, [, url]]) => [id, url]));
const redirects = '<script>(()=>{const id=location.hash.slice(1);const routes=' + JSON.stringify(legacy) +
  ';if(Object.hasOwn(routes,id))location.replace(routes[id]);})();</script>';
const homeSections = '<div id="home-blocks">' + hero.replace(/<div class="stats">[\s\S]*?<\/small><\/div><\/div>/, "") + pages.get("start") + pages.get("ethics") + "</div>";
const home = renderPage("", "", homeSections);
writeFileSync("dist/index.html", home.replace("</head>", redirects + "</head>"));
for (const [id, body] of pages) {
  const [path, title] = routes[id];
  const heading = body.replace(/<h2(\b[^>]*)>([\s\S]*?)<\/h2>/, "<h1$1>$2</h1>");
  writeFileSync("dist" + path + ".html", renderPage(id, title, heading));
}

const admin = accessibility(normalizeLinks(source.replace(/<button id="(?:edit-site|manage|manage-prompts|add-learning-post)"[^>]*>[^<]*<\/button>/g, ""), "")
  .replace("</head>", '<meta name="robots" content="noindex"><link rel="stylesheet" href="/admin-workspace.css"></head>')
  .replace(/<title>[^<]*<\/title>/, "<title>AdAI administration</title>")
  .replace("<body>", '<body class="adai-admin-workspace">')
  .replace("<main>", '<main><section class="admin-command"><div class="wrap"><h1>AdAI administration</h1><div class="admin-tools"><button id="edit-site" type="button">Edit site</button><button id="add-learning-post" type="button">Write a post</button><button id="manage" type="button">Manage resources</button><button id="manage-prompts" type="button">Manage prompts</button><a class="btn" href="/admin?view=vault">Manage sermon vault</a><a class="btn" href="/">View public site</a></div></div></section>')
  .replace('src="resources.js"', 'src="/resources.js"').replace('src="app.js"', 'src="/app.js"'));

const excluded = new Set(["admin", "site-editor", "prompt-admin", "learning-editor"]);
const previewSource = source.slice(0, mainStart) + homeSections +
  [...pages].filter(([id]) => !["start", "ethics"].includes(id)).map(([, body]) => body).join("") + source.slice(mainEnd);
const preview = stripControls(previewSource).replace("</head>", '<meta name="robots" content="noindex"></head>')
  .replace(/<dialog\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/dialog>/g,
    (dialog, id) => excluded.has(id) ? "" : dialog)
  .replace(/<a class="brand" href="#">/, '<a class="brand" href="/">');
writeFileSync("dist/site-preview.html", accessibility(preview));

const missingPage = renderPage("", "Page not found", '<section><div class="wrap"><h1>Page not found</h1><p>This page may have moved. Try one of these places on AdAI.</p><p><a class="btn primary" href="/">Go to the AdAI homepage</a> <a class="btn" href="/resources">Browse the resource library</a> <a class="btn" href="/prompt-builder">Open the Prompt Builder</a></p></div></section>');
writeFileSync("dist/404.html", missingPage.replace("</head>", '<meta name="robots" content="noindex"></head>'));

const vault = readFileSync("sermon-vault.html", "utf8");
const publicVault = vault.replace("Vault code or administrator key", "Vault code")
  .replace(/<form id="vault-upload"[\s\S]*?<\/form>/, "")
  .replace(/<dialog id="vault-(?:edit|delete)-dialog"[\s\S]*?<\/dialog>/g, "");
writeFileSync("dist/sermon-vault.html", publicVault);
writeFileSync("admin-pages.generated.js", "export const adminPage = " + JSON.stringify(admin) +
  ";\nexport const adminVault = " + JSON.stringify(vault.replace("</head>", '<link rel="stylesheet" href="/admin-workspace.css"></head>').replace("<body>", '<body class="adai-admin-workspace">')) + ";\n");
