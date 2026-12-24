const get = id => document.getElementById(id);
const unlock = get("vault-unlock");
const password = get("vault-password");
const library = get("vault-library");
const files = get("vault-files");
const upload = get("vault-upload");
const more = get("vault-more");
const status = get("vault-status");
const items = new Map();
const filters = get("vault-filters");
const search = get("vault-search");
const authorFilter = get("vault-filter-author");
const tagFilter = get("vault-filter-tag");
const bookFilter = get("vault-filter-book");
const results = get("vault-results");
let credential = "";
let cursor = null;
let session = 0;
let canManage = false;
const deletedEntries = new Set();
const deleteDialog = get("vault-delete-dialog");
const deleteForm = get("vault-delete-form");
const deleteInput = get("vault-delete-confirmation");
const deleteSubmit = get("vault-delete-submit");
const deleteCancel = get("vault-delete-cancel");
const deleteError = get("vault-delete-error");
let selectedForDeletion;

async function request(params = {}, options = {}) {
  const url = new URL(upload ? "/admin?api=sermons" : "/api/sermons", location.origin);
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
  if (item.parentId) {
    const relation = document.createElement("div");
    relation.className = "sermon-meta";
    relation.textContent = "Resources for " + (items.get(item.parentId)?.name || "an original sermon");
    details.append(relation);
  }
  if (item.scripture) {
    const reference = document.createElement("div");
    reference.textContent = item.scripture;
    details.append(reference);
  }
  if (item.tags?.length) {
    const tags = document.createElement("div");
    tags.className = "sermon-tags";
    for (const tag of item.tags) {
      const chip = document.createElement("span");
      chip.textContent = tag;
      tags.append(chip);
    }
    details.append(tags);
  }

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
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(action);
  if (canManage) {
    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.setAttribute("aria-label", "Edit " + item.name);
    edit.onclick = () => openEditDialog(item);
    actions.append(edit);
    const remove = document.createElement("button");
    remove.className = "vault-delete";
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", "Delete " + item.name);
    remove.onclick = () => openDeleteDialog(item);
    actions.append(remove);
  }
  row.append(details, actions);
  return row;
}

