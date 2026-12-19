export { CredentialGuard } from "./credential-guard.js";

import { onRequest } from "./functions/api/resources.js";

import { siteDesign } from "./site-design-api.js";

import { sermonVault } from "./sermon-vault-api.js";

import { learning } from "./learning-api.js";

import { normalizePromptCatalog } from "./prompt-catalog.js";

const prompts = { key: "prompt-catalog-v1", initial: [], normalize: normalizePromptCatalog };

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/sermons") return sermonVault(request, env);
    if (pathname === "/api/learning") return learning(request, env);
    if (pathname === "/api/prompt-catalog") return siteDesign(request, env, prompts);
    if (pathname === "/api/design") return siteDesign(request, env);
    if (pathname === "/api/resources") {
      return onRequest({ request, env });
    }

    return env.ASSETS.fetch(request);
  },
};
