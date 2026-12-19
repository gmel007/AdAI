export function normalizePromptCatalog(value) {
  const options = Array.isArray(value) ? value : value?.options;
  const order = Array.isArray(value) ? [] : value?.order;
  const removed = Array.isArray(value) ? [] : value?.removed;
  if (!Array.isArray(options) || options.length > 50 || !validIds(order) || !validIds(removed)) return null;
  const ids = new Set();
  const catalog = [];
  for (const option of options) {
    const { id, title, instructions, fields } = option ?? {};
    if (typeof id !== "string" || !/^[a-z0-9-]{1,50}$/.test(id) || ids.has(id) ||
        !validText(title, 80) || !validText(instructions, 3000) ||
        !Array.isArray(fields) || fields.length < 1 || fields.length > 10) return null;
    ids.add(id);
    const cleanFields = [];
    for (const field of fields) {
      const { label, kind, required, choices } = field ?? {};
      if (!validText(label, 100) || !["text", "textarea", "select"].includes(kind) ||
          typeof required !== "boolean" || !Array.isArray(choices) ||
          (kind === "select" && (!choices.length || choices.length > 15 ||
            choices.some(choice => !validText(choice, 100))))) return null;
      cleanFields.push({ label: label.trim(), kind, required,
        choices: kind === "select" ? choices.map(choice => choice.trim()) : [] });
    }
    catalog.push({ id, title: title.trim(), instructions: instructions.trim(), fields: cleanFields });
  }
  return { options: catalog, order: [...order], removed: [...removed] };
}

function validIds(ids) {
  return Array.isArray(ids) && ids.length <= 57 && new Set(ids).size === ids.length &&
    ids.every(id => typeof id === "string" && /^[a-z0-9-]{1,50}$/.test(id));
}

export function promptMenuOrder(catalog, knownIds) {
  const known = new Set(knownIds);
  return [...new Set([...catalog.order.filter(id => known.has(id)), ...knownIds])];
}

function validText(value, max) {
  return typeof value === "string" && value.length <= max && !!value.trim();
}

export function buildCustomPrompt(option, values) {
  const answers = option.fields.flatMap((field, index) => {
    const answer = values["custom-" + index];
    return answer ? [field.label + ": " + answer] : [];
  });
  return [option.instructions, answers.length ? "Details to use:\n" + answers.join("\n") : "",
    "Flag important missing details for me to confirm."].filter(Boolean).join("\n\n");
}
