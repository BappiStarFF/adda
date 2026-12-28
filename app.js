import { CONFIG } from "./config.js";
import * as store from "./store.js";
import * as ai from "./ai.js";
import { parseGlossary, exactPhrase, translatorMessages, viaGoogle } from "./translate.js";
import { createCompanion, routine, dhakaNow, phaseOf, buildSystemPrompt, parseReply, applyMemory, isCrisis, isBadReply, replyLanguage, addressForm } from "./companion.js";

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

let session = null, state = null, pendingKey = null, loginError = "", busy = false;

for (const [k, v] of Object.entries(CONFIG.theme)) document.documentElement.style.setProperty(k, v);

function show(name) {
  for (const s of ["setup", "lock", "connect", "chat"]) $(`#screen-${s}`).hidden = s !== name;
}

const persist = () => store.save(session, state).catch(() => addNote("এই ডিভাইসে সংরক্ষণ করা গেল না। জায়গা খালি আছে কি দেখুন।"));

/* ---------- শুরু ---------- */
async function boot() {
  for (const [value, label] of Object.entries(CONFIG.jobs)) $("select[name=job]").append(new Option(label, value));
  for (const d of CONFIG.districts) $("select[name=district]").append(new Option(d, d));
  if (!window.isSecureContext || !crypto.subtle) { document.body.replaceChildren(el("p", "page", "অ্যাপটি নিরাপদ (https) ঠিকানায় খুলুন।")); return; }
  // একই সময়ে দুই ট্যাবে খোলা থাকলে তথ্য নষ্ট হতে পারে
  if (navigator.locks) {
    const free = await new Promise((done) => navigator.locks.request("adda-tab", { ifAvailable: true }, (lock) => { done(Boolean(lock)); return lock ? new Promise(() => {}) : undefined; }));
    if (!free) { document.body.replaceChildren(el("p", "page", "আড্ডা অন্য ট্যাবে খোলা আছে। ওই ট্যাব ব্যবহার করুন।")); return; }
  }
  try { pendingKey = await ai.finishLogin(); }
  catch { loginError = "যুক্ত করা গেল না। আবার চেষ্টা করুন বা key নিজে বসান।"; }
  show((await store.exists()) ? "lock" : "setup");
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}

async function enter() {
  navigator.storage?.persist?.().catch(() => {});
  if (pendingKey) { state.apiKey = pendingKey; pendingKey = null; await persist(); }
  if (!state.apiKey) { openConnect(); return; }
  show("chat");
  render();
}

$("#setup-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f));
  if (v.pin !== v.pin2) { $("#setup-error").textContent = "দুই PIN মিলছে না।"; return; }
  if (Number(v.age) < 18) { $("#setup-error").textContent = "অ্যাপটি শুধু ১৮ বা তার বেশি বয়সীদের জন্য।"; return; }
  f.querySelector("button").disabled = true;
  const profile = { name: v.name.trim(), age: Number(v.age), gender: v.gender, job: v.job, district: v.district };
  session = await store.newSession(v.pin);
  state = { profile, companion: createCompanion(profile, v.companionGender), settings: { romance: false, sulk: true, model: CONFIG.defaultModel }, apiKey: "", messages: [], memory: [], today: [], usage: { day: "", count: 0 }, crisisAt: 0, underage: false };
  await persist();
  f.reset();
  f.querySelector("button").disabled = false;
  await enter();
});

$("#lock-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, button = f.querySelector("button");
  button.disabled = true;
  $("#lock-error").textContent = "";
  try {
    ({ session, state } = await store.unlock(f.pin.value));
    f.reset();
    await enter();
  } catch { $("#lock-error").textContent = "PIN মিলছে না।"; }
  button.disabled = false;
});

$("#restore-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    ({ session, state } = await store.restore(await f.file.files[0].text(), f.pin.value));
    f.reset();
    await enter();
  } catch { $("#restore-error").textContent = "ফেরত আনা গেল না। ফাইল ও PIN দেখে আবার চেষ্টা করুন।"; }
});

async function wipeAll() {
  if (!confirm("সব চ্যাট, স্মৃতি ও সংযোগ স্থায়ীভাবে মুছে যাবে। মুছবেন?")) return;
  await store.wipe();
  location.reload();
}
$("#forgot").addEventListener("click", wipeAll);
$("#wipe").addEventListener("click", wipeAll);

