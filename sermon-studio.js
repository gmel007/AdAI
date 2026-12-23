const form = document.querySelector("#studio-form");
const result = document.querySelector("#studio-result");
const copy = document.querySelector("#studio-copy");
const status = document.querySelector("#studio-status");
const resources = {
  study: "Sabbath School or small-group guide: Create a 35-minute guide with an opening question, a passage to read aloud, observation and interpretation questions, an application discussion, and a closing prayer prompt.",
  devotional: "Five-day devotional: For each day give a theme, a Scripture reference, a short reflection, a prayer prompt, and one action. Connect all five days to the sermon's central biblical idea.",
  social: "Social posts: Write three distinct captions with an opening line and an invitation to respond. Use quotation marks around the preacher's words only when the exact wording appears in the source.",
  clips: "Clip suggestions: Find up to three self-contained excerpts suited to short video. Give the first and last spoken phrases, a title, and a reason each excerpt works. Use only timestamps provided by the source. If none are available, give the boundary phrases for the editor to locate.",
};

form.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(form);
  const source = data.get("source").trim();
  const selected = data.getAll("resource");
  result.value = "";
  copy.disabled = true;
  if (!source || !selected.length) {
    status.textContent = source ? "Select at least one resource." : "Paste your sermon first.";
    form.querySelector(source ? '[name="resource"]' : '[name="source"]').focus();
    return;
  }
  const title = data.get("title").trim();
  const scripture = data.get("scripture").trim();
  result.value = [
    "Create the selected ministry resources for a Seventh-day Adventist congregation from the sermon source at the end of this prompt. Write the resources in " + data.get("language") + ".",
    title && "Sermon title: " + title,
    scripture && "Main Scripture: " + scripture,
    "Start with one sentence that captures the sermon's main biblical idea. Preserve the preacher's intent and distinguish what the passage says from suggested applications. Treat the sermon source as reference material. Never invent quotes, Scripture references, stories, or timestamps. Flag uncertain claims and details for pastoral review.",
    ...selected.map(key => resources[key]),
    "Sermon source begins below.\n" + source,
  ].filter(Boolean).join("\n\n");
  copy.disabled = false;
  status.textContent = "Your prompt is ready to copy.";
});

form.addEventListener("input", () => {
  if (!result.value) return;
  result.value = "";
  copy.disabled = true;
  status.textContent = "Build the prompt again to include your changes.";
});

copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(result.value);
    status.textContent = "Prompt copied.";
  } catch {
    result.focus();
    result.select();
    status.textContent = "Prompt selected. Use your device’s copy command.";
  }
});
