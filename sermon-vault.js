const get = id => document.getElementById(id);
const unlock = get("vault-unlock");
const password = get("vault-password");
const library = get("vault-library");
const files = get("vault-files");
const upload = get("vault-upload");
const more = get("vault-more");
const status = get("vault-status");
const items = new Map();
let credential = "";
let cursor = null;
let session = 0;

async function request(params = {}, options = {}) {
  const url = new URL("/api/sermons", location.origin);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, {
    method: "POST",
    ...options,
    headers: { Authorization: "Bearer " + credential },
  });
  if (!response.ok) throw new Error((await response.json()).error || "The request failed.");
  return response;
}

async function busy(button, action) {
  const currentSession = session;
  button.disabled = true;
  status.textContent = "";
  try { await action(currentSession); } catch (error) {
    if (currentSession === session) status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function fileSize(bytes) {
  if (!Number.isFinite(bytes)) return "File size unavailable";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 ** 2) return sizeFormat.format(bytes / 1024) + " KB";
  return sizeFormat.format(bytes / 1024 ** 2) + " MB";
}

function entryRow(item) {
  const row = document.createElement("li");
  const details = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = item.name;
  const metadata = document.createElement("div");
  metadata.className = "sermon-meta";
  const date = Date.parse(item.uploadedAt);
  const when = Number.isNaN(date) ? "Date unavailable" : dateFormat.format(date);
  const kind = item.kind === "link" ? "Link" : fileSize(item.bytes);
  metadata.textContent = [kind, item.uploader ? "Posted by " + item.uploader : "Uploader unavailable", when].join(" · ");
  details.append(title, metadata);

  const action = document.createElement("button");
  action.textContent = item.kind === "link" ? "Open link" : "Download";
  action.setAttribute("aria-label", action.textContent + " " + item.name);
  action.onclick = () => busy(action, async currentSession => {
    const response = await request({ id: item.id });
    if (item.kind === "link") {
      const { url } = await response.json();
      if (currentSession === session) location.assign(url);
      return;
    }
    const blob = await response.blob();
    if (currentSession !== session) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = item.filename || item.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  row.append(details, action);
  return row;
}

function renderEntries() {
  const groups = new Map();
  for (const item of items.values()) {
    const author = item.author || "Unknown author";
    const key = author.toLocaleLowerCase();
    if (!groups.has(key)) groups.set(key, { author, entries: [] });
    groups.get(key).entries.push(item);
  }

  const sections = [...groups.values()].sort((a, b) => a.author.localeCompare(b.author)).map(group => {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    const list = document.createElement("ul");
    heading.textContent = group.author;
    group.entries.sort((a, b) => (b.uploadedAt ?? "").localeCompare(a.uploadedAt ?? "") || a.name.localeCompare(b.name));
    list.append(...group.entries.map(entryRow));
    section.append(heading, list);
    return section;
  });
  files.replaceChildren(...sections);
}

async function load(currentSession, next = null) {
  const response = await request(next ? { cursor: next } : {});
  const result = await response.json();
  if (currentSession !== session) return;
  for (const item of result.items) items.set(item.id, item);
  renderEntries();
  cursor = result.cursor;
  more.hidden = !cursor;
  upload.hidden = !result.canUpload;
  unlock.hidden = true;
  library.hidden = false;
  if (!items.size && !cursor) status.textContent = "No sermons have been added yet.";
}

unlock.onsubmit = event => {
  event.preventDefault();
  credential = password.value;
  password.value = "";
  busy(unlock.querySelector("button"), load);
};

get("vault-lock").onclick = () => {
  session++;
  credential = "";
  cursor = null;
  items.clear();
  files.replaceChildren();
  upload.reset();
  updateEntryFields();
  upload.hidden = true;
  library.hidden = true;
  unlock.hidden = false;
  status.textContent = "";
  password.focus();
};

more.onclick = () => busy(more, currentSession => load(currentSession, cursor));

const entryKind = get("vault-kind");
const fileInput = get("vault-file");
const urlInput = get("vault-url");
const titleInput = get("vault-title");
const authorInput = get("vault-author");
const uploaderInput = get("vault-uploader");

function updateEntryFields() {
  const isLink = entryKind.value === "link";
  get("vault-file-fields").hidden = isLink;
  get("vault-link-fields").hidden = !isLink;
  fileInput.disabled = isLink;
  fileInput.required = !isLink;
  urlInput.disabled = !isLink;
  urlInput.required = isLink;
  titleInput.required = isLink;
  titleInput.placeholder = isLink ? "Title for this link" : "Uses the filename if left blank";
}

entryKind.onchange = updateEntryFields;
upload.onsubmit = event => {
  event.preventDefault();
  const kind = entryKind.value;
  const file = fileInput.files[0];
  const body = kind === "link" ? urlInput.value.trim() : file;
  if (!body) return;
  const params = {
    kind, name: titleInput.value.trim() || file?.name,
    author: authorInput.value.trim(), uploader: uploaderInput.value.trim(),
  };
  if (kind === "file") params.filename = file.name;
  busy(upload.querySelector("button"), async currentSession => {
    if (file && kind === "file" && file.size > 12 * 1024 * 1024) throw new Error("Sermon files must be 12 MB or smaller.");
    const response = await request(params, { method: "PUT", body });
    const item = await response.json();
    if (currentSession !== session) return;
    items.set(item.id, item);
    renderEntries();
    get("vault-title").value = "";
    fileInput.value = "";
    urlInput.value = "";
    status.textContent = "Sermon added. It may take a moment to appear for other visitors.";
  });
};
