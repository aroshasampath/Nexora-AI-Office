/** AES-256-GCM encryption for per-organization BYOK secrets using Web Crypto. */
async function deriveKey(secret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(plaintext: string, masterKey?: string): Promise<string> {
  if (!masterKey) return `plain:${plaintext}`;
  const key = await deriveKey(masterKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext));
  const toB64 = (buf: Uint8Array) => btoa(String.fromCharCode(...buf));
  return `enc:${toB64(iv)}:${toB64(new Uint8Array(ct))}`;
}

export async function decryptSecret(stored: string, masterKey?: string): Promise<string> {
  if (stored.startsWith("plain:")) return stored.slice(6);
  if (!stored.startsWith("enc:") || !masterKey) throw new Error("missing_byok_encryption_key");
  const [, ivB64, ctB64] = stored.split(":");
  if (!ivB64 || !ctB64) throw new Error("corrupt_encrypted_secret");
  const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const key = await deriveKey(masterKey);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivB64) }, key, fromB64(ctB64));
  return new TextDecoder().decode(pt);
}

