export const homeBlocks = { hero: "Welcome banner", start: "Start Here", ethics: "Responsible AI" };
export const homeSectionFields = {
  hero: ["heroLabel", "heroTitle", "heroDescription", "explore", "start"],
  start: ["startLabel", "startTitle", "stepOneTitle", "stepOne", "stepTwoTitle", "stepTwo", "stepThreeTitle", "stepThree"],
  ethics: ["ethicsLabel", "ethicsTitle", "ethicsDescription", "churchLink"],
};
export const blockName = block => block?.type === "section" ? homeBlocks[block.template] + " copy" : blockTypes[block?.type];
export const blockTypes = { heading: "Heading", paragraph: "Paragraph", list: "List", quote: "Quote", image: "Image", button: "Button", divider: "Divider" };

export function safeBlockUrl(value, image = false) {
  if (!value || /[\u0000-\u0020\\]/.test(value)) return false;
  if (!image && ((value.startsWith("/") && !value.startsWith("//")) || value.startsWith("#"))) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

export function normalizeHomeLayout(input, design) {
  const custom = input.homeContent ?? [];
  if (!Array.isArray(custom) || custom.length > 24) return false;
  const ids = new Set(Object.keys(homeBlocks));
  const records = [];
  for (const block of custom) {
    if (!block || typeof block.id !== "string" || !/^block-[a-f0-9-]{36}$/.test(block.id) ||
        ids.has(block.id)) return false;
    if (block.type === "section") {
      const allowed = homeSectionFields[block.template];
      if (!Object.hasOwn(homeSectionFields, block.template) || !block.fields || typeof block.fields !== "object" || Array.isArray(block.fields)) return false;
      const fields = {};
      for (const [key, value] of Object.entries(block.fields)) {
        if (!allowed.includes(key) || typeof value !== "string" || value.length > 800) return false;
        fields[key] = value;
      }
      ids.add(block.id);
      records.push({ id: block.id, type: "section", template: block.template, fields });
      continue;
    }
    if (!Object.hasOwn(blockTypes, block.type) ||
        typeof block.text !== "string" || block.text.length > 1500 ||
        typeof block.url !== "string" || block.url.length > 500 ||
        (block.url && !safeBlockUrl(block.url, block.type === "image"))) return false;
    ids.add(block.id);
    records.push({id: block.id, type: block.type, text: block.text, url: block.url});
  }
  if (input.layout !== undefined || records.length) {
    if (!Array.isArray(input.layout) || input.layout.length > ids.size ||
        new Set(input.layout).size !== input.layout.length || input.layout.some(id => !ids.has(id)) ||
        records.some(block => !input.layout.includes(block.id))) return false;
    design.layout = [...input.layout];
  }
  if (records.length || input.homeContent !== undefined) design.homeContent = records;
  return true;
}

function node(tag, text) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  return el;
}

export function renderBlock(block) {
  const wrap = node("div");
  wrap.className = "home-content-block wrap";
  wrap.dataset.homeCustom = block.id;
  const text = block.text.trim();
  if (block.type === "image") {
    if (!safeBlockUrl(block.url, true)) return null;
    const img = node("img");
    img.src = block.url;
    img.alt = text;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    wrap.append(img);
  } else if (block.type === "button") {
    if (!text || !safeBlockUrl(block.url)) return null;
    const anchor = node("a", text);
    anchor.href = block.url;
    anchor.className = "btn primary";
    wrap.append(anchor);
  } else if (block.type === "divider") {
    wrap.append(node("hr"));
  } else if (!text) {
    return null;
  } else if (block.type === "list") {
    const list = node("ul");
    list.append(...text.split("\n").filter(line => line.trim()).map(line => node("li", line.trim())));
    wrap.append(list);
  } else {
    wrap.append(node({heading: "h2", paragraph: "p", quote: "blockquote"}[block.type], text));
  }
  return wrap;
}

function copySection(original, block, writeText) {
  const clone = original.cloneNode(true);
  clone.querySelectorAll(".preview-block-tools, .preview-block-editor").forEach(el => el.remove());
  clone.classList.remove("preview-canvas-block", "is-preview-selected");
  clone.hidden = false;
  delete clone.dataset.homeOmitted;
  delete clone.dataset.previewDrop;
  clone.dataset.homeCustom = block.id;
  const ids = new Map();
  for (const element of [clone, ...clone.querySelectorAll("[id]")]) {
    if (!element.id) continue;
    ids.set(element.id, block.id + "-" + element.id);
    element.id = ids.get(element.id);
  }
  for (const element of [clone, ...clone.querySelectorAll("[aria-labelledby], [aria-describedby], [aria-controls], [for], [data-copy-start], a[href]")]) {
    for (const attr of ["aria-labelledby", "aria-describedby", "aria-controls", "for", "data-copy-start"]) {
      const value = element.getAttribute(attr);
      if (value) element.setAttribute(attr, value.split(/\s+/).map(id => ids.get(id) ?? id).join(" "));
    }
    const href = element.getAttribute("href");
    if (href?.startsWith("#") && ids.has(href.slice(1))) element.setAttribute("href", "#" + ids.get(href.slice(1)));
  }
  for (const heading of clone.querySelectorAll("h1")) {
    const replacement = node("h2");
    for (const attr of heading.attributes) replacement.setAttribute(attr.name, attr.value);
    replacement.append(...heading.childNodes);
    heading.replaceWith(replacement);
  }
  for (const element of clone.querySelectorAll("[data-site-text]")) {
    const key = element.dataset.siteText;
    if (Object.hasOwn(block.fields, key)) writeText(element, block.fields[key]);
  }
  return clone;
}

