import { buildCustomPrompt, normalizePromptCatalog, promptMenuOrder } from "./prompt-catalog.js?v=order1";

const instructions = {
  announcement: "Write a warm, clear church announcement for the audience and format provided. Preserve dates, times, locations, and signup instructions. For websites, include a short headline and scannable event details.",
  discussion: "Prepare the requested number of open-ended discussion questions. Move from observation to interpretation to practical application. Cite specific verses where relevant and flag claims that need checking.",
  agenda: "Draft a timed church meeting agenda. Leave room for prayer and an action review. Label updates, discussions, and decisions, and leave space for owners and deadlines.",
  sermon: "Use Haddon Robinson’s Biblical Preaching. Study the passage in context, identify the subject (what the writer is talking about) and complement (what the writer says about it), and state one exegetical idea. Restate it as one clear sermon idea for the audience, define the intended listener response, then let the passage and that purpose shape the outline and application. Flag claims that need verification.",
  lesson: "Plan a Bible study with an opening activity, time to read the passage, guided discussion, and practical application. Fit the available time and flag facts or references to verify.",
  outreach: "Create an outreach plan that fits the audience and constraints. Include preparation, volunteer roles, materials, timing, and follow-up. Flag decisions that still need to be made.",
  volunteer: "Write a warm volunteer invitation. Explain why the role matters, what volunteers can expect, and exactly how to sign up using the details provided.",
};

