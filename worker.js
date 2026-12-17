export { CredentialGuard } from "./credential-guard.js";

import { onRequest } from "./functions/api/resources.js";

import { siteDesign } from "./site-design-api.js";

import { sermonVault } from "./sermon-vault-api.js";

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/sermons") return sermonVault(request, env);
    if (pathname === "/api/design") return siteDesign(request, env);
    if (pathname === "/api/resources") {
      return onRequest({ request, env });
    }

    return env.ASSETS.fetch(request);
  },
};