function searchKey(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

function sermonAuthor(item) {
  return item.author || "Unknown author";
}

function parsePassage(text) {
  const match = searchKey(text).trim().replace(/\s+/g, " ").match(/^((?:[1-3] ?)?[a-z]+(?: [a-z]+)*)\s+(\d+)(?:\s*:\s*(\d+))?(?:\s*[-–—]\s*(?:(\d+)\s*:\s*)?(\d+))?$/);
  if (!match) return null;
  const [, book, chapter, verse, endChapter, end] = match;
  return {
    book: book.replace(/\s/g, ""),
    bookName: book,
    start: [+chapter, +(verse ?? 0)],
    end: [+(endChapter ?? (!verse && end ? end : chapter)), verse ? +(end ?? verse) : Infinity],
  };
}

function scriptureBooks(scripture = "") {
  return scripture.split(/[;,]/).flatMap(reference => {
    const text = searchKey(reference).trim().replace(/\s+/g, " ");
    const book = parsePassage(text)?.bookName ??
      text.match(/^(?:[1-3] ?)?[a-z]+(?: [a-z]+)*$/)?.[0];
    if (!book) return [];
    return [book.replace(/^([1-3])\s*/, "$1 ").replace(/\b[a-z]/g, ch => ch.toUpperCase())];
  });
}

function matchesPassage(scripture, query) {
  const order = (a, b) => a[0] - b[0] || a[1] - b[1];
  return scripture.split(/[;,]/).some(reference => {
    const range = parsePassage(reference);
    return range && range.book === query.book &&
      order(range.start, query.end) <= 0 && order(query.start, range.end) <= 0;
  });
}

function matchesFilters(item, words, author, tag, passage) {
  const itemAuthor = searchKey(sermonAuthor(item));
  const tags = (item.tags ?? []).map(searchKey);
  const searchable = [searchKey(item.name), itemAuthor, ...tags].join(" ");
  return (!author || author === itemAuthor) && (!tag || tags.includes(tag)) &&
    (words.every(word => searchable.includes(word)) ||
      (passage ? matchesPassage(item.scripture ?? "", passage) :
        words.every(word => (searchable + " " + searchKey(item.scripture ?? "")).includes(word))));
}

function fillFilter(select, defaultLabel, values) {
  const selected = select.value;
  const options = new Map(values.map(value => [searchKey(value), value]));
  select.replaceChildren(new Option(defaultLabel, ""),
    ...[...options].sort((a, b) => a[1].localeCompare(b[1])).map(([key, label]) => new Option(label, key)));
  select.value = options.has(selected) ? selected : "";
}

function refreshFilterOptions() {
  const entries = [...items.values()];
  fillFilter(authorFilter, "All authors", entries.map(sermonAuthor));
  fillFilter(tagFilter, "All tags", entries.flatMap(item => item.tags ?? []));
  fillFilter(bookFilter, "All books", entries.flatMap(item => scriptureBooks(item.scripture)));
}

function renderEntries(updateOptions = true) {
  if (updateOptions) refreshFilterOptions();
  const words = searchKey(search.value).trim().split(/\s+/).filter(Boolean);
  const passage = parsePassage(search.value);
  const visible = [...items.values()].filter(item =>
    matchesFilters(item, words, authorFilter.value, tagFilter.value, passage) &&
    (!bookFilter.value || scriptureBooks(item.scripture).some(book => searchKey(book) === bookFilter.value)));
  const groups = new Map();
  for (const item of visible) {
    const author = sermonAuthor(items.get(item.parentId) || item);
    const key = searchKey(author);
    if (!groups.has(key)) groups.set(key, { author, entries: [] });
    groups.get(key).entries.push(item);
  }

  const sections = [...groups.values()].sort((a, b) => a.author.localeCompare(b.author)).map(group => {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    const list = document.createElement("ul");
    heading.textContent = group.author;
    group.entries.sort((a, b) => (b.uploadedAt ?? "").localeCompare(a.uploadedAt ?? "") || a.name.localeCompare(b.name));
    const children = new Map();
    const ids = new Set(group.entries.map(item => item.id));
    for (const item of group.entries) {
      if (!ids.has(item.parentId)) continue;
      if (!children.has(item.parentId)) children.set(item.parentId, []);
      children.get(item.parentId).push(item);
    }
    for (const item of group.entries) {
      if (ids.has(item.parentId)) continue;
      const row = entryRow(item);
      const attachments = children.get(item.id);
      if (attachments?.length) {
        const nested = document.createElement("ul");
        nested.setAttribute("aria-label", "Resources for " + item.name);
        row.style.flexWrap = "wrap";
        nested.style.flexBasis = "100%";
        nested.style.width = "100%";
        nested.append(...attachments.map(entryRow));
        row.append(nested);
      }
      list.append(row);
    }
    section.append(heading, list);
    return section;
  });
  files.replaceChildren(...sections);
  if (cursor) {
    results.textContent = visible.length + " matches so far. " + (more.hidden ? "More sermons are loading." : "Some sermons could not be loaded.");
  } else if (!items.size) {
    results.textContent = "No sermons have been added yet.";
  } else if (!visible.length) {
    results.textContent = "No sermons match your search and filters.";
  } else {
    results.textContent = visible.length + (visible.length === 1 ? " sermon shown" : " sermons shown") + " of " + items.size + ".";
  }
}

filters.addEventListener("submit", event => event.preventDefault());
search.addEventListener("input", () => renderEntries(false));
authorFilter.addEventListener("change", () => renderEntries(false));
tagFilter.addEventListener("change", () => renderEntries(false));
bookFilter.addEventListener("change", () => renderEntries(false));
function clearFilters() {
  search.value = authorFilter.value = tagFilter.value = bookFilter.value = "";
}
filters.addEventListener("reset", event => {
  event.preventDefault();
  clearFilters();
  renderEntries(false);
});

async function load(currentSession, next = null) {
  more.hidden = true;
  try {
    do {
      const response = await request(next ? { cursor: next } : {});
      const result = await response.json();
      if (currentSession !== session) return;
      canManage = Boolean(upload) && result.canUpload;
      for (const item of result.items) {
        if (!deletedEntries.has(item.id) && !items.has(item.id)) items.set(item.id, item);
      }
      cursor = result.cursor;
      if (upload) upload.hidden = !canManage;
      unlock.hidden = true;
      library.hidden = false;
      renderEntries();
      if (cursor && cursor === next) throw new Error("Could not load all sermons.");
      next = cursor;
    } while (next);
  } catch (error) {
    if (currentSession === session && cursor) {
      more.hidden = false;
      results.textContent = "Some sermons could not be loaded. Search and filters apply to the entries shown.";
    }
    throw error;
  }
}

unlock.onsubmit = event => {
  event.preventDefault();
  credential = password.value;
  password.value = "";
  busy(unlock.querySelector("button"), load);
};

get("vault-lock").onclick = () => {
  session++;
  canManage = false;
  deletedEntries.clear();
  credential = "";
  cursor = null;
  items.clear();
  clearFilters();
  results.textContent = "";
  files.replaceChildren();
  upload?.reset();
  if (upload) updateEntryFields();
  if (upload) upload.hidden = true;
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

if (entryKind) entryKind.onchange = updateEntryFields;
if (upload) upload.onsubmit = event => {
  event.preventDefault();
  const kind = entryKind.value;
  const file = fileInput.files[0];
  const body = kind === "link" ? urlInput.value.trim() : file;
  if (!body) return;
  const params = {
    kind, name: titleInput.value.trim() || file?.name,
    author: authorInput.value.trim(), uploader: uploaderInput.value.trim(), tags: get("vault-tags").value, scripture: get("vault-scripture").value,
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
    get("vault-tags").value = "";
    get("vault-scripture").value = "";
    fileInput.value = "";
    urlInput.value = "";
    status.textContent = "Sermon added. It may take a moment to appear for other visitors.";
  });
};

function openDeleteDialog(item) {
  selectedForDeletion = item;
  get("vault-delete-title").textContent = item.name;
  deleteForm.reset();
  deleteError.textContent = "";
  deleteSubmit.disabled = true;
  deleteDialog.showModal();
  deleteInput.focus();
}

if (deleteInput) deleteInput.oninput = () => {
  deleteSubmit.disabled = deleteInput.value !== "delete";
};
if (deleteCancel) deleteCancel.onclick = () => deleteDialog.close();
deleteDialog?.addEventListener("cancel", event => {
  if (deleteCancel.disabled) event.preventDefault();
});

if (deleteForm) deleteForm.onsubmit = async event => {
  event.preventDefault();
  if (!selectedForDeletion || deleteInput.value !== "delete" || deleteCancel.disabled) return;
  const item = selectedForDeletion;
  deleteSubmit.disabled = deleteCancel.disabled = deleteInput.disabled = true;
  deleteError.textContent = "";
  try {
    await request({ id: item.id, confirmation: deleteInput.value }, { method: "DELETE" });
    deletedEntries.add(item.id);
    items.delete(item.id);
    deleteDialog.close();
    renderEntries();
    get("vault-lock").focus();
    status.textContent = "Deleted “" + item.name + "”.";
  } catch (error) {
    deleteError.textContent = error.message;
  } finally {
    deleteInput.disabled = deleteCancel.disabled = false;
    deleteSubmit.disabled = deleteInput.value !== "delete";
  }
};

const editDialog = get("vault-edit-dialog");
const editForm = get("vault-edit-form");
const editTitle = get("vault-edit-title");
const editAuthor = get("vault-edit-author");
const editTags = get("vault-edit-tags");
const editURL = get("vault-edit-url");
const editSave = get("vault-edit-save");
const editCancel = get("vault-edit-cancel");
const editError = get("vault-edit-error");
let editing;

async function openEditDialog(item) {
  editing = item;
  editTitle.value = item.name;
  editAuthor.value = item.author ?? "";
  get("vault-edit-scripture").value = item.scripture ?? "";
  editTags.value = (item.tags ?? []).join(", ");
  editURL.value = "";
  const isLink = item.kind === "link";
  get("vault-edit-link-label").hidden = !isLink;
  editURL.disabled = !isLink;
  editURL.required = isLink;
  editError.textContent = isLink ? "Loading link…" : "";
  editSave.disabled = isLink;
  editDialog.showModal();
  editTitle.focus();
  if (!isLink) return;

  try {
    const response = await request({ id: item.id });
    const { url } = await response.json();
    if (editing !== item || !editDialog.open) return;
    editURL.value = url;
    editError.textContent = "";
    editSave.disabled = false;
  } catch (error) {
    if (editing === item && editDialog.open) editError.textContent = error.message;
  }
}

if (editCancel) editCancel.onclick = () => editDialog.close();
editDialog?.addEventListener("cancel", event => {
  if (editCancel.disabled) event.preventDefault();
});
if (editForm) editForm.onsubmit = async event => {
  event.preventDefault();
  if (!editing || editSave.disabled) return;
  const item = editing;
  const params = { id: item.id, name: editTitle.value.trim(), author: editAuthor.value.trim(), tags: editTags.value, scripture: get("vault-edit-scripture").value };
  editSave.disabled = editCancel.disabled = true;
  editError.textContent = "";
  try {
    const response = await request(params, { method: "PATCH", body: item.kind === "link" ? editURL.value.trim() : undefined });
    const updated = await response.json();
    items.set(updated.id, updated);
    editDialog.close();
    renderEntries();
    get("vault-lock").focus();
    status.textContent = "Saved changes to “" + updated.name + "”.";
  } catch (error) {
    editError.textContent = error.message;
  } finally {
    editSave.disabled = editCancel.disabled = false;
  }
};
