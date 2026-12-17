const get = id => document.getElementById(id);
const list = get("learning-posts");
const more = get("learning-more");
const reader = get("learning-reader");
const editor = get("learning-editor");
const form = get("learning-form");
const status = get("learning-status");
const token = get("learning-token");
const publish = get("learning-publish");
const saveKey = "adai-learning-post-draft";
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
const fields = ["title", "author", "summary", "body"];
const defaults = {title: "", author: "Glenn Melnichenko", summary: "", body: ""};
const posts = new Map();
let cursor = null;
let current = null;
let editing = null;

async function request(params = {}, options) {
  const url = new URL("/api/learning", location.origin);
  for (const [key, val] of Object.entries(params)) url.searchParams.set(key, val);
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The request failed.");
  return result;
}

function byline(post) {
  return post.author + " · " + date.format(new Date(post.publishedAt));
}

function paragraph(text) {
  const element = document.createElement("p");
  element.textContent = text;
  return element;
}

function content(body) {
  return window.markdown ? window.markdown(body) : paragraph(body);
}

function showPosts() {
  const entries = [...posts.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  list.replaceChildren(...entries.map(post => {
    const card = document.createElement("article");
    card.className = "tile";
    const label = document.createElement("small");
    label.textContent = byline(post);
    const title = document.createElement("h3");
    title.textContent = post.title;
    const button = document.createElement("button");
    button.textContent = "Read post";
    button.setAttribute("aria-label", "Read " + post.title);
    button.onclick = async () => {
      button.disabled = true;
      get("learning-feed-status").textContent = "";
      try {
        current = await request({ id: post.id });
        get("learning-reader-title").textContent = current.title;
        get("learning-reader-byline").textContent = byline(current);
        get("learning-reader-body").replaceChildren(content(current.body));
        reader.showModal();
      } catch (error) {
        get("learning-feed-status").textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    card.append(label, title, paragraph(post.summary), button);
    return card;
  }));
  get("learning-starter").hidden = entries.length > 0;
}

async function load(next = null) {
  more.disabled = true;
  try {
    const data = await request(next ? { cursor: next } : {});
    for (const item of data.posts) posts.set(item.id, item);
    cursor = data.cursor;
    more.hidden = !cursor;
    showPosts();
  } catch (error) {
    get("learning-feed-status").textContent = error.message;
  } finally {
    more.disabled = false;
  }
}
more.onclick = () => load(cursor);
load();

const draft = () => Object.fromEntries(fields.map(key => [key, get("learning-" + key).value]));
function showDraft() {
  const post = draft();
  const heading = document.createElement("h3");
  heading.textContent = post.title || "Untitled post";
  get("learning-preview").replaceChildren(heading, paragraph(post.author), paragraph(post.summary), content(post.body));
}
function stash() {
  showDraft();
  try { localStorage.setItem(saveKey, JSON.stringify({ ...editing, ...draft() })); } catch {}
}

function openEditor(post = null) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(saveKey)); } catch {}
  if (saved && saved.id !== (post?.id ?? null) && !confirm("Replace the saved draft with this post?")) return;
  const source = saved?.id === (post?.id ?? null) ? saved : post ?? defaults;
  editing = {
    id: post?.id ?? null,
    revision: source.revision ?? null,
    requestId: source.requestId,
  };
  for (const key of fields) get("learning-" + key).value = source[key] ?? defaults[key];
  status.textContent = "";
  showDraft();
  if (reader.open) reader.close();
  editor.showModal();
}

get("add-learning-post").onclick = () => openEditor();
get("edit-learning-post").onclick = () => { if (current) openEditor(current); };
get("close-learning-reader").onclick = () => reader.close();
get("close-learning-editor").onclick = () => { if (!publish.disabled) editor.close(); };
editor.addEventListener("cancel", event => { if (publish.disabled) event.preventDefault(); });
editor.addEventListener("close", () => { token.value = ""; });
form.addEventListener("input", event => { if (event.target !== token) stash(); });
form.onsubmit = async event => {
  event.preventDefault();
  if (!token.value) {
    status.textContent = "Enter your administrator key.";
    token.focus();
    return;
  }
  if (!confirm("Publish this post for all visitors?")) return;
  const key = token.value;
  token.value = "";
  const post = draft();
  const newId = (9999999999999 - Date.now()).toString().padStart(13, "0") + "-" + crypto.randomUUID();
  editing.requestId ??= editing.id ?? newId;
  stash();
  publish.disabled = true;
  status.textContent = "Publishing…";
  try {
    const saved = await request({ id: editing.requestId }, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({ ...post, revision: editing.revision }),
    });
    posts.set(saved.id, saved);
    showPosts();
    editing = { id: saved.id, revision: saved.revision };
    try { localStorage.removeItem(saveKey); } catch {}
    status.textContent = "Published.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    publish.disabled = false;
  }
};

for (const button of document.querySelectorAll("[data-copy-start]")) {
  button.onclick = async () => {
    const target = document.getElementById(button.dataset.copyStart);
    const feedback = button.nextElementSibling;
    try {
      await navigator.clipboard.writeText(target.textContent.trim());
      feedback.textContent = "Prompt copied.";
    } catch {
      feedback.textContent = "Select and copy the prompt above.";
    }
  };
}
