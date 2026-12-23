export { CredentialGuard } from "./credential-guard.js";

import { onRequest } from "./functions/api/resources.js";
import { siteDesign } from "./site-design-api.js";
import { sermonVault } from "./sermon-vault-api.js";
import { learning } from "./learning-api.js";
import { normalizePromptCatalog } from "./prompt-catalog.js";
import { sermonStudio } from "./sermon-studio-api.js";
import { hasAdminAccess } from "./admin-access.js";
import { adminPage, adminVault } from "./admin-pages.generated.js";

const prompts = { key: "prompt-catalog-v1", initial: [], normalize: normalizePromptCatalog };
const endpoints = new Map([
  ["sermons", sermonVault],
  ["learning", learning],
  ["prompt-catalog", (request, env) => siteDesign(request, env, prompts)],
  ["design", siteDesign],
  ["resources", (request, env) => onRequest({ request, env })],
]);
const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const denied = () => Response.json({ error: "Cloudflare Access sign-in is required for this action." },
  { status: 403, headers: privateHeaders });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/admin") {
      if (!await hasAdminAccess(request)) return denied();
      const api = url.searchParams.get("api");
      if (api === "sermon-studio") return sermonStudio(request, env);
      if (api !== null) {
        const handler = endpoints.get(api);
        return handler ? handler(request, env) : new Response("Not found", { status: 404 });
      }
      if (request.method !== "GET" && request.method !== "HEAD") return denied();
      return new Response(request.method === "HEAD" ? null
        : url.searchParams.get("view") === "vault" ? adminVault : adminPage, {
        headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8", "X-Frame-Options": "SAMEORIGIN" },
      });
    }
    if (url.pathname.startsWith("/api/")) {
      const name = url.pathname.slice(5);
      const handler = endpoints.get(name);
      if (!handler) return new Response("Not found", { status: 404 });
      if (name === "sermons" ? request.method !== "POST" : request.method !== "GET") return denied();
      return handler(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
