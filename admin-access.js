const issuer = "https://truelightventures.cloudflareaccess.com";
const audience = "3fbeabf0fe5f3ec8dfe2257a549b666cf268201e4f3cc3927918bf8ec481876c";
const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
let cachedKeys;
let expiresAt = 0;

function decode(part) {
  return Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), char => char.charCodeAt(0));
}

async function signingKeys() {
  if (cachedKeys && Date.now() < expiresAt) return cachedKeys;
  const response = await fetch(issuer + "/cdn-cgi/access/certs");
  if (!response.ok) throw new Error("Access signing keys unavailable");
  const result = await response.json();
  cachedKeys = result.keys;
  expiresAt = Date.now() + 5 * 60000;
  return cachedKeys;
}

export async function hasAdminAccess(request) {
  try {
    const token = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!token || token.length > 16000) return false;
    const pieces = token.split(".");
    if (pieces.length !== 3 || pieces.some(piece => !/^[\w-]+$/.test(piece))) return false;
    const [headerPart, claimsPart, signaturePart] = pieces;
    const decoder = new TextDecoder();
    const header = JSON.parse(decoder.decode(decode(headerPart)));
    const claims = JSON.parse(decoder.decode(decode(claimsPart)));
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== "RS256" || !header.kid || claims.iss !== issuer ||
        !Array.isArray(claims.aud) || !claims.aud.includes(audience) ||
        !Number.isFinite(claims.exp) || claims.exp <= now ||
        (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now)) ||
        typeof claims.email !== "string" || !claims.email) return false;
    const jwk = (await signingKeys()).find(key => key.kid === header.kid && key.kty === "RSA");
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
    return await crypto.subtle.verify(algorithm, key, decode(signaturePart),
      new TextEncoder().encode(headerPart + "." + claimsPart));
  } catch {
    return false;
  }
}
