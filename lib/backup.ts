// File format v1: version, salt, nonce, AES-GCM ciphertext and tag.
const codec = new TextEncoder();
const context = codec.encode("OrbitClear account backup v1");
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 12 || password.length > 256) throw Error("password");
  const material = await crypto.subtle.importKey(
    "raw",
    codec.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, hash: "SHA-256", iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function pack(capsule: string, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: context },
    await key(password, salt),
    codec.encode(capsule),
  );
  const file = new Uint8Array(29 + bytes.byteLength);
  file[0] = 1;
  file.set(salt, 1);
  file.set(iv, 17);
  file.set(new Uint8Array(bytes), 29);
  return file;
}
export async function unpack(file: Uint8Array<ArrayBuffer>, password: string) {
  if (file[0] !== 1 || file.length < 125 || file.length > 2048)
    throw Error("invalid");
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: file.slice(17, 29), additionalData: context },
    await key(password, file.slice(1, 17)),
    file.slice(29),
  );
  return new TextDecoder().decode(raw);
}