function openConnect() {
  $("#connect-error").textContent = loginError;
  $("#connect-back").hidden = !state.apiKey;
  show("connect");
}
$("#connect-back").addEventListener("click", () => { show("chat"); render(); });
$("#connect").addEventListener("click", () => ai.startLogin());
$("#key-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  state.apiKey = e.target.key.value.trim();
  e.target.reset();
  await persist();
  await enter();
});

/* ---------- চ্যাট ---------- */
const timeLabel = (t) => new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(t);

function header() {
  const now = dhakaNow(), c = state.companion;
  $("#who-name").textContent = c.nameBn;
  $("#who-activity").textContent = routine(c).bn;
  $("#sky").dataset.phase = phaseOf(now.hour);
}

function addNote(text, retry) {
  const note = el("p", "note", text);
  if (retry) { const b = el("button", "", "আবার চেষ্টা"); b.addEventListener("click", () => { note.remove(); reply(); }); note.append(" ", b); }
  $("#log").append(note);
  note.scrollIntoView({ block: "end" });
}

function bubble(m) {
  const b = el("div", `msg ${m.r === "u" ? "mine" : "theirs"}`);
  b.append(el("p", "", m.c), el("time", "", timeLabel(m.t)));
  return b;
}

function showCrisis() {
  const box = $("#crisis");
  const active = state.crisisAt && Date.now() - state.crisisAt < 24 * 3600e3;
  box.hidden = !active;
  if (!active) return;
  const card = el("details");
  card.open = true;
  card.append(el("summary", "", "সাহায্যের নম্বর"), el("p", "", "আপনি একা নন। বিপদ মনে হলে এখনই কাউকে ফোন করুন, আর কাছের কাউকে পাশে ডাকুন।"));
  box.replaceChildren(card);
  for (const h of CONFIG.helplines) {
    const a = el("a", "", `${h.name}: ${h.number}`);
    a.href = `tel:${h.number.replace(/-/g, "")}`;
    const line = el("p");
    line.append(a, ` (${h.note})`);
    card.append(line);
  }
}

function lockIfUnderage() {
  const blocked = Boolean(state.underage);
  $("#input").disabled = blocked;
  $("#send").disabled = blocked || busy;
  if (blocked) addNote("এই অ্যাপ শুধু প্রাপ্তবয়স্কদের জন্য, তাই চ্যাট বন্ধ করা হয়েছে। বিশ্বস্ত কোনো বড় মানুষের সাথে কথা বলুন।");
}

function render() {
  header();
  showCrisis();
  const log = $("#log");
  log.replaceChildren();
  if (!state.messages.length) log.append(el("p", "empty", `${state.companion.nameBn} আপনার কাছে এখনো অপরিচিত। একটা "হাই" দিয়ে শুরু করুন।`));
  for (const m of state.messages.slice(-200)) log.append(bubble(m));
  log.scrollTop = log.scrollHeight;
  lockIfUnderage();
  if (state.messages.at(-1)?.r === "u" && !busy) addNote("শেষ মেসেজের উত্তর আসেনি।", true);
}

const engine = () => state.settings.translate || "ai";
const modelList = (chosen) => !chosen || chosen === "auto" || chosen === "openrouter/free" ? [...CONFIG.autoModels] : [chosen];

// ইংরেজি উত্তর পর্দায় যাওয়ার আগে বাংলায় রূপান্তর
async function toBangla(mine, english, lang) {
  const glossary = parseGlossary(mine.settings.glossary);
  if (engine() === "google") {
    if (!mine.googleKey) throw new ai.AIError("সেটিংসে Google Translate key দিন, অথবা রূপান্তরের অন্য উপায় বেছে নিন।");
    return exactPhrase(english, glossary) || viaGoogle(english, mine.googleKey, glossary);
  }
  // বাংলা অক্ষরে লেখা এন্ট্রি বাংলার জন্য, ইংরেজি অক্ষরে লেখা এন্ট্রি Banglish-এর জন্য
  const exact = exactPhrase(english, glossary);
  if (exact && /[\u0980-\u09FF]/.test(exact) === (lang === "bn")) return exact;
  const userText = mine.messages.at(-1).c;
  let list = modelList(mine.settings.trModel);
  for (let attempt = 0; attempt < 2; attempt++) {
    mine.usage.count++;
    const raw = await ai.chat({ apiKey: mine.apiKey, models: list, messages: translatorMessages(english, { glossary, form: addressForm(mine.messages), lang, userText }) });
    const { text } = parseReply(raw);
    if (!isBadReply(text, mine.messages, lang)) return text;
    if (list.length > 1) list = [...list.slice(1), list[0]];
  }
  throw new ai.AIError("বাংলায় ঠিকমতো রূপান্তর করা গেল না। আবার চেষ্টা করুন।");
}

