import { blockTypes, homeBlocks, blockName, renderBlock, safeBlockUrl } from "./home-layout.js?v=menu1";

export function createPreviewCanvas(canvas, writeText) {
  if (!canvas) return { render() {} };
  let design;
  let active;
  let dragging;
  const controls = document.createElement("div");
  controls.className = "preview-canvas-inserter";
  const picker = document.createElement("select");
  picker.setAttribute("aria-label", "Preview block type");
  for (const [type, label] of Object.entries(blockTypes)) picker.add(new Option(label, type));
  const add = button("+ Add block in preview", () => send({ action: "add", kind: picker.value }));
  controls.append(picker, add);
  canvas.before(controls);

  function send(message) {
    parent.postMessage({ type: "adai:canvas", ...message }, location.origin);
  }

  function button(label, click) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (click) b.onclick = click;
    return b;
  }

  function idFor(block) {
    return block.dataset.homeCustom || block.id || "hero";
  }

  function selection(block, field) {
    canvas.querySelectorAll(".preview-block-editor").forEach(panel => panel.remove());
    canvas.querySelectorAll(".is-preview-selected").forEach(el => el.classList.remove("is-preview-selected"));
    const id = idFor(block);
    active = id;
    block.classList.add("is-preview-selected");
    const custom = design?.homeContent?.find(item => item.id === id);
    const panel = document.createElement("div");
    panel.className = "preview-block-editor";
    const heading = document.createElement("strong");
    heading.textContent = custom ? blockName(custom) : homeBlocks[id];
    panel.append(heading, button("Done", () => {
      panel.remove();
      block.classList.remove("is-preview-selected");
      active = null;
      block.querySelector(".preview-block-edit")?.focus();
    }));

    function fieldControl(labelText, value, inputHandler, singleLine = false) {
      const label = document.createElement("label");
      label.textContent = labelText;
      const input = document.createElement(singleLine ? "input" : "textarea");
      if (!singleLine) input.rows = 3;
      input.maxLength = singleLine ? 500 : custom ? 1500 : 800;
      input.value = value;
      input.oninput = () => inputHandler(input.value);
      label.append(input);
      panel.append(label);
      return input;
    }

    let focused;
    if (custom && custom.type !== "section") {
      function change(key, value) {
        custom[key] = value;
        send({ action: "custom", id, key, value });
        const called = renderBlock(custom);
        const body = block.querySelector(".preview-custom-body");
        body.replaceChildren(...(called ? [...called.childNodes] : []));
        if (!body.childNodes.length) body.textContent = "Empty " + blockTypes[custom.type].toLowerCase() + " block";
      }
      if (custom.type !== "divider") {
        focused = fieldControl(custom.type === "image" ? "Image description" : "Block text", custom.text, value => change("text", value));
      }
      if (custom.type === "image" || custom.type === "button") {
        const hint = document.createElement("small");
        hint.setAttribute("role", "status");
        const input = fieldControl(custom.type === "image" ? "Image URL (HTTPS)" : "Button destination", custom.url, value => {
          const url = value.trim();
          const valid = !url || safeBlockUrl(url, custom.type === "image");
          hint.textContent = valid ? "" : "Enter a valid destination.";
          change("url", valid ? url : "");
        }, true);
        panel.append(hint);
        focused ??= input;
      }
    } else {
      const editable = field || block.querySelector("h1[data-site-text], h2[data-site-text], [data-site-text]");
      if (editable) {
        const name = editable.dataset.siteText;
        const current = (custom?.fields ?? design.text)[name] ?? (editable.hasAttribute("data-multiline") ? editable.innerText : editable.textContent);
        focused = fieldControl("Text", current.trim(), value => {
          (custom?.fields ?? design.text)[name] = value;
          writeText(editable, value);
          send({ action: custom ? "section-text" : "text", id, key: name, value });
        });
      }
    }
    block.append(panel);
    (focused ?? panel.querySelector("button")).focus({ preventScroll: true });
  }

  function clearDrop() {
    canvas.querySelectorAll("[data-preview-drop]").forEach(el => delete el.dataset.previewDrop);
  }

  function attachHandle(handle, id) {
    handle.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      dragging = { id, y: event.clientY, pointer: event.pointerId };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", event => {
      if (dragging?.pointer !== event.pointerId || Math.abs(event.clientY - dragging.y) < 6) return;
      clearDrop();
      const hover = document.elementFromPoint(event.clientX, event.clientY)?.closest(".preview-canvas-block");
      if (!hover || idFor(hover) === id) { dragging.target = null; return; }
      const rect = hover.getBoundingClientRect();
      dragging.target = idFor(hover);
      dragging.after = event.clientY >= rect.top + rect.height / 2;
      hover.dataset.previewDrop = dragging.after ? "after" : "before";
    });
    function end(event) {
      if (dragging?.pointer !== event.pointerId) return;
      if (event.type === "pointerup" && dragging.target) {
        send({ action: "move", id, target: dragging.target, after: dragging.after });
      }
      dragging = null;
      clearDrop();
    }
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    handle.addEventListener("keydown", event => {
      if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const block = handle.closest(".preview-canvas-block");
      const visible = [...canvas.children].filter(item => !item.hidden);
      const target = visible[visible.indexOf(block) + (event.key === "ArrowUp" ? -1 : 1)];
      if (target) send({ action: "move", id, target: idFor(target), after: event.key === "ArrowDown" });
    });
  }

  return {
    render(next, newId) {
      design = next;
      active = null;
      canvas.querySelectorAll(".preview-block-tools,.preview-block-editor").forEach(el => el.remove());
      canvas.querySelectorAll(".is-preview-selected").forEach(el => el.classList.remove("is-preview-selected"));
      for (const block of canvas.children) {
        if (block.hidden) continue;
        const id = idFor(block);
        const custom = design.homeContent?.find(item => item.id === id);
        const name = homeBlocks[id] ?? blockName(custom);
        block.classList.add("preview-canvas-block");
        if (custom && custom.type !== "section") {
          const body = document.createElement("div");
          body.className = "preview-custom-body";
          body.append(...block.childNodes);
          if (!body.childNodes.length) body.textContent = "Empty " + name.toLowerCase() + " block";
          block.append(body);
        }
        const tools = document.createElement("div");
        tools.className = "preview-block-tools";
        const handle = button("⠿");
        handle.className = "preview-drag-handle";
        handle.setAttribute("aria-label", "Drag " + name + " or use the arrow keys");
        attachHandle(handle, id);
        const edit = button("Edit " + name, () => selection(block));
        edit.className = "preview-block-edit";
        const menu = document.createElement("details");
        menu.className = "preview-block-menu";
        const summary = document.createElement("summary");
        summary.textContent = "⋯";
        summary.setAttribute("aria-label", "Block options for " + name);
        const commands = document.createElement("div");
        const insertType = document.createElement("select");
        insertType.setAttribute("aria-label", "Block type to insert");
        for (const [type, label] of Object.entries(blockTypes)) insertType.add(new Option(label, type));
        const duplicate = button("Duplicate", () => send({ action: "duplicate", id }));
        const above = button("Insert above", () => send({ action: "add", id, kind: insertType.value, after: false }));
        const below = button("Insert below", () => send({ action: "add", id, kind: insertType.value, after: true }));
        const canAdd = (design.homeContent?.length ?? 0) < 24;
        duplicate.disabled = above.disabled = below.disabled = !canAdd;
        const remove = button("Delete", () => send({ action: "delete", id }));
        commands.append(duplicate, insertType, above, below, remove);
        menu.append(summary, commands);
        menu.addEventListener("keydown", event => {
          if (event.key === "Escape" && menu.open) {
            event.preventDefault();
            event.stopPropagation();
            menu.open = false;
            summary.focus();
          }
        });
        menu.addEventListener("toggle", () => {
          if (menu.open) for (const other of canvas.querySelectorAll(".preview-block-menu[open]")) {
            if (other !== menu) other.open = false;
          }
        });
        tools.append(handle, edit, menu);
        block.prepend(tools);
        block.onclick = event => {
          const target = event.target;
          if (target.closest(".preview-block-tools,.preview-block-editor")) return;
          if (target.closest("a")) event.preventDefault();
          if (target.closest("button, summary, input, select") && !target.closest("a")) return;
          const field = target.closest("[data-site-text]");
          if (active === id && !field) return;
          selection(block, field);
        };
        if (newId && newId === id) {
          block.scrollIntoView({ block: "center" });
          selection(block);
        }
      }
    }
  };
}
