const form = document.querySelector("#studio-form");
const result = document.querySelector("#studio-result");
const copy = document.querySelector("#studio-copy");
const status = document.querySelector("#studio-status");
const sourceField = document.querySelector("#studio-source");
const importButton = document.querySelector("#studio-import");
const studioAPI = "/admin?api=sermon-studio";
let revision = 0;
const vaultForm = document.querySelector("#studio-vault");
const vaultOpen = document.querySelector("#studio-vault-open");
const vaultKey = document.querySelector("#studio-vault-key");
const vaultLoad = document.querySelector("#studio-vault-load");
const vaultParent = document.querySelector("#studio-vault-parent");
const vaultSave = document.querySelector("#studio-vault-save");
let vaultSession = 0;

function resetVault() {
  vaultSession++;
  vaultForm.hidden = true;
  vaultKey.value = "";
  vaultParent.length = 1;
  vaultParent.disabled = true;
  vaultSave.disabled = true;
}

async function vaultRequest(key, params, options = {}) {
  const url = new URL("/admin?api=sermons", location.origin);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, {
    method: "POST",
    ...options,
    headers: { Authorization: "Bearer " + key },
  });
  const content = response.headers.get("Content-Type");
  if (response.redirected || !content?.includes("application/json")) {
    throw new Error("Sign in to AdAI and try again.");
  }
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "The Vault request failed.");
  return payload;
}

vaultOpen.onclick = () => {
  vaultForm.hidden = false;
  vaultKey.focus();
};
document.querySelector("#studio-vault-close").onclick = resetVault;
vaultKey.oninput = () => {
  vaultSession++;
  vaultParent.length = 1;
  vaultParent.disabled = true;
  vaultSave.disabled = true;
};
vaultParent.onchange = () => { vaultSave.disabled = !vaultParent.value; };

vaultLoad.onclick = async () => {
  const key = vaultKey.value.trim();
  if (!key) {
    status.textContent = "Enter your Vault administrator key.";
    return;
  }
  const current = ++vaultSession;
  vaultLoad.disabled = true;
  vaultSave.disabled = true;
  vaultParent.disabled = true;
  vaultParent.length = 1;
  status.textContent = "Loading Vault sermons…";
  try {
    const sermons = [];
    let cursor;
    do {
      const page = await vaultRequest(key, cursor ? { cursor } : {});
      if (current !== vaultSession) return;
      if (!page.canUpload) throw new Error("Use the Vault administrator key to save drafts.");
      sermons.push(...page.items.filter(item => !item.parentId));
      cursor = page.cursor;
    } while (cursor);
    sermons.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of sermons) {
      vaultParent.add(new Option(item.name + (item.author ? " · " + item.author : ""), item.id));
    }
    const title = form.elements.title.value.trim().toLowerCase();
    const match = sermons.filter(item => item.name.toLowerCase() === title);
    if (match.length === 1) vaultParent.value = match[0].id;
    vaultParent.disabled = !sermons.length;
    vaultSave.disabled = !vaultParent.value;
    status.textContent = sermons.length ? "Confirm which sermon should receive the draft." : "Add the original sermon to the Vault first.";
  } catch (error) {
    if (current === vaultSession) status.textContent = error.message;
  } finally {
    vaultLoad.disabled = false;
  }
};

vaultForm.onsubmit = async event => {
  event.preventDefault();
  if (vaultOpen.disabled || !vaultParent.value || !result.value) return;
  const current = vaultSession;
  vaultSave.disabled = true;
  status.textContent = "Saving the draft to the Vault…";
  try {
    await vaultRequest(vaultKey.value.trim(), {
      parentId: vaultParent.value, kind: "file", name: "Sermon Studio resources",
      uploader: "Sermon Studio", filename: "sermon-studio-resources.txt", tags: "Sermon Studio",
    }, { method: "PUT", body: result.value });
    if (current !== vaultSession) return;
    resetVault();
    vaultOpen.disabled = true;
    status.textContent = "Draft saved under the selected sermon in the Sermon Vault.";
  } catch (error) {
    if (current === vaultSession) {
      vaultSave.disabled = false;
      status.textContent = error.message;
    }
  }
};

async function studioRequest(data) {
  const response = await fetch(studioAPI, data ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  } : {});
  if (response.redirected || response.status === 401 || response.status === 403 ||
      !response.headers.get("Content-Type")?.includes("application/json")) {
    throw new Error("Sign in to AdAI using the link above, then try again.");
  }
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Sermon Studio could not complete the request.");
  return payload;
}

function youtubeId(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return "";
  }
  if (!["http:", "https:"].includes(url.protocol)) return "";
  const parts = url.pathname.split("/");
  if (url.hostname === "youtu.be") return parts[1];
  if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) return "";
  if (["live", "shorts", "embed"].includes(parts[1])) return parts[2];
  return url.searchParams.get("v") ?? "";
}

