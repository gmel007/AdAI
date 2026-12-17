import { checkCredential, vaultConfigured } from "./credential-guard.js";

const prefix = "sermon:v1:";
const maxBytes = 12 * 1024 * 1024;
const extensions = /\.(pdf|docx|md|txt|mp3|m4a)$/i;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data, status = 200) => Response.json(data, { status, headers });

export async function sermonVault(request, env) {
  if (!["POST", "PUT"].includes(request.method)) return reply({ error: "Method not allowed." }, 405);

  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin) return reply({ error: "Origin rejected." }, 403);
  if (!env.RESOURCES || !vaultConfigured(env)) {
    return reply({ error: "The Sermon vault password has not been configured." }, 503);
  }

  try {
    const access = await checkCredential(request, env, request.method === "PUT" ? "admin" : "vault");
    if (access.status !== 200) return reply({ error: access.status === 429
      ? "Too many attempts. Try again in 15 minutes." : "The access code or key was rejected." }, access.status);
    const { admin } = access;
    if (request.method === "PUT") return await upload(request, env.RESOURCES);

    const id = url.searchParams.get("id");
    if (id !== null) {
      if (!/^[0-9a-f-]{36}$/.test(id)) return reply({ error: "Sermon not found." }, 404);
      const { value, metadata } = await env.RESOURCES.getWithMetadata(prefix + id, "stream");
      if (!value || !metadata?.name) return reply({ error: "Sermon not found." }, 404);
      const filename = encodeURIComponent(metadata.name).replace(/['()*]/g, char =>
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
        id: entry.name.slice(prefix.length), name: entry.metadata.name, bytes: entry.metadata.bytes,
      })),
      cursor: page.list_complete ? null : page.cursor,
      canUpload: admin,
    });
  } catch {
    return reply({ error: "The vault is temporarily unavailable. Try again shortly." }, 503);
  }
}

async function upload(request, storage) {
  const name = new URL(request.url).searchParams.get("name")?.trim();
  if (!name || name.length > 175 || /[\/\\\x00-\x1f\x7f]/.test(name) || !extensions.test(name)) {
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
    if (size > maxBytes) {
      await reader.cancel();
      return reply({ error: "Sermon files must be 12 MB or smaller." }, 413);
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

  const id = crypto.randomUUID();
  await storage.put(prefix + id, buffer.buffer, { metadata: { name, bytes: size } });
  return reply({ id, name, bytes: size }, 201);
}
