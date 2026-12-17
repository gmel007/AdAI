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

function show(item) {
  if (items.has(item.id)) return;
  const row = document.createElement("li");
  const name = document.createElement("span");
  name.textContent = item.name;
  const download = document.createElement("button");
  download.textContent = "Download";
  download.setAttribute("aria-label", "Download " + item.name);
  download.onclick = () => busy(download, async currentSession => {
    const response = await request({ id: item.id });
    const blob = await response.blob();
    if (currentSession !== session) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = item.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  row.append(name, download);
  files.append(row);
  items.set(item.id, row);
}

async function load(currentSession, next = null) {
  const response = await request(next ? { cursor: next } : {});
  const result = await response.json();
  if (currentSession !== session) return;
  for (const item of result.items) show(item);
  cursor = result.cursor;
  more.hidden = !cursor;
  upload.hidden = !result.canUpload;
  unlock.hidden = true;
  library.hidden = false;
  if (!items.size && !cursor) status.textContent = "No sermons have been uploaded yet.";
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
  upload.hidden = true;
  library.hidden = true;
  unlock.hidden = false;
  status.textContent = "";
  password.focus();
};

more.onclick = () => busy(more, currentSession => load(currentSession, cursor));

upload.onsubmit = event => {
  event.preventDefault();
  const file = get("vault-file").files[0];
  if (!file) return;
  busy(upload.querySelector("button"), async currentSession => {
    if (file.size > 12 * 1024 * 1024) throw new Error("Sermon files must be 12 MB or smaller.");
    const response = await request({ name: file.name }, { method: "PUT", body: file });
    const item = await response.json();
    if (currentSession !== session) return;
    show(item);
    upload.reset();
    status.textContent = "Sermon uploaded. It may take a moment to appear for other visitors.";
  });
};