async function reply() {
  if (busy || state.underage || state.messages.at(-1)?.r !== "u") return;
  busy = true;
  $("#send").disabled = true;
  const typing = el("p", "typing", `${state.companion.nameBn} লিখছে…`);
  $("#log").append(typing);
  typing.scrollIntoView({ block: "end" });
  const mine = state;
  try {
    const lang = replyLanguage(mine.messages);
    const translating = engine() !== "off" && lang !== "en";
    const draftLang = translating ? "en" : undefined;
    const messages = [
      { role: "system", content: buildSystemPrompt(mine, new Date(), draftLang) },
      ...mine.messages.slice(-20).map((m) => ({ role: m.r === "u" ? "user" : "assistant", content: (translating && m.en) || m.c }))
    ];
    const day = new Date().toISOString().slice(0, 10);
    if (mine.usage.day !== day) mine.usage = { day, count: 0 };
    mine.usage.count++;
    // ভাঙা উত্তর এলে পরের মডেল দিয়ে আরেকবার চেষ্টা
    let list = modelList(mine.settings.model);
    let text = "", mem = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) mine.usage.count++;
      ({ text, mem } = parseReply(await ai.chat({ apiKey: mine.apiKey, models: list, messages })));
      if (!isBadReply(text, mine.messages, draftLang)) break;
      text = "";
      if (list.length > 1) list = [...list.slice(1), list[0]];
    }
    if (!text) throw new ai.AIError("ঠিকঠাক উত্তর পাওয়া গেল না। আবার চেষ্টা করুন বা সেটিংস থেকে মডেল বদলান।");
    const message = { r: "a", c: text, t: Date.now() };
    if (translating) { message.en = text; message.c = await toBangla(mine, text, lang); }
    mine.messages.push(message);
    mine.messages = mine.messages.slice(-3000);
    applyMemory(mine, mem);
    typing.remove();
    $("#log").append(bubble(message));
    $("#log").lastChild.scrollIntoView({ block: "end" });
    header();
    lockIfUnderage();
  } catch (err) {
    typing.remove();
    addNote(err instanceof ai.AIError ? err.message : "কিছু একটা সমস্যা হয়েছে।", true);
  }
  busy = false;
  $("#send").disabled = Boolean(mine.underage);
  await persist();
}

$("#composer").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#input"), text = input.value.trim();
  if (!text || busy || state.underage) return;
  input.value = "";
  $("#log").querySelectorAll(".empty, .note").forEach((n) => n.remove());
  const message = { r: "u", c: text, t: Date.now() };
  state.messages.push(message);
  busy = true; // সংরক্ষণের ফাঁকে যেন দ্বিতীয় মেসেজ না যায়
  $("#send").disabled = true;
  $("#log").append(bubble(message));
  if (isCrisis(text)) { state.crisisAt = Date.now(); showCrisis(); }
  await persist();
  busy = false;
  await reply();
});

$("#input").addEventListener("keydown", (e) => {
  // কম্পিউটারে Enter দিলে পাঠায়, Shift+Enter নতুন লাইন
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); $("#composer").requestSubmit(); }
});
setInterval(() => { if (state && !$("#screen-chat").hidden) header(); }, 60000);

/* ---------- সেটিংস ---------- */
$("#clear-chat").addEventListener("click", async () => {
  if (busy || !confirm("সব মেসেজ ও সাম্প্রতিক নোট মুছবেন? স্থায়ী স্মৃতি থাকবে।")) return;
  state.messages = [];
  state.today = [];
  await persist();
  $("#settings").close();
  render();
});
function renderMemory() {
  const list = $("#memory");
  list.replaceChildren();
  const labels = { user: "আপনার কথা", companion: "সঙ্গীর কথা", shared: "একসাথের স্মৃতি", today: "সাম্প্রতিক" };
  const items = [...state.memory, ...state.today];
  if (!items.length) list.append(el("li", "hint", "এখনো কিছু মনে রাখা হয়নি।"));
  for (const item of items) {
    const li = el("li");
    const input = el("input");
    input.value = item.text;
    input.setAttribute("aria-label", labels[item.kind]);
    input.addEventListener("change", () => { item.text = input.value.trim().slice(0, 200) || item.text; input.value = item.text; persist(); });
    const del = el("button", "", "মুছুন");
    del.addEventListener("click", () => {
      state.memory = state.memory.filter((m) => m !== item);
      state.today = state.today.filter((m) => m !== item);
      persist(); renderMemory();
    });
    li.append(el("span", "kind", labels[item.kind]), input, del);
    list.append(li);
  }
}

