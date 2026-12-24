import { checkCredential, vaultConfigured } from "./credential-guard.js";

const prefix = "sermon:v1:";
const maxBytes = 12 * 1024 * 1024;
const extensions = /\.(pdf|docx|md|txt|mp3|m4a)$/i;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const maxMetadataBytes = 950;
const reply = (data, status = 200) => Response.json(data, { status, headers });

export async function sermonVault(request, env) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return reply({ error: "Method not allowed." }, 405);

  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin) return reply({ error: "Origin rejected." }, 403);
  if (!env.RESOURCES || !vaultConfigured(env)) {
    return reply({ error: "The Sermon vault password has not been configured." }, 503);
  }

  try {
    const access = await checkCredential(request, env, request.method === "POST" ? "vault" : "admin");
    if (access.status !== 200) return reply({ error: access.status === 429
      ? "Too many attempts. Try again in 15 minutes." : "The access code or key was rejected." }, access.status);
    const { admin } = access;
    if (request.method === "PUT") return await addEntry(request, env.RESOURCES, url);

    const id = url.searchParams.get("id");
    if (request.method === "PATCH") {
      if (!admin) return reply({ error: "Administrator access is required." }, 403);
      return await editEntry(request, env.RESOURCES, url, id);
    }
    if (request.method === "DELETE") {
      if (!admin) return reply({ error: "Administrator access is required." }, 403);
      if (url.searchParams.get("confirmation") !== "delete") return reply({ error: "Type delete to confirm." }, 400);
      if (!id || !/^[0-9a-f-]{36}$/.test(id)) return reply({ error: "Sermon not found." }, 404);
      await env.RESOURCES.delete(prefix + id);
      return reply({ deleted: true });
    }
    if (id !== null) {
      if (!/^[0-9a-f-]{36}$/.test(id)) return reply({ error: "Sermon not found." }, 404);
      const { value, metadata } = await env.RESOURCES.getWithMetadata(prefix + id, "stream");
      if (!value || !metadata?.name) return reply({ error: "Sermon not found." }, 404);
      if (metadata.kind === "link") {
        const destination = await env.RESOURCES.get(prefix + id);
        if (!validLink(destination)) return reply({ error: "Sermon link not found." }, 404);
        return reply({ url: destination });
      }
      const filename = encodeURIComponent(metadata.filename ?? metadata.name).replace(/['()*]/g, char =>
        "%" + char.charCodeAt(0).toString(16).toUpperCase());
      return new Response(value, { headers: {
        ...headers,
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment; filename*=UTF-8''" + filename,
      } });
    }

    const cursor = url.searchParams.get("cursor");
    const page = await env.RESOURCES.list({ prefix, limit: 100, ...(cursor ? { cursor } : {}) });
    return reply({
      items: page.keys.filter(entry => entry.metadata?.name).map(entry => ({
        ...publicEntry(entry.name.slice(prefix.length), entry.metadata),
      })),
      cursor: page.list_complete ? null : page.cursor,
      canUpload: admin,
    });
  } catch {
    return reply({ error: "The vault is temporarily unavailable. Try again shortly." }, 503);
  }
}

function publicEntry(id, metadata) {
  const { name, filename, bytes, author, uploader, uploadedAt, scripture, tags = [], kind = "file", parentId } = metadata;
  return { id, name, filename, bytes, author, uploader, uploadedAt, scripture, tags, kind, parentId };
}