export function applyHomeLayout(canvas, design, editing, writeText) {
  canvas.querySelectorAll("[data-home-custom]").forEach(block => block.remove());
  const original = new Map([...canvas.children].map(block => [block.id || "hero", block]));
  const custom = new Map((design.homeContent ?? []).map(block => [block.id, block]));
  const order = design.layout ?? Object.keys(homeBlocks);
  for (const [id, block] of original) {
    block.hidden = !order.includes(id);
    if (block.hidden) block.dataset.homeOmitted = "";
    else delete block.dataset.homeOmitted;
  }
  for (const id of order) {
    const record = custom.get(id);
    let block = original.get(id);
    if (!block && record?.type === "section") {
      const source = original.get(record.template);
      if (source) block = copySection(source, record, writeText);
    } else if (!block && record) {
      block = renderBlock(record);
    }
    if (!block && editing && record) {
      block = node("div");
      block.className = "home-content-block wrap";
      block.dataset.homeCustom = id;
    }
    if (block) canvas.append(block);
  }
}

export function composeHomeBlocks(container, draft, onChange) {
  const list = node("ol");
  list.className = "home-block-list";
  const panel = node("div");
  panel.className = "home-block-inspector";
  const tools = node("div");
  tools.className = "home-block-inserter";
  const picker = node("select");
  picker.setAttribute("aria-label", "Home page block type");
  for (const [type, label] of Object.entries(blockTypes)) picker.add(new Option(label, type));
  const order = [...(draft.layout ?? Object.keys(homeBlocks))];
  const blocks = [...(draft.homeContent ?? [])];
  let selected = null;
  let dragged = null;
  const add = button("+ Add block", () => {
    if (blocks.length >= 24) return;
    selected = "block-" + crypto.randomUUID();
    blocks.push({id: selected, type: picker.value, text: "", url: ""});
    order.push(selected);
    changed();
    paint();
    panel.querySelector("textarea, input")?.focus();
  });
  tools.append(picker, add);
  container.append(tools, list, panel);

  function button(label, action) {
    const b = node("button", label);
    b.type = "button";
    b.onclick = action;
    return b;
  }

  function changed() {
    draft.layout = [...order];
    draft.homeContent = blocks.map(block => ({...block}));
    onChange();
  }

  function reorder(id, target) {
    const index = order.indexOf(id);
    if (index < 0 || target < 0 || target >= order.length || target === index) return;
    order.splice(index, 1);
    order.splice(target, 0, id);
    changed();
    paint();
    list.children[target]?.querySelector("[data-select-home-block]")?.focus();
  }

  function paint() {
    add.disabled = blocks.length >= 24;
    list.replaceChildren();
    order.forEach((id, index) => {
      const custom = blocks.find(block => block.id === id);
      const name = homeBlocks[id] ?? blockName(custom);
      const row = node("li");
      row.className = "home-block-row";
      row.classList.toggle("is-selected", id === selected);
      const handle = node("span", "⠿");
      handle.className = "home-block-handle";
      handle.draggable = true;
      handle.setAttribute("aria-hidden", "true");
      handle.title = "Drag to reorder";
      handle.ondragstart = event => {
        dragged = id;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", id);
      };
      handle.ondragend = () => { dragged = null; row.classList.remove("is-drop-target"); };
      row.ondragover = event => {
        if (!dragged || dragged === id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        row.classList.add("is-drop-target");
      };
      row.ondragleave = () => row.classList.remove("is-drop-target");
      row.ondrop = event => {
        if (!dragged) return;
        event.preventDefault();
        const moving = dragged;
        dragged = null;
        reorder(moving, index);
      };
      const select = button(name, () => {
        selected = id;
        list.querySelectorAll(".is-selected").forEach(item => item.classList.remove("is-selected"));
        row.classList.add("is-selected");
        inspect();
      });
      select.dataset.selectHomeBlock = "";
      const up = button("↑", () => reorder(id, index - 1));
      const down = button("↓", () => reorder(id, index + 1));
      up.setAttribute("aria-label", "Move up " + name);
      down.setAttribute("aria-label", "Move down " + name);
      up.disabled = index === 0;
      down.disabled = index === order.length - 1;
      row.append(handle, select, up, down);
      list.append(row);
    });
    inspect();
  }

  function inspect() {
    panel.replaceChildren();
    const block = blocks.find(item => item.id === selected);
    if (!block) {
      if (selected) panel.append(node("p", "Edit this section’s text and images below."));
      return;
    }
    panel.append(node("h3", blockName(block) + " settings"));
    if (block.type === "section") panel.append(node("p", "Select the copy in the preview to edit its text."));
    else if (block.type !== "divider") {
      const label = node("label", block.type === "image" ? "Image description" : block.type === "list" ? "List items, one per line" : "Block text");
      const input = node("textarea");
      input.rows = 3;
      input.maxLength = 1500;
      input.value = block.text;
      input.oninput = () => { block.text = input.value; changed(); };
      label.append(input);
      panel.append(label);
    }
    if (block.type === "image" || block.type === "button") {
      const label = node("label", block.type === "image" ? "Image URL (HTTPS)" : "Button destination");
      const input = node("input");
      input.maxLength = 500;
      input.value = block.url;
      const hint = node("p");
      input.oninput = () => {
        const value = input.value.trim();
        hint.textContent = value && !safeBlockUrl(value, block.type === "image") ? "Enter a valid destination." : "";
        block.url = hint.textContent ? "" : value;
        changed();
      };
      label.append(input);
      panel.append(label, hint);
    }
    panel.append(button("Remove block", () => {
      if (!confirm("Remove this block from the homepage draft?")) return;
      blocks.splice(blocks.indexOf(block), 1);
      order.splice(order.indexOf(block.id), 1);
      selected = null;
      changed();
      paint();
      picker.focus();
    }));
  }
  paint();
}
