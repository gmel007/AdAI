import { sections, colors, images, normalizeDesign } from "./site-schema.js?v=menu1";
import { applyHomeLayout, composeHomeBlocks, blockTypes, homeBlocks, homeSectionFields, safeBlockUrl } from "./home-layout.js?v=menu1";
import { createPreviewCanvas } from "./preview-canvas.js?v=menu1";

const fields = Object.fromEntries([...document.querySelectorAll("[data-site-text]")]
  .map(element => [element.dataset.siteText, element]));
const defaults = Object.fromEntries(Object.entries(fields).map(([key, element]) =>
  [key, element.hasAttribute("data-multiline") ? element.innerText.trim() : element.textContent.trim()]));
const empty = () => ({ text: {}, colors: {}, images: {} });
const storageKey = "adai-site-design-draft";
const isPreview = new URLSearchParams(location.search).get("design-preview") === "1";

function writeText(element, value) {
  if (element.hasAttribute("data-multiline")) {
    element.replaceChildren(...value.split("\n").flatMap((line, index) =>
      index ? [document.createElement("br"), document.createTextNode(line)] : [document.createTextNode(line)]));
  } else if (element.tagName === "A" && /[→↗]$/.test(value.trim())) {
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = value.trim().slice(-1);
    element.replaceChildren(document.createTextNode(value.trim().slice(0, -1)), icon);
  } else {
    element.textContent = value;
  }
}

function apply(design) {
  const canvas = document.getElementById("home-blocks");
  for (const [key, element] of Object.entries(fields)) {
    writeText(element, design.text[key] ?? defaults[key]);
  }
  const email = document.querySelector("#contact-email");
  const website = document.querySelector("#contact-website");
  const note = document.querySelector("#contact-note");
  const address = email.textContent.trim();
  email.hidden = !/^[^\s@<>:?&#]+@[^\s@<>:?&#]+\.[^\s@<>:?&#]+$/.test(address);
  if (email.hidden) email.removeAttribute("href");
  else email.href = "mailto:" + address;

  let pageUrl = null;
  try { pageUrl = new URL(website.textContent.trim()); } catch {}
  website.hidden = pageUrl?.protocol !== "https:" || !!pageUrl.username || !!pageUrl.password;
  if (website.hidden) website.removeAttribute("href");
  else website.href = pageUrl.href;
  note.hidden = !note.textContent.trim() ||
    (note.textContent.trim() === defaults.contactNote && (!email.hidden || !website.hidden));

  for (const key of Object.keys(colors)) {
    const property = "--site-" + key;
    if (design.colors[key]) document.documentElement.style.setProperty(property, design.colors[key]);
    else document.documentElement.style.removeProperty(property);
  }
  for (const key of Object.keys(images)) {
    const image = document.querySelector('[data-site-image="' + key + '"]');
    if (!image) continue;
    image.hidden = !design.images[key];
    if (design.images[key]) image.src = design.images[key];
    else image.removeAttribute("src");
  }
  if (canvas) applyHomeLayout(canvas, design, isPreview, writeText);
}

if (isPreview) {
  document.body.classList.add("site-preview-page");
  const editingCanvas = createPreviewCanvas(document.getElementById("home-blocks"), writeText);
  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.source !== parent) return;
    if (event.data?.type !== "adai:preview") return;
    const design = normalizeDesign(event.data.design);
    if (design) {
      apply(design);
      editingCanvas.render(design, event.data.newId);
    }
  });
} else {
  initialize();
}

