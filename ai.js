// OpenRouter-এর সাথে যোগাযোগ। অন্য সেবা ব্যবহার করতে চাইলে শুধু এই ফাইল বদলান।
const BASE = "https://openrouter.ai/api/v1";
const VERIFIER = "adda-pkce";

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function startLogin() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(VERIFIER, verifier);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const url = new URL("https://openrouter.ai/auth");
  url.searchParams.set("callback_url", location.origin + location.pathname);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  location.assign(url);
}

// OpenRouter থেকে ফিরে এলে code দিয়ে key নেওয়া হয়
export async function finishLogin() {
  const code = new URLSearchParams(location.search).get("code");
  if (!code) return null;
  history.replaceState(null, "", location.pathname);
  const verifier = sessionStorage.getItem(VERIFIER);
  sessionStorage.removeItem(VERIFIER);
  if (!verifier) throw new Error("login-lost");
  const res = await fetch(`${BASE}/auth/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: "S256" })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.key) throw new Error("login-failed");
  return data.key;
}

export async function listModels(paidIds) {
  const res = await fetch(`${BASE}/models`);
  const { data } = await res.json();
  const free = data.filter((m) => m.id.endsWith(":free")).map((m) => ({ id: m.id, name: m.name })).sort((a, b) => a.name.localeCompare(b.name));
  // আনুমানিক খরচ: প্রতি মেসেজে ২০০০ ইনপুট ও ২০০ আউটপুট টোকেন ধরে, ১০০০ মেসেজের হিসাব
  const paid = paidIds.map((id) => data.find((m) => m.id === id)).filter(Boolean)
    .map((m) => ({ id: m.id, name: m.name, per1000: (Number(m.pricing?.prompt) * 2000 + Number(m.pricing?.completion) * 200) * 1000 }));
  return { free, paid };
}

export class AIError extends Error {}

export async function chat({ apiKey, models, messages }) {
  let res, data;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 60000);
  try {
    res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      signal: abort.signal,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Title": "Adda" },
      body: JSON.stringify({ models, messages, temperature: 0.6, max_tokens: 1500, reasoning: { exclude: true, ...(models.every((m) => m.endsWith(":free")) ? {} : { effort: "low" }) } })
    });
    data = await res.json().catch(() => ({}));
  } catch {
    throw new AIError(navigator.onLine === false ? "ইন্টারনেট সংযোগ নেই।" : "সার্ভারে পৌঁছানো গেল না। একটু পরে আবার চেষ্টা করুন।");
  } finally {
    clearTimeout(timer);
  }
  const code = data.error?.code || res.status;
  const detail = String(data.error?.message || "");
  if (!res.ok || data.error) {
    if (/data policy|privacy/i.test(detail)) throw new AIError("আপনার গোপনীয়তা সেটিংসে কোনো ফ্রি মডেল মিলছে না। openrouter.ai/settings/privacy দেখুন, অথবা অন্য মডেল বেছে নিন।");
    if (code === 401) throw new AIError("সংযোগটি আর কাজ করছে না। সেটিংস থেকে আবার যুক্ত করুন।");
    if (code === 402) throw new AIError("OpenRouter-এ ক্রেডিট নেই বা শেষ। ক্রেডিট যোগ করুন, অথবা সেটিংস থেকে স্বয়ংক্রিয় (ফ্রি) বেছে নিন।");
    if (code === 429) throw new AIError("এখন সীমা শেষ বা মডেল ব্যস্ত। একটু পরে চেষ্টা করুন, অথবা অন্য মডেল বেছে নিন।");
    throw new AIError("এই মডেল এখন উত্তর দিচ্ছে না। অন্য মডেল বেছে নিন বা পরে চেষ্টা করুন।");
  }
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new AIError("মডেল ফাঁকা উত্তর দিয়েছে। আবার চেষ্টা করুন।");
  return text;
}
