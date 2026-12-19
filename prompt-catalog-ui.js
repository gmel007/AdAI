import { buildCustomPrompt, normalizePromptCatalog } from "./prompt-catalog.js";

const instructions = {
  announcement: "Write a warm, clear church announcement for the audience and format provided. Preserve dates, times, locations, and signup instructions. For websites, include a short headline and scannable event details.",
  discussion: "Prepare the requested number of open-ended discussion questions. Move from observation to interpretation to practical application. Cite specific verses where relevant and flag claims that need checking.",
  agenda: "Draft a timed church meeting agenda. Leave room for prayer and an action review. Label updates, discussions, and decisions, and leave space for owners and deadlines.",
  sermon: "Help prepare a sermon on the passage and focus provided. Distinguish textual observations from interpretation and suggestions. Offer an outline and flag claims and quotes that need checking.",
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
  const status = get("prompt-admin-status");
  const publish = get("prompt-admin-publish");
  const token = get("prompt-admin-token");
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

  function enterCatalog(catalog) {
    published = new Map(catalog.map(option => [option.id, option]));
    const active = task.value;
    for (const group of form.querySelectorAll("[data-prompt-custom]")) group.remove();
    for (const option of task.options) option.hidden = published.has(option.value);
    for (const option of [...task.querySelectorAll("[data-prompt-custom]")]) option.remove();

    for (const option of published.values()) {
      const original = [...task.options].find(item => item.value === option.id);
      if (original) {
        original.hidden = false;
        original.textContent = option.title;
      } else {
        const choice = new Option(option.title, option.id);
        choice.dataset.promptCustom = "";
        task.add(choice);
      }

      const group = node("fieldset");
      group.dataset.promptFields = option.id;
      group.dataset.promptCustom = "";
      group.append(node("legend", option.title));
      option.fields.forEach((field, index) => {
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
    remove.onclick = () => { row.remove(); dirty = true; };
    row.append(remove);
    row.read = () => ({
      label: label.value, kind: kind.value, required: required.checked,
      choices: kind.value === "select" ? choices.value.split("\n").map(value => value.trim()).filter(Boolean) : [],
    });
    rows.append(row);
  }

  function populate(id) {
    editing = published.get(id) ?? defaults.get(id) ?? { id: crypto.randomUUID(), title: "", instructions: "", fields: [] };
    get("prompt-admin-title").value = editing.title;
    get("prompt-admin-instructions").value = editing.instructions;
    rows.replaceChildren();
    if (editing.fields.length) editing.fields.forEach(fieldRow);
    else fieldRow();
    dirty = false;
  }

  function listOptions(id = "") {
    picker.replaceChildren(new Option("Create a new option", ""));
    for (const option of new Map([...defaults, ...published]).values()) picker.add(new Option(option.title, option.id));
    picker.value = id;
  }

  get("manage-prompts").onclick = async () => {
    await initial;
    if (!loaded) await read();
    if (!dirty) {
      listOptions(task.value);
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
  };
  get("prompt-admin-add-field").onclick = () => {
    if (rows.children.length >= 10) { status.textContent = "Each option can have up to 10 questions."; return; }
    fieldRow();
    dirty = true;
  };
  get("close-prompt-admin").onclick = () => { if (!publish.disabled) dialog.close(); };
  dialog.addEventListener("cancel", event => { if (publish.disabled) event.preventDefault(); });
  dialog.addEventListener("close", () => { token.value = ""; });
  formOptions.addEventListener("input", event => { if (event.target !== token) dirty = true; });
  formOptions.onsubmit = async event => {
    event.preventDefault();
    if (!loaded) { status.textContent = "Publishing storage is unavailable."; return; }
    if (!token.value) { status.textContent = "Enter your administrator key."; token.focus(); return; }

    const draft = new Map(published);
    draft.set(editing.id, {
      id: editing.id,
      title: get("prompt-admin-title").value,
      instructions: get("prompt-admin-instructions").value,
      fields: [...rows.children].map(row => row.read()),
    });
    const catalog = normalizePromptCatalog([...draft.values()]);
    if (!catalog) { status.textContent = "Check the option name, instructions, and questions. Dropdowns need 1–15 choices."; return; }
    const key = token.value;
    token.value = "";
    publish.disabled = true;
    status.textContent = "Publishing…";
    try {
      const response = await fetch("/api/prompt-catalog", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({ design: catalog, revision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not publish the option.");
      revision = result.revision;
      enterCatalog(catalog);
      task.value = editing.id;
      task.dispatchEvent(new Event("change"));
      listOptions(editing.id);
      populate(editing.id);
      status.textContent = "Option published.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      publish.disabled = false;
    }
  };

  return {
    selectGroup(group) {
      return group.dataset.promptFields === task.value && (group.hasAttribute("data-prompt-custom") === published.has(task.value));
    },
    build(values) {
      const option = published.get(task.value);
      return option ? buildCustomPrompt(option, values) : originalTemplates[task.value](values);
    },
  };
}