function initialize() {
  const dialog = document.querySelector("#site-editor");
  const controls = document.querySelector("#site-design-controls");
  const frame = document.querySelector("#site-preview");
  const status = document.querySelector("#site-status");
  const publishButton = document.querySelector("#site-publish");
  const tokenField = document.querySelector("#site-token");
  let published = empty();
  let draft = empty();
  let revision = null;
  let ready = false;
  let pendingImages = 0;
  const undoButton = document.querySelector("#site-undo");
  const redoButton = document.querySelector("#site-redo");
  const undoStack = [];
  const redoStack = [];
  let lastDraft;
  let editGroup;
  let editedAt = 0;

  function updateHistoryButtons() {
    const busy = publishButton.disabled || pendingImages > 0;
    undoButton.disabled = busy || undoStack.length === 0;
    redoButton.disabled = busy || redoStack.length === 0;
  }

  function resetHistory() {
    undoStack.length = redoStack.length = 0;
    lastDraft = structuredClone(draft);
    editGroup = undefined;
    updateHistoryButtons();
  }

  function restoreHistory(from, to, message) {
    if (publishButton.disabled || pendingImages || !from.length) return;
    to.push(lastDraft);
    lastDraft = from.pop();
    draft = structuredClone(lastDraft);
    editGroup = undefined;
    renderControls();
    saveDraft();
    if (status.textContent === "Draft saved in this browser.") status.textContent = message;
    updateHistoryButtons();
  }

  undoButton.onclick = () => restoreHistory(undoStack, redoStack, "Change undone.");
  redoButton.onclick = () => restoreHistory(redoStack, undoStack, "Change redone.");

  const loaded = loadPublished();
  async function loadPublished() {
    try {
      const response = await fetch("/api/design", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      const design = normalizeDesign(result.design);
      if (!design) return;
      published = design;
      revision = result.revision;
      ready = true;
      apply(published);
    } catch {
      // The bundled page is the public fallback.
    }
  }

  if (!dialog) return;

  function preview(newId) {
    frame.contentWindow?.postMessage({ type: "adai:preview", design: draft, newId }, location.origin);
  }

  function remember(refresh = true, newId, group) {
    const now = Date.now();
    if (!group || group !== editGroup || now - editedAt > 750) {
      undoStack.push(lastDraft);
      if (undoStack.length > 50) undoStack.shift();
    }
    lastDraft = structuredClone(draft);
    redoStack.length = 0;
    editGroup = group;
    editedAt = now;
    updateHistoryButtons();
    saveDraft(refresh, newId);
  }

  function saveDraft(refresh = true, newId) {
    if (refresh) preview(newId);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ design: draft, revision: draftRevision }));
      status.textContent = "Draft saved in this browser.";
    } catch {
      status.textContent = "This browser could not save the draft. Keep this tab open.";
    }
  }

  let draftRevision = null;
  const editableSections = { hero: sections.Homepage, start: sections["Start Here"], ethics: sections["Responsible AI and footer"] };
  window.addEventListener("message", event => {
    if (!dialog.open || event.origin !== location.origin || event.source !== frame.contentWindow ||
        event.data?.type !== "adai:canvas" || publishButton.disabled) return;
    const { action, id, target, key, value, kind, after } = event.data;
    if (action === "text" && Object.hasOwn(editableSections[id] ?? {}, key) &&
        typeof value === "string" && value.length <= 800) {
      draft.text[key] = value;
      const control = document.getElementById("design-" + key);
      if (control) control.value = value;
      remember(false, undefined, JSON.stringify([action, id, key]));
      return;
    }
    if (action === "custom") {
      const block = draft.homeContent?.find(item => item.id === id);
      if (!block || typeof value !== "string") return;
      if (key === "text" && value.length <= 1500) block.text = value;
      else if (key === "url" && value.length <= 500 && (!value || safeBlockUrl(value, block.type === "image"))) block.url = value;
      else return;
      renderHomeOrderControls();
      remember(false, undefined, JSON.stringify([action, id, key]));
      return;
    }
    if (action === "section-text") {
      const block = draft.homeContent?.find(item => item.id === id && item.type === "section");
      if (block && homeSectionFields[block.template].includes(key) &&
          typeof value === "string" && value.length <= 800) {
        block.fields[key] = value;
        remember(false, undefined, JSON.stringify([action, id, key]));
      }
      return;
    }
    const order = [...(draft.layout ?? Object.keys(homeBlocks))];
    if (action === "delete" && order.includes(id)) {
      if (!confirm("Delete this block from the homepage draft?")) return;
      draft.layout = order.filter(item => item !== id);
      draft.homeContent = (draft.homeContent ?? []).filter(item => item.id !== id);
      renderHomeOrderControls();
      remember();
      return;
    }
    if (action === "move" && id !== target && order.includes(id) && order.includes(target)) {
      order.splice(order.indexOf(id), 1);
      order.splice(order.indexOf(target) + (after === true ? 1 : 0), 0, id);
      draft.layout = order;
      renderHomeOrderControls();
      remember();
    }
    if ((draft.homeContent?.length ?? 0) >= 24) return;
    if (action === "add" && Object.hasOwn(blockTypes, kind)) {
      const newId = "block-" + crypto.randomUUID();
      draft.homeContent = [...(draft.homeContent ?? []), { id: newId, type: kind, text: "", url: "" }];
      const index = order.indexOf(id);
      order.splice(index < 0 ? order.length : index + (after === true ? 1 : 0), 0, newId);
      draft.layout = order;
      renderHomeOrderControls();
      remember(true, newId);
    }
    if (action === "duplicate" && order.includes(id)) {
      const newId = "block-" + crypto.randomUUID();
      const existing = draft.homeContent?.find(item => item.id === id);
      const copy = existing ? { ...structuredClone(existing), id: newId } : {
        id: newId, type: "section", template: id,
        fields: Object.fromEntries(homeSectionFields[id].map(key => [key, draft.text[key] ?? defaults[key] ?? ""])),
      };
      draft.homeContent = [...(draft.homeContent ?? []), copy];
      order.splice(order.indexOf(id) + 1, 0, newId);
      draft.layout = order;
      renderHomeOrderControls();
      remember(true, newId);
    }
  });
  function group(title) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = title;
    details.append(summary);
    controls.append(details);
    return details;
  }

  function labelField(container, title, input, id) {
    const label = document.createElement("label");
    input.id = id;
    label.htmlFor = id;
    label.textContent = title;
    container.append(label, input);
  }

  function renderHomeOrder() {
    const layout = group("Home page blocks");
    layout.id = "site-home-order";
    layout.open = true;
    composeHomeBlocks(layout, draft, remember);
  }

  function renderHomeOrderControls() {
    const previous = document.getElementById("site-home-order");
    if (!previous) return;
    renderHomeOrder();
    previous.replaceWith(controls.lastElementChild);
  }

  function renderControls() {
    controls.replaceChildren();
    renderHomeOrder();
    for (const [section, entries] of Object.entries(sections)) {
      const container = group(section);
      container.open = section === "Homepage";
      for (const [key, title] of Object.entries(entries)) {
        const input = document.createElement("textarea");
        input.rows = defaults[key].length > 75 || fields[key].hasAttribute("data-multiline") ? 3 : 1;
        input.maxLength = 800;
        input.value = draft.text[key] ?? defaults[key];
        labelField(container, title, input, "design-" + key);
        input.addEventListener("input", () => {
          draft.text[key] = input.value;
          remember(true, undefined, "text:" + key);
        });
      }
    }
    const palette = group("Colors");
    for (const [key, [title, fallback]] of Object.entries(colors)) {
      const input = document.createElement("input");
      input.type = "color";
      input.value = draft.colors[key] ?? fallback;
      labelField(palette, title, input, "color-" + key);
      input.addEventListener("input", () => {
        draft.colors[key] = input.value;
        remember(true, undefined, "color:" + key);
      });
    }
    const media = group("Images");
    for (const [key, title] of Object.entries(images)) {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/jpeg,image/png,image/webp";
      labelField(media, title, input, "image-" + key);
      const remove = document.createElement("button");
      remove.textContent = "Remove " + title.toLowerCase();
      media.append(remove);
      input.addEventListener("change", async () => {
        const file = input.files[0];
        if (!file) return;
        input.disabled = remove.disabled = true;
        pendingImages++;
        updateHistoryButtons();
        try {
          draft.images[key] = await encodeImage(file, key === "logo" ? 400 : 1400);
          remember();
        } catch (error) {
          status.textContent = error.message;
        } finally {
          pendingImages--;
          updateHistoryButtons();
          input.value = "";
          input.disabled = remove.disabled = false;
        }
      });
      remove.onclick = () => {
        delete draft.images[key];
        remember();
      };
    }
  }

  document.querySelector("#edit-site").onclick = async () => {
    await loaded;
    draft = structuredClone(published);
    draftRevision = revision;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      const design = normalizeDesign(saved?.design);
      if (design) {
        draft = design;
        draftRevision = saved.revision;
      }
    } catch {}
    resetHistory();
    renderControls();
    status.textContent = ready ? "Preview changes here before publishing." : "Publishing storage is unavailable. You can still preview a draft.";
    if (!dialog.open) dialog.showModal();
    if (!frame.getAttribute("src")) frame.src = "/site-preview?design-preview=1";
    frame.onload = () => preview();
    preview();
  };
  if (new URLSearchParams(location.search).get("edit") === "1") document.querySelector("#edit-site").click();
  document.querySelector("#site-close").onclick = () => { if (!publishButton.disabled && !pendingImages) dialog.close(); };
  dialog.addEventListener("cancel", event => {
    if (publishButton.disabled || pendingImages) event.preventDefault();
  });
  dialog.addEventListener("close", () => { tokenField.value = ""; });
  document.querySelector("#site-preview-size").onchange = event => { frame.dataset.size = event.target.value; };
  document.querySelector("#site-reset").onclick = async () => {
    if (publishButton.disabled || pendingImages || !confirm("Discard this draft and load the published design?")) return;
    await loadPublished();
    draft = structuredClone(published);
    draftRevision = revision;
    try { localStorage.removeItem(storageKey); } catch {}
    resetHistory();
    renderControls();
    preview();
    status.textContent = "Showing the published design.";
  };

  publishButton.onclick = async () => {
    if (pendingImages) { status.textContent = "Wait for your images to finish processing."; return; }
    if (!ready) { status.textContent = "Publishing storage is unavailable. Reload the site and try again."; return; }
    if (!tokenField.value) { status.textContent = "Enter your administrator key."; tokenField.focus(); return; }
    if (!confirm("Publish this design for all visitors?")) return;
    const token = tokenField.value;
    tokenField.value = "";
    publishButton.disabled = true;
    updateHistoryButtons();
    controls.inert = true;
    status.textContent = "Publishing…";
    try {
      const response = await fetch("/admin?api=design", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ design: draft, revision: draftRevision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not publish the design.");
      published = structuredClone(draft);
      draftRevision = revision = result.revision;
      apply(published);
      resetHistory();
      try { localStorage.removeItem(storageKey); } catch {}
      status.textContent = "Published. Visitors will see the update as Cloudflare refreshes its caches.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      controls.inert = false;
      publishButton.disabled = false;
      updateHistoryButtons();
    }
  };
}

async function encodeImage(file, maxSide) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15_000_000) {
    throw new Error("Choose a JPG, PNG, or WebP image under 15 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 5; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/webp", 0.82);
      if (data.length <= 380000 && data.startsWith("data:image/webp;base64,")) return data;
      scale *= 0.7;
    }
    throw new Error("This image could not be compressed. Try a smaller image.");
  } finally {
    bitmap.close();
  }
}
