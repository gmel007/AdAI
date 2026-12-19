import { readFileSync, writeFileSync } from "node:fs";

const source = readFileSync("index.html", "utf8");
const routes = {
  library: ["/resources", "Resources"],
  start: ["/start-here", "Start Here"],
  "prompt-builder": ["/prompt-builder", "Prompt Builder"],
  learning: ["/learning", "What I’m Learning"],
  "church-tech": ["/church-technology", "Church Technology"],
  ethics: ["/responsible-ai", "Responsible AI"],
  about: ["/about", "About"],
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
  library: ["resources.js", "app.js"],
  "prompt-builder": ["prompt-builder.js"],
  learning: ["learning.js"],
  "": ["start-prompts.js"],
  "church-tech": ["av-budget.js", "category-sort.js"],
};
const pageDialogs = {
  library: ["reader", "admin"],
  "prompt-builder": ["prompt-admin"],
  learning: ["learning-reader", "learning-editor"],
};
const tools = {
  "edit-site": [null, "/site-preview?edit=1"],
  manage: ["library", "/resources#manage"],
  "manage-prompts": ["prompt-builder", "/prompt-builder#manage-prompts"],
  "add-learning-post": ["learning", "/learning#add-learning-post"],
};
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
function renderPage(page, title, body) {
  let html = source.slice(0, mainStart) + body + source.slice(mainEnd);
  if (title) html = html.replace(/<title>[^<]*<\/title>/, "<title>" + title + " | AdAI</title>");
  html = normalizeLinks(html, page);
  html = html.replace("</head>", metadata(page ? routes[page][0] : "/", title) + "</head>");
  html = html.replace(/<dialog\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/dialog>/g,
    (full, id) => pageDialogs[page]?.includes(id) ? full : "");
  html = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (full, src) => {
    const script = src.replace(/^\//, "").split("?")[0];
    return script === "site-editor.js" || pageScripts[page]?.includes(script) ? full : "";
  });
  html = html.replace(/<button id="([^"]+)" type="button">([^<]+)<\/button>/g, (full, id, label) => {
    if (!Object.hasOwn(tools, id) || tools[id][0] === page) return full;
    return '<a class="btn" href="' + tools[id][1] + '">' + label + "</a>";
  });
  if (page) {
    const current = routes[page][0];
    html = html.replace(/<nav>[\s\S]*?<\/nav>/, nav =>
      nav.replace(new RegExp('href="' + current + '"|href="#' + page + '"'), 'href="' + current + '" aria-current="page"'));
  }
  if (page === "library") html = html.replace('id="library">', 'id="library"><span id="count" hidden></span>');
  return html;
}

const legacy = Object.fromEntries([...destinations].filter(([, [page]]) => !["start", "ethics"].includes(page)).map(([id, [, url]]) => [id, url]));
const redirects = '<script>(()=>{const id=location.hash.slice(1);const routes=' + JSON.stringify(legacy) +
  ';if(Object.hasOwn(routes,id))location.replace(routes[id]);})();</script>';
const home = renderPage("", "", hero.replace(/<div class="stats">[\s\S]*?<\/small><\/div><\/div>/, "") + pages.get("start") + pages.get("ethics"));
writeFileSync("dist/index.html", home.replace("</head>", redirects + "</head>"));
for (const [id, body] of pages) {
  const [path, title] = routes[id];
  const heading = body.replace(/<h2(\b[^>]*)>([\s\S]*?)<\/h2>/, "<h1$1>$2</h1>");
  const html = renderPage(id, title, heading).replace(/<script type="module" src="\/site-editor\.js[^"]*"><\/script>/,
    match => match + '<script>document.addEventListener("DOMContentLoaded",()=>{const id=location.hash.slice(1);if(["manage","manage-prompts","add-learning-post"].includes(id))document.getElementById(id)?.click();});</script>');
  writeFileSync("dist" + path + ".html", html);
}

const preview = source.replace("</head>", '<meta name="robots" content="noindex"></head>')
  .replace(/<a class="brand" href="#">/, '<a class="brand" href="/">');
writeFileSync("dist/site-preview.html", preview);