function validLink(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function addEntry(request, storage, url) {
  const parentId = url.searchParams.get("parentId");
  let parent;
  if (parentId !== null) {
    if (!/^[0-9a-f-]{36}$/.test(parentId) || url.searchParams.get("kind") !== "file") {
      return reply({ error: "Choose an original sermon for this file." }, 400);
    }
    const original = await storage.getWithMetadata(prefix + parentId, "stream");
    if (original.value) await original.value.cancel();
    parent = original.metadata;
    if (!original.value || !parent?.name || parent.parentId) {
      return reply({ error: "The original sermon is no longer available." }, 404);
    }
  }
  const author = parent ? parent.author || "Unknown author" : url.searchParams.get("author")?.trim();
  const uploader = url.searchParams.get("uploader")?.trim();
  const name = url.searchParams.get("name")?.trim();
  const kind = url.searchParams.get("kind") ?? "file";
  if (!author || !uploader || author.length > 100 || uploader.length > 100 || !name || name.length > 175) {
    return reply({ error: "Enter a title, author, and uploader within the field limits." }, 400);
  }
  const scripture = parent ? parent.scripture : url.searchParams.get("scripture")?.trim();
  if (scripture && scripture.length > 160) return reply({ error: "Use 160 characters or fewer for Scripture references." }, 400);
  const tags = readTags(url);
  if (!tags) return reply({ error: "Use up to eight tags of 32 characters each." }, 400);
  const metadata = { name, author, uploader, uploadedAt: new Date().toISOString(), kind, tags, ...(scripture ? { scripture } : {}), ...(parentId ? { parentId } : {}) };
  if (new TextEncoder().encode(JSON.stringify(metadata)).length > maxMetadataBytes) {
    return reply({ error: "Shorten the title, author, uploader name, tags, or Scripture references." }, 400);
  }

  const id = crypto.randomUUID();
  if (kind !== "link" && kind !== "file") return reply({ error: "Choose a file or an HTTPS link." }, 400);
  const filename = url.searchParams.get("filename")?.trim() || name;
  if (kind === "file" && (filename.length > 175 || /[\/\\\x00-\x1f\x7f]/.test(filename) || !extensions.test(filename))) {
    return reply({ error: "Choose a PDF, DOCX, Markdown, TXT, MP3, or M4A file." }, 400);
  }

  const reader = request.body?.getReader();
  if (!reader) return reply({ error: "Select a sermon file." }, 400);
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > (kind === "link" ? 8192 : maxBytes)) {
      await reader.cancel();
      return reply({ error: kind === "link" ? "The link is too long." : "Sermon files must be 12 MB or smaller." }, 413);
    }
    chunks.push(value);
  }
  if (!size) return reply({ error: "The selected file is empty." }, 400);

  const buffer = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }

  if (kind === "link") {
    const destination = new TextDecoder().decode(buffer).trim();
    if (!validLink(destination)) return reply({ error: "Enter a valid HTTPS link." }, 400);
    await storage.put(prefix + id, new URL(destination).href, { metadata });
    return reply(publicEntry(id, metadata), 201);
  }

  metadata.bytes = size;
  metadata.filename = filename;
  if (new TextEncoder().encode(JSON.stringify(metadata)).length > 1024) {
    return reply({ error: "Shorten the title, filename, author, uploader name, tags, or Scripture references." }, 400);
  }
  await storage.put(prefix + id, buffer.buffer, { metadata });
  return reply(publicEntry(id, metadata), 201);
}

function readTags(url) {
  const tags = (url.searchParams.get("tags") ?? "").split(",").map(tag => tag.trim()).filter(Boolean);
  if (tags.length > 8 || tags.some(tag => tag.length > 32)) return null;
  return [...new Map(tags.map(tag => [tag.toLowerCase(), tag])).values()];
}

async function editEntry(request, storage, url, id) {
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return reply({ error: "Sermon not found." }, 404);
  const name = url.searchParams.get("name")?.trim();
  const author = url.searchParams.get("author")?.trim();
  const scripture = url.searchParams.get("scripture")?.trim();
  if (scripture && scripture.length > 160) return reply({ error: "Use 160 characters or fewer for Scripture references." }, 400);
  const tags = readTags(url);
  if (!name || name.length > 175 || !author || author.length > 100) {
    return reply({ error: "Enter a title and author within the field limits." }, 400);
  }
  if (!tags) return reply({ error: "Use up to eight tags of 32 characters each." }, 400);

  const key = prefix + id;
  const { value, metadata } = await storage.getWithMetadata(key, "arrayBuffer");
  if (!value || !metadata?.name) return reply({ error: "Sermon not found." }, 404);
  const updated = { ...metadata, name, author, tags };
  if (scripture !== undefined) {
    if (scripture) updated.scripture = scripture;
    else delete updated.scripture;
  }
  let content = value;
  if (metadata.kind === "link") {
    const reader = request.body?.pipeThrough(new TextDecoderStream()).getReader();
    if (!reader) return reply({ error: "Enter a valid HTTPS link." }, 400);
    let destination = "";
    while (true) {
      const { value: part, done } = await reader.read();
      if (done) break;
      destination += part;
      if (destination.length > 2048) {
        await reader.cancel();
        return reply({ error: "The link is too long." }, 413);
      }
    }
    if (!validLink(destination.trim())) return reply({ error: "Enter a valid HTTPS link." }, 400);
    content = new URL(destination.trim()).href;
    if (!validLink(content)) return reply({ error: "The link is too long." }, 400);
  } else {
    updated.filename ??= metadata.name;
  }
  if (new TextEncoder().encode(JSON.stringify(updated)).length > 1024) {
    return reply({ error: "Shorten the title, author, tags, or Scripture references." }, 400);
  }
  await storage.put(key, content, { metadata: updated });
  return reply(publicEntry(id, updated));
}
