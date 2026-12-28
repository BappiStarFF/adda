// সব তথ্য এই ডিভাইসেই থাকে, PIN দিয়ে এনক্রিপ্ট করা (AES-GCM, PBKDF2)
const DB = "adda", STORE = "vault", KEY = "main";
const ITERATIONS = 600000;
const enc = new TextEncoder(), dec = new TextDecoder();

function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

const toB64 = (buf) => { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(pin, salt) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function seal(session, state) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, session.key, enc.encode(JSON.stringify(state)));
  return { app: "adda", v: 1, salt: toB64(session.salt), iv: toB64(iv), data: toB64(data) };
}

async function unseal(record, pin) {
  const salt = fromB64(record.salt);
  const key = await deriveKey(pin, salt);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(record.iv) }, key, fromB64(record.data));
  return { session: { key, salt }, state: JSON.parse(dec.decode(plain)) };
}

export const exists = async () => Boolean(await idb("readonly", (s) => s.get(KEY)));

export async function newSession(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt, key: await deriveKey(pin, salt) };
}

let queue = Promise.resolve();
export function save(session, state) {
  const run = queue.then(async () => {
    const record = await seal(session, state);
    await idb("readwrite", (s) => s.put(record, KEY));
  });
  queue = run.catch(() => {});
  return run;
}

export async function unlock(pin) {
  return unseal(await idb("readonly", (s) => s.get(KEY)), pin);
}

// ব্যাকআপে API key রাখা হয় না
export const backup = async (session, state) => JSON.stringify(await seal(session, { ...state, apiKey: "", googleKey: "" }));

export async function restore(fileText, pin) {
  const record = JSON.parse(fileText);
  if (record.app !== "adda") throw new Error("not-a-backup");
  const opened = await unseal(record, pin);
  await save(opened.session, opened.state);
  return opened;
}

export async function wipe() {
  await queue;
  await idb("readwrite", (s) => s.delete(KEY));
}
