// ইংরেজি উত্তরকে কথ্য বাংলায় রূপান্তর, নিজের শব্দকোষ সহ
import * as ai from "./ai.js";

// প্রতি লাইনে: english = বাংলা
export function parseGlossary(text) {
  return String(text || "").split("\n").map((line) => {
    const i = line.indexOf("=");
    return i < 0 ? null : [line.slice(0, i).trim(), line.slice(i + 1).trim()];
  }).filter((p) => p && p[0] && p[1]);
}

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// পুরো বাক্য শব্দকোষে থাকলে সেটাই হুবহু ব্যবহার হয়
export const exactPhrase = (english, glossary) => glossary.find(([en]) => norm(en) && norm(en) === norm(english))?.[1] || null;

export function translatorMessages(english, { glossary, form, lang, userText }) {
  const isBanglish = lang === "banglish";
  const you = isBanglish ? (form === "tumi" ? "tumi" : "apni") : (form === "tumi" ? "তুমি" : "আপনি");
  const script = isBanglish ? "Bangladeshi Banglish (Bangla words typed in English letters, never Hindi)" : "Bangladeshi Bangla in Bangla script";
  const style = isBanglish
    ? `"Not at all, what's up?" -> ${form === "tumi" ? "arey na na. bolo, ki khobor?" : "arey na na. bolun, ki khobor?"}
"I just woke up." -> ei matro ghum theke uthlam.
"Take care." -> ${form === "tumi" ? "bhalo theko." : "bhalo thakben."}`
    : `"Not at all, what's up?" -> ${form === "tumi" ? "আরে না না। বলো, কী খবর?" : "আরে না না। বলুন, কী খবর?"}
"I just woke up." -> এইমাত্র ঘুম থেকে উঠলাম।
"Take care." -> ${form === "tumi" ? "ভালো থেকো।" : "ভালো থাকবেন।"}`;
  const terms = glossary.map(([en, bn]) => `${en} = ${bn}`).join("\n");
  return [
    { role: "system", content: `You rewrite one English chat message as a young person in Bangladesh would naturally type it, in ${script}. Do not translate word for word: keep the meaning, mood and length, and use everyday spoken phrasing. Address the reader as "${you}". Add nothing and drop nothing. Keep numbers, names and emoji. Never answer the message. Output only the rewritten message.

Style:
${style}
${terms ? "\nAlways use these user-approved equivalents:\n" + terms : ""}` },
    { role: "user", content: `They had written: ${String(userText || "").slice(0, 300)}\nRewrite this message: ${english}` }
  ];
}

export async function viaGoogle(english, key, glossary) {
  let html = toHtml(english);
  const kept = [];
  for (const [en, bn] of [...glossary].sort((a, b) => b[0].length - a[0].length)) {
    html = html.replace(new RegExp(`(?<![A-Za-z])${esc(toHtml(en))}(?![A-Za-z])`, "gi"), () => `\u0001${kept.push(bn) - 1}\u0001`);
  }
  html = html.replace(/\u0001(\d+)\u0001/g, (_, i) => `<span translate="no">${toHtml(kept[i])}</span>`);
  let res, data;
  try {
    res = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(key)}`, {
      method: "POST",
      referrerPolicy: "origin", // ওয়েবসাইট-সীমিত key-এর জন্য দরকার
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: html, source: "en", target: "bn", format: "html" })
    });
    data = await res.json();
  } catch {
    throw new ai.AIError("Google Translate-এ পৌঁছানো গেল না।");
  }
  const out = data?.data?.translations?.[0]?.translatedText;
  if (!res.ok || !out) throw new ai.AIError("Google Translate কাজ করল না। সেটিংসে key, API চালু আছে কি না আর বিলিং দেখুন।");
  return new DOMParser().parseFromString(out, "text/html").body.textContent.trim();
}