async function renderModels() {
  const select = $("#set-model");
  const current = state.settings.model === "openrouter/free" ? "auto" : state.settings.model;
  const fill = ({ free, paid }) => {
    const group = (label, options) => { const g = el("optgroup"); g.label = label; g.append(...options); return g; };
    select.replaceChildren(new Option("স্বয়ংক্রিয় (ফ্রি)", "auto"));
    if (paid.length) select.append(group("পেইড: আপনার ক্রেডিট থেকে কাটবে", paid.map((m) => new Option(`${m.name}, ১০০০ মেসেজে প্রায় $${m.per1000.toFixed(2)}`, m.id))));
    if (free.length) select.append(group("ফ্রি", free.map((m) => new Option(m.name, m.id))));
    if (![...select.options].some((o) => o.value === current)) select.append(new Option(current, current));
    select.value = current;
    const tr = $("#set-tr-model");
    tr.replaceChildren(...[...select.children].map((n) => n.cloneNode(true)));
    const chosen = state.settings.trModel || "auto";
    if (![...tr.options].some((o) => o.value === chosen)) tr.append(new Option(chosen, chosen));
    tr.value = chosen;
  };
  fill({ free: [], paid: [] });
  try { fill(await ai.listModels(CONFIG.paidModels)); } catch { /* তালিকা না এলে আগের পছন্দ থাকে */ }
}

$("#open-settings").addEventListener("click", () => {
  $("#set-romance").checked = state.settings.romance;
  $("#set-sulk").checked = state.settings.sulk;
  $("#usage").textContent = `আজ এই ডিভাইস থেকে অনুরোধ: ${state.usage.day === new Date().toISOString().slice(0, 10) ? state.usage.count : 0}`;
  $("#set-translate").value = engine();
  $("#set-gkey").value = state.googleKey || "";
  $("#set-glossary").value = state.settings.glossary || "";
  renderMemory();
  renderModels();
  $("#settings").showModal();
});
$("#close-settings").addEventListener("click", () => $("#settings").close());
$("#set-romance").addEventListener("change", (e) => { state.settings.romance = e.target.checked; persist(); });
$("#set-sulk").addEventListener("change", (e) => { state.settings.sulk = e.target.checked; persist(); });
$("#set-model").addEventListener("change", (e) => {
  const id = e.target.value;
  if (id !== "auto" && !id.endsWith(":free") && !confirm("এটি পেইড মডেল। প্রতিটি মেসেজে আপনার OpenRouter ক্রেডিট থেকে টাকা কাটবে। বেছে নেবেন?")) { e.target.value = state.settings.model; return; }
  state.settings.model = id;
  persist();
});
$("#set-translate").addEventListener("change", (e) => { state.settings.translate = e.target.value; persist(); });
$("#set-gkey").addEventListener("change", (e) => { state.googleKey = e.target.value.trim(); persist(); });
$("#set-glossary").addEventListener("input", (e) => { state.settings.glossary = e.target.value.slice(0, 5000); persist(); });
$("#set-tr-model").addEventListener("change", (e) => {
  const id = e.target.value;
  if (id !== "auto" && !id.endsWith(":free") && !confirm("এটি পেইড মডেল। আপনার OpenRouter ক্রেডিট থেকে টাকা কাটবে। বেছে নেবেন?")) { e.target.value = state.settings.trModel || "auto"; return; }
  state.settings.trModel = id;
  persist();
});
$("#reconnect").addEventListener("click", () => { $("#settings").close(); openConnect(); });
$("#lock").addEventListener("click", async () => { await persist(); location.reload(); });
$("#export").addEventListener("click", async () => {
  const url = URL.createObjectURL(new Blob([await store.backup(session, state)], { type: "application/json" }));
  const a = el("a");
  a.href = url;
  a.download = `adda-backup-${dhakaNow().day}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

boot();
