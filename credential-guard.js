const attemptLimit = 5;
const windowMs = 15 * 60 * 1000;

export function adminConfigured(env) {
  return typeof env.ADMIN_TOKEN === "string" && env.ADMIN_TOKEN.length >= 4 &&
    env.ADMIN_TOKEN !== env.SERMON_VAULT_PASSWORD;
}

export function vaultConfigured(env) {
  return typeof env.SERMON_VAULT_PASSWORD === "string" &&
    (/^[0-9]{4}$/.test(env.SERMON_VAULT_PASSWORD) || env.SERMON_VAULT_PASSWORD.length >= 32);
}

export async function checkCredential(request, env, mode = "admin") {
  const header = request.headers.get("Authorization") || "";
  const key = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (key.length < 4 || key.length > 512) return { status: 401 };
  if (!env.CREDENTIAL_GUARD) return { status: 503 };

  const guard = env.CREDENTIAL_GUARD.get(env.CREDENTIAL_GUARD.idFromName(mode));
  const response = await guard.fetch("https://credential-guard.internal/", {
    method: "POST",
    body: JSON.stringify({ key, mode }),
  });
  return response.json();
}

async function matches(input, expected) {
  const hash = value => crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const [actual, wanted] = await Promise.all([hash(input), hash(expected)]);
  const a = new Uint8Array(actual);
  const b = new Uint8Array(wanted);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export class CredentialGuard {
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
  }

  async fetch(request) {
    const { key, mode } = await request.json();
    const admin = adminConfigured(this.env) && await matches(key, this.env.ADMIN_TOKEN);
    const reader = mode === "vault" && vaultConfigured(this.env) &&
      await matches(key, this.env.SERMON_VAULT_PASSWORD);

    const result = await this.storage.transaction(async transaction => {
      const now = Date.now();
      const failures = (await transaction.get("failures") ?? [])
        .filter(time => time > now - windowMs);
      if (failures.length >= attemptLimit) return { status: 429 };
      if (admin || reader) return { status: 200, admin };
      failures.push(now);
      await transaction.put("failures", failures);
      return { status: 401 };
    });
    return Response.json(result);
  }
}
