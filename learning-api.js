import { adminConfigured, checkCredential } from "./credential-guard.js";

const prefix = "learning:v1:";
const idPattern = /^\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data, status = 200) => Response.json(data, { status, headers });

export async function learning(request, env) {
  if (!env.RESOURCES) return reply({ error: "Posts storage is unavailable." }, 503);
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (id !== null && !idPattern.test(id)) return reply({ error: "Post not found." }, 404);
  try {
    if (request.method === "GET") {
      if (id) {
        const post = await env.RESOURCES.get(prefix + id, "json");
        return post ? reply(post) : reply({ error: "Post not found." }, 404);
      }
      const cursor = url.searchParams.get("cursor");
      const result = await env.RESOURCES.list({ prefix, limit: 12, ...(cursor ? { cursor } : {}) });
      return reply({
        posts: result.keys.filter(entry => entry.metadata?.title).map(entry => ({
          id: entry.name.slice(prefix.length), ...entry.metadata,
        })),
        cursor: result.list_complete ? null : result.cursor,
      });
    }

    if (request.method !== "PUT") return reply({ error: "Method not allowed." }, 405);
    if (!id) return reply({ error: "A post ID is required." }, 400);
    if (request.headers.get("Origin") !== url.origin) return reply({ error: "Origin rejected." }, 403);
    if (!adminConfigured(env)) return reply({ error: "The administrator key is not configured in Cloudflare." }, 503);
    const access = await checkCredential(request, env);
    if (access.status !== 200) return reply({ error: "Administrator access denied." }, access.status);

    if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
      return reply({ error: "JSON required." }, 415);
    }
    const reader = request.body?.getReader();
    if (!reader) return reply({ error: "A post is required." }, 400);
    const decoder = new TextDecoder();
    let size = 0;
    let body = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 100000) {
        await reader.cancel();
        return reply({ error: "The post is too long." }, 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    let data;
    try { data = JSON.parse(body + decoder.decode()); } catch {
      return reply({ error: "Invalid post." }, 400);
    }
    const fields = {};
    for (const [name, max] of [["title", 120], ["author", 80], ["summary", 220], ["body", 12000]]) {
      const value = typeof data?.[name] === "string" ? data[name].trim() : "";
      if (!value || value.length > max) return reply({ error: "Complete all fields within their character limits." }, 400);
      fields[name] = value;
    }
    const { title, author, summary } = fields;
    const existing = await env.RESOURCES.get(prefix + id, "json");
    if (existing) {
      if (existing.revision !== data.revision) {
        if (Object.keys(fields).every(field => existing[field] === fields[field])) return reply(existing);
        return reply({ error: "This post changed since you opened it. Copy your draft and reopen the post." }, 409);
      }
    } else if (data.revision) {
      return reply({ error: "Could not locate the published post to update." }, 409);
    }

    const timestamp = 9999999999999 - Number(id.slice(0, 13));
    if (!existing && Math.abs(Date.now() - timestamp) > 7 * 86400000) {
      return reply({ error: "This draft is out of date. Reload the page and try again." }, 400);
    }
    const publishedAt = existing?.publishedAt ?? new Date().toISOString();
    const metadata = { title, author, summary, publishedAt };
    if (new TextEncoder().encode(JSON.stringify(metadata)).length > 1024) {
      return reply({ error: "Shorten the title, author, or summary." }, 400);
    }
    const post = { id, ...fields, publishedAt, revision: crypto.randomUUID() };
    await env.RESOURCES.put(prefix + id, JSON.stringify(post), { metadata });
    return reply(post, existing ? 200 : 201);
  } catch {
    return reply({ error: "Posts are temporarily unavailable." }, 503);
  }
}
