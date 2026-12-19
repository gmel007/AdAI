import { normalizeDesign } from "./site-schema.js";
import { adminConfigured, checkCredential } from "./credential-guard.js";

const siteDesignDefaults = { key: "site-design-v1", initial: { text: {}, colors: {}, images: {} }, normalize: normalizeDesign };
const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data, status = 200) => Response.json(data, { status, headers });

export async function siteDesign(request, env, { key, initial, normalize } = siteDesignDefaults) {
  if (!env.RESOURCES) return reply({ error: "Publishing storage is unavailable." }, 503);

  try {
    if (request.method === "GET") {
      const stored = await env.RESOURCES.get(key, "json");
      return reply(stored ?? { design: initial, revision: null });
    }
    if (request.method !== "PUT") return reply({ error: "Method not allowed." }, 405);
    if (request.headers.get("Origin") !== new URL(request.url).origin) return reply({ error: "Origin rejected." }, 403);
    if (!adminConfigured(env)) return reply({ error: "The administrator key is not configured in Cloudflare." }, 503);
    const access = await checkCredential(request, env);
    if (access.status !== 200) return reply({ error: access.status === 429
      ? "Too many attempts. Try again in 15 minutes." : "Administrator access denied." }, access.status);
    if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
      return reply({ error: "JSON required." }, 415);
    }

    const reader = request.body?.getReader();
    if (!reader) return reply({ error: "A design is required." }, 400);
    const decoder = new TextDecoder();
    let size = 0;
    let body = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1_300_000) {
        await reader.cancel();
        return reply({ error: "The design is too large. Use smaller images." }, 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    let data;
    try { data = JSON.parse(body + decoder.decode()); } catch {
      return reply({ error: "Invalid design data." }, 400);
    }
    const design = normalize(data?.design);
    if (!design) return reply({ error: "Invalid settings." }, 400);

    const current = await env.RESOURCES.get(key, "json");
    if ((current?.revision ?? null) !== data.revision) {
      return reply({ error: "The published settings changed. Copy your draft, then reload the page." }, 409);
    }
    const revision = crypto.randomUUID();
    await env.RESOURCES.put(key, JSON.stringify({ design, revision }));
    return reply({ revision });
  } catch {
    return reply({ error: "Cloudflare could not complete the request. Try again shortly." }, 503);
  }
}