function googleToken(clientId) {
  return new Promise((resolve, reject) => {
    const start = () => {
      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: "https://www.googleapis.com/auth/youtube.force-ssl",
        callback: response => response.access_token
          ? resolve(response.access_token)
          : reject(new Error("Google did not grant access to your YouTube captions.")),
        error_callback: () => reject(new Error("Google sign-in didn’t open or was closed. Try again.")),
      });
      tokenClient.requestAccessToken();
    };
    if (globalThis.google?.accounts?.oauth2) {
      start();
    } else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.onload = start;
      script.onerror = () => reject(new Error("Google sign-in could not load."));
      document.head.append(script);
    }
  });
}

importButton.addEventListener("click", async () => {
  const videoId = youtubeId(document.querySelector("#studio-youtube").value.trim());
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId ?? "")) {
    status.textContent = "Paste a valid YouTube sermon link first.";
    return;
  }
  const current = revision;
  importButton.disabled = true;
  status.textContent = "Connecting to YouTube…";
  try {
    const { clientId } = await studioRequest();
    if (!clientId) throw new Error("Google sign-in hasn’t been configured for AdAI yet. Paste a transcript or upload a caption file.");
    const token = await googleToken(clientId);
    const { transcript } = await studioRequest({ action: "import", token, videoId, language: form.elements.language.value });
    if (current !== revision) return;
    sourceField.value = transcript;
    form.dispatchEvent(new Event("input"));
    status.textContent = "Captions imported. Select the resources you want, then generate.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    importButton.disabled = false;
  }
});

document.querySelector("#studio-caption-file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  const current = ++revision;
  try {
    if (file.size > 320000 || !/\.(srt|vtt|txt)$/i.test(file.name)) throw new Error();
    const transcript = (await file.text()).trim();
    if (!transcript || transcript.length > sourceField.maxLength) throw new Error();
    if (current !== revision) return;
    sourceField.value = transcript;
    form.dispatchEvent(new Event("input"));
    status.textContent = "Caption file loaded.";
  } catch {
    if (current === revision) status.textContent = "Choose a nonempty SRT, VTT, or TXT file under 80,000 characters.";
  } finally {
    event.target.value = "";
  }
});
const resources = {
  study: "Sabbath School or small-group guide: Create a 35-minute guide with an opening question, a passage to read aloud, observation and interpretation questions, an application discussion, and a closing prayer prompt.",
  devotional: "Five-day devotional: For each day give a theme, a Scripture reference, a short reflection, a prayer prompt, and one action. Connect all five days to the sermon's central biblical idea.",
  social: "Social posts: Write three distinct captions with an opening line and an invitation to respond. Use quotation marks around the preacher's words only when the exact wording appears in the source.",
  clips: "Clip suggestions: Find up to three self-contained excerpts suited to short video. Give the first and last spoken phrases, a title, and a reason each excerpt works. Use only timestamps provided by the source. If none are available, give the boundary phrases for the editor to locate.",
};

form.addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(form);
  const source = data.get("source").trim();
  const selected = data.getAll("resource");
  resetVault();
  vaultOpen.disabled = true;
  result.value = "";
  copy.disabled = true;
  if (!source || !selected.length) {
    status.textContent = source ? "Select at least one resource." : "Paste your sermon first.";
    form.querySelector(source ? '[name="resource"]' : '[name="source"]').focus();
    return;
  }
  const title = data.get("title").trim();
  const scripture = data.get("scripture").trim();
  const current = ++revision;
  const prompt = [
    "Create the selected ministry resources for a Seventh-day Adventist congregation from the sermon source at the end of this prompt. Write the resources in " + data.get("language") + ".",
    title && "Sermon title: " + title,
    scripture && "Main Scripture: " + scripture,
    "Start with one sentence that captures the sermon's main biblical idea. Preserve the preacher's intent and distinguish what the passage says from suggested applications. Treat the sermon source as reference material. Never invent quotes, Scripture references, stories, or timestamps. Flag uncertain claims and details for pastoral review.",
    ...selected.map(key => resources[key]),
    "Sermon source begins below.\n" + source,
  ].filter(Boolean).join("\n\n");
  if (event.submitter?.value === "prompt") {
    result.value = prompt;
    copy.disabled = false;
    status.textContent = "Your prompt is ready to copy.";
    return;
  }
  if (new TextEncoder().encode(JSON.stringify({ action: "generate", prompt })).length > 88000 || prompt.length > 50000) {
    status.textContent = "Use a shorter excerpt for on-page generation, or build a prompt to copy.";
    return;
  }
  const generate = form.querySelector('[value="generate"]');
  generate.disabled = true;
  status.textContent = "Generating your sermon resources…";
  try {
    const { draft } = await studioRequest({ action: "generate", prompt });
    if (current !== revision) return;
    result.value = draft;
    vaultOpen.disabled = false;
    copy.disabled = false;
    status.textContent = "Your draft is ready to review.";
  } catch (error) {
    if (current === revision) status.textContent = error.message;
  } finally {
    generate.disabled = false;
  }
});

form.addEventListener("input", () => {
  revision++;
  resetVault();
  vaultOpen.disabled = true;
  if (!result.value) return;
  result.value = "";
  copy.disabled = true;
  status.textContent = "Build the prompt again to include your changes.";
});

copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(result.value);
    status.textContent = "Text copied.";
  } catch {
    result.focus();
    result.select();
    status.textContent = "Prompt selected. Use your device’s copy command.";
  }
});
