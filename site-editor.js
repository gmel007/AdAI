import { sections, colors, images, normalizeDesign, homeBlocks } from "./site-schema.js?v=blocks1";

const fields = Object.fromEntries([...document.querySelectorAll("[data-site-text]")]
  .map(element => [element.dataset.siteText, element]));
const defaults = Object.fromEntries(Object.entries(fields).map(([key, element]) =>
  [key, element.hasAttribute("data-multiline") ? element.innerText.trim() : element.textContent.trim()]));
const empty = () => ({ text: {}, colors: {}, images: {} });
const storageKey = "adai-site-design-draft";
const isPreview = new URLSearchParams(location.search).get("design-preview") === "1";

function apply(design) {
  const canvas = document.getElementById("home-blocks");
  if (canvas) {
    const blocks = new Map([...canvas.children].map(block => [block.id || "hero", block]));
    for (const id of design.layout ?? Object.keys(homeBlocks)) {
      const block = blocks.get(id);
      if (block) canvas.append(block);
    }
  }
  for (const [key, element] of Object.entries(fields)) {
    const value = design.text[key] ?? defaults[key];
    if (element.hasAttribute("data-multiline")) {
      element.replaceChildren(...value.split("\n").flatMap((line, index) =>
        index ? [document.createElement("br"), document.createTextNode(line)] : [document.createTextNode(line)]));
    } else {
      element.textContent = value;
    }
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
}

if (isPreview) {
  document.body.classList.add("site-preview-page");
  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.source !== parent) return;
    if (event.data?.type !== "adai:preview") return;
    const design = normalizeDesign(event.data.design);
    if (design) apply(design);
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

  function preview() {
    frame.contentWindow?.postMessage({ type: "adai:preview", design: draft }, location.origin);
  }

  function remember() {
    preview();
    try {
      localStorage.setItem(storageKey, JSON.stringify({ design: draft, revision: draftRevision }));
      status.textContent = "Draft saved in this browser.";
    } catch {
      status.textContent = "This browser could not save the draft. Keep this tab open.";
    }
  }

  let draftRevision = null;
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
    const order = draft.layout ?? Object.keys(homeBlocks);
    const list = document.createElement("ol");
    function paint() {
      list.replaceChildren();
      order.forEach((id, index) => {
        const row = document.createElement("li");
        row.append(document.createTextNode(homeBlocks[id] + " "));
        for (const [label, offset] of [["Move up", -1], ["Move down", 1]]) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.setAttribute("aria-label", label + " " + homeBlocks[id]);
          button.disabled = !order[index + offset];
          button.onclick = () => {
            [order[index], order[index + offset]] = [order[index + offset], order[index]];
            draft.layout = [...order];
            remember();
            paint();
            list.children[index + offset].querySelector("button:not(:disabled)")?.focus();
          };
          row.append(button);
        }
        list.append(row);
      });
    }
    layout.append(list);
    layout.open = true;
    paint();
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
          remember();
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
        remember();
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
        try {
          draft.images[key] = await encodeImage(file, key === "logo" ? 400 : 1400);
          remember();
        } catch (error) {
          status.textContent = error.message;
        } finally {
          pendingImages--;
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
    renderControls();
    status.textContent = ready ? "Preview changes here before publishing." : "Publishing storage is unavailable. You can still preview a draft.";
    if (!dialog.open) dialog.showModal();
    if (!frame.getAttribute("src")) frame.src = "/site-preview?design-preview=1";
    frame.onload = preview;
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
      try { localStorage.removeItem(storageKey); } catch {}
      status.textContent = "Published. Visitors will see the update as Cloudflare refreshes its caches.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      controls.inert = false;
      publishButton.disabled = false;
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