export function setupPromptCatalog(form, task, originalTemplates) {
  const get = id => document.getElementById(id);
  const dialog = get("prompt-admin");
  const picker = get("prompt-admin-picker");
  const formOptions = get("prompt-admin-form");
  const rows = get("prompt-admin-fields");
  const previewFields = get("prompt-preview-fields");
  const previewOutput = get("prompt-preview-output");
  const previewCopy = get("prompt-preview-copy");
  const copyStatus = get("prompt-preview-copy-status");
  const previewStatus = get("prompt-preview-status");
  const previewAnswers = new WeakMap();
  const status = get("prompt-admin-status");
  const publish = get("prompt-admin-publish");
  const token = get("prompt-admin-token");
  const publishMenu = get("prompt-admin-publish-menu");
  const moveUp = get("prompt-admin-move-up");
  const moveDown = get("prompt-admin-move-down");
  const toggle = get("prompt-admin-toggle");
  const discardMenu = get("prompt-admin-discard-menu");
  const defaults = new Map([...task.options].map(option => {
    const id = option.value;
    const group = [...form.querySelectorAll("[data-prompt-fields]")].find(el => el.dataset.promptFields === id);
    const fields = [...group.querySelectorAll("input, textarea, select")].map(input => ({
      label: input.labels[0].textContent,
      kind: input.tagName === "INPUT" ? "text" : input.tagName.toLowerCase(),
      required: input.required,
      choices: input.tagName === "SELECT" ? [...input.options].map(entry => entry.textContent) : [],
    }));
    return [id, { id, title: option.textContent, instructions: instructions[id], fields }];
  }));

  let published = new Map();
  let savedMenu = { options: [], order: [], removed: [] };
  let menuOrder = [...defaults.keys()];
  let removed = new Set();
  let menuDirty = false;
  let saving = false;
  let revision = null;
  let loaded = false;
  let editing = null;
  let dirty = false;

  function node(tag, content) {
    const element = document.createElement(tag);
    if (content) element.textContent = content;
    return element;
  }

  function labeled(container, labelText, control) {
    const label = node("label", labelText);
    label.append(control);
    container.append(label);
  }

  function answerField(field, index) {
    const input = node(field.kind === "text" ? "input" : field.kind);
    input.name = "custom-" + index;
    input.required = field.required;
    if (field.kind === "select") {
      input.add(new Option("Select an option", ""));
      for (const choice of field.choices) input.add(new Option(choice, choice));
    } else {
      input.maxLength = field.kind === "textarea" ? 2000 : 240;
      if (field.kind === "textarea") input.rows = 3;
    }
    return input;
  }

  function readDraft() {
    return {
      id: editing.id,
      title: get("prompt-admin-title").value.trim(),
      instructions: get("prompt-admin-instructions").value.trim(),
      fields: [...rows.children].map((row, index) => {
        const field = row.read();
        return { ...field, label: field.label.trim() || "Question " + (index + 1) };
      }),
    };
  }

  function assemblePrompt(option, values) {
    const customized = buildCustomPrompt(option, values) + "\n\n" + "For theology and Bible teaching, ground claims in Scripture in context and distinguish the Seventh-day Adventist Church’s published Fundamental Beliefs from interpretation. Verify any Ellen G. White quotation in its original source. Flag uncertainty instead of inventing a citation.";
    return option.id === "sermon" && option.instructions !== instructions.sermon
      ? customized + "\n\nPreaching framework: " + instructions.sermon
      : customized;
  }

  function updatePreviewOutput() {
    const draft = readDraft();
    const values = Object.fromEntries([...previewFields.querySelectorAll("[name]")].map(input =>
      [input.name, input.value.trim()],
    ));
    const missing = draft.fields.filter((field, index) => field.required && !values["custom-" + index]).length;
    previewOutput.value = draft.instructions ? assemblePrompt(draft, values) : "";
    previewCopy.disabled = !previewOutput.value;
    copyStatus.textContent = "";
    previewStatus.textContent = !draft.instructions ? "Add instructions to see a finished prompt."
      : missing ? "Required answers remaining: " + missing : "";
  }

  if (previewCopy) previewCopy.onclick = async () => {
    try {
      if (!await window.copyAdAIText(previewOutput.value)) throw new Error("Clipboard unavailable");
      copyStatus.textContent = "Copied ✓";
    } catch {
      previewOutput.focus();
      previewOutput.select();
      copyStatus.textContent = "Preview prompt selected. Use your device’s copy command.";
    }
  };

  function renderPreview() {
    if (!editing) return;
    const draft = readDraft();
    previewFields.replaceChildren();
    [...rows.children].forEach((row, index) => {
      const field = draft.fields[index];
      const input = answerField(field, index);
      input.value = previewAnswers.get(row) ?? "";
      const label = (index + 1) + ". " + field.label + (field.required ? " (required)" : "");
      labeled(previewFields, label, input);
      input.addEventListener("input", () => {
        previewAnswers.set(row, input.value);
        updatePreviewOutput();
      });
    });
    updatePreviewOutput();
  }

  function enterCatalog(catalog) {
    savedMenu = catalog;
    published = new Map(catalog.options.map(option => [option.id, option]));
    menuOrder = promptMenuOrder(catalog, [...new Set([...defaults.keys(), ...published.keys()])]);
    removed = new Set(catalog.removed);
    menuDirty = false;
    const active = task.value;
    for (const group of form.querySelectorAll("[data-prompt-custom]")) group.remove();
    task.replaceChildren();

    for (const id of menuOrder) {
      if (removed.has(id)) continue;
      const option = published.get(id) ?? defaults.get(id);
      task.add(new Option(option.title, id));
      if (!published.has(id)) continue;

      const group = node("fieldset");
      group.dataset.promptFields = option.id;
      group.dataset.promptCustom = "";
      group.append(node("legend", option.title));
      option.fields.forEach((field, index) => {
        const input = answerField(field, index);
        labeled(group, field.label, input);
      });
      form.querySelector("button[type=submit]").before(group);
    }
    task.value = [...task.options].some(option => option.value === active) ? active : task.options[0].value;
    task.dispatchEvent(new Event("change"));
  }

  async function read() {
    try {
      const response = await fetch("/api/prompt-catalog", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      const catalog = normalizePromptCatalog(result.design);
      if (!catalog) return;
      revision = result.revision;
      enterCatalog(catalog);
      loaded = true;
    } catch {
      // Built-in options remain available.
    }
  }

  const initial = read();

  function updateQuestionOrder() {
    const questions = [...rows.children];
    questions.forEach((row, index) => {
      row.querySelector("legend").textContent = "Visitor question " + (index + 1);
      for (const [direction, disabled] of [["up", index === 0], ["down", index === questions.length - 1]]) {
        const button = row.querySelector('[data-move-question="' + direction + '"]');
        button.disabled = disabled;
        button.setAttribute("aria-label", "Move question " + (index + 1) + " " + direction);
      }
    });
  }

  function fieldRow(field = { label: "", kind: "text", choices: [], required: false }) {
    const row = node("fieldset");
    row.append(node("legend", "Visitor question"));
    const label = node("input");
    label.value = field.label;
    label.maxLength = 100;
    label.required = true;
    labeled(row, "Question label", label);
    const kind = node("select");
    for (const [value, name] of [["text", "Short answer"], ["textarea", "Long answer"], ["select", "Dropdown"]]) {
      kind.add(new Option(name, value));
    }
    kind.value = field.kind;
    labeled(row, "Answer type", kind);
    const choices = node("textarea");
    choices.rows = 3;
    choices.value = field.choices.join("\n");
    labeled(row, "Dropdown choices, one per line", choices);
    const toggleChoices = () => {
      choices.parentElement.hidden = kind.value !== "select";
      choices.disabled = kind.value !== "select";
      choices.required = kind.value === "select";
    };
    kind.addEventListener("change", toggleChoices);
    toggleChoices();
    const required = node("input");
    required.type = "checkbox";
    required.checked = field.required;
    labeled(row, "Required answer", required);
    const remove = node("button", "Remove question");
    remove.type = "button";
    remove.onclick = () => { row.remove(); updateQuestionOrder(); renderPreview(); dirty = true; };
    const actions = node("div");
    actions.className = "actions";
    for (const direction of ["up", "down"]) {
      const button = node("button", "Move question " + direction);
      button.type = "button";
      button.dataset.moveQuestion = direction;
      button.onclick = () => {
        const other = direction === "up" ? row.previousElementSibling : row.nextElementSibling;
        if (!other) return;
        if (direction === "up") other.before(row);
        else other.after(row);
        updateQuestionOrder();
        renderPreview();
        (button.disabled ? actions.querySelector("button:not(:disabled)") : button)?.focus();
        dirty = true;
      };
      actions.append(button);
    }
    actions.append(remove);
    row.append(actions);
    row.read = () => ({
      label: label.value, kind: kind.value, required: required.checked,
      choices: kind.value === "select" ? choices.value.split("\n").map(value => value.trim()).filter(Boolean) : [],
    });
    rows.append(row);
    updateQuestionOrder();
  }

  function populate(id) {
    editing = published.get(id) ?? defaults.get(id) ?? { id: crypto.randomUUID(), title: "", instructions: "", fields: [] };
    get("prompt-admin-title").value = editing.title;
    get("prompt-admin-instructions").value = editing.instructions;
    rows.replaceChildren();
    if (editing.fields.length) editing.fields.forEach(fieldRow);
    else fieldRow();
    renderPreview();
    dirty = false;
  }

  function listOptions(id = "") {
    picker.replaceChildren(new Option("Create a new option", ""));
    for (const key of menuOrder) {
      const option = published.get(key) ?? defaults.get(key);
      picker.add(new Option(option.title + (removed.has(key) ? " (removed)" : ""), key));
    }
    picker.value = id;
    updateMenuControls();
  }

  function updateMenuControls() {
    const visible = menuOrder.filter(id => !removed.has(id));
    const index = visible.indexOf(picker.value);
    moveUp.disabled = saving || index < 1;
    moveDown.disabled = saving || index < 0 || index >= visible.length - 1;
    toggle.disabled = saving || !picker.value || (visible.length <= 1 && index >= 0);
    toggle.textContent = removed.has(picker.value) ? "Restore to menu" : "Remove from menu";
    publishMenu.disabled = saving || !menuDirty;
    discardMenu.disabled = saving || !menuDirty;
  }

  function changeMenu() {
    menuDirty = true;
    listOptions(picker.value);
    status.textContent = "Menu changes are ready to publish.";
  }

  function move(direction) {
    const id = picker.value;
    const visible = menuOrder.filter(key => !removed.has(key));
    const other = visible[visible.indexOf(id) + direction];
    if (!other) return;
    const from = menuOrder.indexOf(id);
    const to = menuOrder.indexOf(other);
    [menuOrder[from], menuOrder[to]] = [menuOrder[to], menuOrder[from]];
    changeMenu();
  }

  if (dialog) {
  moveUp.onclick = () => move(-1);
  moveDown.onclick = () => move(1);
  toggle.onclick = () => {
    if (removed.has(picker.value)) removed.delete(picker.value);
    else removed.add(picker.value);
    changeMenu();
  };
  discardMenu.onclick = () => {
    const selected = picker.value;
    enterCatalog(savedMenu);
    listOptions(selected);
    status.textContent = "Menu changes discarded.";
  };

  get("manage-prompts").onclick = async () => {
    await initial;
    if (!loaded) await read();
    if (!dirty) {
      listOptions(menuDirty ? picker.value : task.value);
      populate(picker.value);
    }
    status.textContent = loaded ? "" : "Publishing storage is unavailable.";
    dialog.showModal();
  };
  picker.onchange = () => {
    const next = picker.value;
    if (dirty && !confirm("Discard your changes to this option?")) {
      listOptions(defaults.has(editing.id) || published.has(editing.id) ? editing.id : "");
      return;
    }
    populate(next);
    updateMenuControls();
  };
  get("prompt-admin-add-field").onclick = () => {
    if (rows.children.length >= 10) { status.textContent = "Each option can have up to 10 questions."; return; }
    fieldRow();
    renderPreview();
    dirty = true;
  };
  get("close-prompt-admin").onclick = () => { if (!publish.disabled) dialog.close(); };
  dialog.addEventListener("cancel", event => { if (publish.disabled) event.preventDefault(); });
  dialog.addEventListener("close", () => { token.value = ""; });
  formOptions.addEventListener("input", event => {
    if (event.target === token) return;
    dirty = true;
    if (rows.contains(event.target)) renderPreview();
    else if (event.target.id === "prompt-admin-instructions") updatePreviewOutput();
  });
  async function send(catalog) {
    if (!loaded) { status.textContent = "Publishing storage is unavailable."; return false; }
    if (!token.value) { status.textContent = "Enter your administrator key."; token.focus(); return false; }

    const key = token.value;
    token.value = "";
    saving = true;
    publish.disabled = true;
    picker.disabled = true;
    updateMenuControls();
    status.textContent = "Publishing…";
    try {
      const response = await fetch("/admin?api=prompt-catalog", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({ design: catalog, revision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not publish the changes.");
      revision = result.revision;
      enterCatalog(catalog);
      return true;
    } catch (error) {
      status.textContent = error.message;
      return false;
    } finally {
      saving = false;
      publish.disabled = false;
      picker.disabled = false;
      updateMenuControls();
    }
  }

  publishMenu.onclick = async () => {
    const selected = picker.value;
    const catalog = normalizePromptCatalog({ options: [...published.values()], order: menuOrder, removed: [...removed] });
    if (!catalog) { status.textContent = "Could not read the menu changes."; return; }
    if (!await send(catalog)) return;
    listOptions(selected);
    status.textContent = "Menu changes published.";
  };

  formOptions.onsubmit = async event => {
    event.preventDefault();
    if (menuDirty) { status.textContent = "Publish or discard menu changes before publishing this option."; return; }
    const id = editing.id;
    const draft = new Map(published);
    draft.set(id, {
      id,
      title: get("prompt-admin-title").value,
      instructions: get("prompt-admin-instructions").value,
      fields: [...rows.children].map(row => row.read()),
    });
    const catalog = normalizePromptCatalog({ options: [...draft.values()], order: menuOrder, removed: [...removed] });
    if (!catalog) { status.textContent = "Check the option name, instructions, and questions. Dropdowns need 1–15 choices."; return; }
    if (!await send(catalog)) return;
    if (!removed.has(id)) {
      task.value = id;
      task.dispatchEvent(new Event("change"));
    }
    listOptions(id);
    populate(id);
    status.textContent = "Option published.";
  };

  }

  return {
    selectGroup(group) {
      return group.dataset.promptFields === task.value && (group.hasAttribute("data-prompt-custom") === published.has(task.value));
    },
    build(values) {
      const option = published.get(task.value);
      if (!option) return originalTemplates[task.value](values) + "\n\n" + "For theology and Bible teaching, ground claims in Scripture in context and distinguish the Seventh-day Adventist Church’s published Fundamental Beliefs from interpretation. Verify any Ellen G. White quotation in its original source. Flag uncertainty instead of inventing a citation.";
      return assemblePrompt(option, values);
    },
  };
}
