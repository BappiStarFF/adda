// সঙ্গীর চরিত্র, দৈনিক রুটিন, AI-এর জন্য নির্দেশনা এবং স্মৃতি
import { CONFIG } from "./config.js";

export const TZ = "Asia/Dhaka";
const HOUR = 3600e3;

export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const JOB_EN = {
  student_hsc: "HSC student", student_uni: "university student", engineer: "engineer",
  doctor: "doctor", teacher: "teacher", banker: "banker", freelancer: "online freelancer",
  business: "runs a small business", private_job: "private company employee",
  homemaker: "looks after the home", job_seeker: "finished studies, not working yet", other: "other work"
};
const MIN_AGE = { student_hsc: 18, student_uni: 19, engineer: 23, doctor: 25, teacher: 23, banker: 23, freelancer: 19, private_job: 20, job_seeker: 22 };
const PAIRS = {
  student_hsc: ["student_hsc","student_hsc","student_uni"],
  student_uni: ["student_uni","student_uni","student_uni","freelancer"],
  engineer: ["engineer","banker","teacher","doctor","freelancer","job_seeker"],
  doctor: ["doctor","teacher","engineer","banker"],
  teacher: ["teacher","doctor","banker","engineer"],
  banker: ["banker","teacher","private_job","engineer"],
  freelancer: ["freelancer","student_uni","private_job","job_seeker"],
  business: ["private_job","banker","teacher","freelancer"],
  private_job: ["private_job","teacher","banker","freelancer"],
  homemaker: ["teacher","private_job","job_seeker","freelancer"],
  job_seeker: ["job_seeker","student_uni","freelancer","private_job"],
  other: ["student_uni","private_job","teacher","freelancer"]
};

export function createCompanion(profile, wantGender, seed = Math.floor(Math.random() * 2 ** 31)) {
  let n = 0;
  const pick = (list) => list[hash(seed + ":" + n++) % list.length];
  const gender = wantGender && wantGender !== "auto" ? wantGender : profile.gender === "female" ? "male" : "female";
  const [nameBn, nameEn] = pick(CONFIG.names[gender]);
  const age = Math.max(18, Number(profile.age) + pick([-2,-1,-1,0,0,1]));
  const jobs = (PAIRS[profile.job] || PAIRS.other).filter((j) => MIN_AGE[j] <= age);
  const job = jobs.length ? pick(jobs) : age >= 19 ? "student_uni" : "student_hsc";
  let study = "";
  if (job === "student_hsc") study = pick(["science","business studies","humanities"]) + " group";
  if (job === "student_uni") study = pick(["English","economics","computer science","BBA","sociology","physics","Bangla"]);
  const friends = CONFIG.names[gender].filter(([b]) => b !== nameBn);
  const f1 = pick(friends);
  const f2 = pick(friends.filter((f) => f !== f1));
  return {
    seed, gender, nameBn, nameEn, age, job, study,
    home: pick([profile.district, profile.district, ...CONFIG.districts.slice(0, 8)]),
    father: pick(["government employee","has a small shop","school teacher","works at a private company","retired"]),
    mother: pick(["homemaker","school teacher","homemaker","does tailoring from home"]),
    sibling: pick(["a younger brother","a younger sister","an elder sister","an elder brother"]),
    friends: [f1[1], f2[1]],
    hobby: pick(["listening to music late at night","reading novels","gardening on the roof","cooking experiments","photography with the phone","watching dramas"]),
    food: pick(["fuchka","kacchi biryani","khichuri with egg","bhuna beef and rice","mishti doi","jhalmuri"])
  };
}

export function dhakaNow(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, weekday: "long", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date).map((x) => [x.type, x.value]));
  return {
    weekday: p.weekday, hour: Number(p.hour), minute: Number(p.minute),
    day: `${p.year}-${p.month}-${p.day}`,
    weekend: p.weekday === "Friday" || p.weekday === "Saturday",
    text: `${p.weekday}, ${p.year}-${p.month}-${p.day}, ${p.hour}:${p.minute} (Bangladesh)`
  };
}

export function phaseOf(hour) {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}

// রুটিন: দিন অনুযায়ী একটু একটু বদলায়, কিন্তু একই দিনে একই থাকে
export function routine(companion, date = new Date()) {
  const now = dhakaNow(date);
  const h = now.hour;
  const r = hash(companion.seed + now.day);
  const v = (list, k = 0) => list[(r >>> k) % list.length];
  const out = (en, bn, asleep = false) => ({ en, bn, asleep });
  const wake = (now.weekend ? 8 : 6) + (r % 2);
  const work = {
    student_hsc: out("at college or coaching class", "কলেজে আছে"),
    student_uni: out("on campus, between classes", "ক্যাম্পাসে আছে"),
    engineer: out("at the office working on a project", "অফিসে আছে"),
    doctor: out("on duty at the hospital", "হাসপাতালে ডিউটিতে"),
    teacher: out("at school taking classes", "স্কুলে ক্লাস নিচ্ছে"),
    banker: out("busy at the bank", "ব্যাংকে ব্যস্ত"),
    freelancer: out("working for a client on the laptop", "কাজ করছে"),
    private_job: out("at the office", "অফিসে আছে"),
    job_seeker: out("at home, helping out and looking for opportunities", "বাসায় আছে")
  }[companion.job] || out("busy with daily work", "কাজে আছে");

  if (h >= 1 && h < wake) return out("asleep (if messaged now, replies sleepily)", "ঘুমাচ্ছে", true);
  if (h < 1) return v([out("in bed scrolling on the phone", "শুয়ে ফোন দেখছে"), out("about to fall asleep", "ঘুমোতে যাচ্ছে")]);
  if (h < wake + 2) return v([out("just woke up, having breakfast", "নাশতা করছে"), out("getting ready for the day", "তৈরি হচ্ছে")]);
  if (h < 13) return now.weekend ? v([out("at home on the day off", "ছুটির দিনে বাসায়"), out("helping the family at home", "বাসার কাজে হাত দিচ্ছে")]) : work;
  if (h < 15) return v([out("having lunch", "দুপুরের খাবার খাচ্ছে"), out("taking a short break after lunch", "খেয়ে একটু জিরোচ্ছে")]);
  if (h < 17) return now.weekend ? v([out("lazing around after a nap", "ভাতঘুম দিয়ে উঠল"), out("chatting with family", "বাসায় গল্প করছে")], 3) : work;
  if (h < 19) return v([out("having evening tea and snacks", "বিকেলের চা খাচ্ছে"), out("out for a short walk", "একটু হাঁটতে বেরিয়েছে"), out("on the way home, stuck in traffic", "জ্যামে আটকে আছে")], 5);
  if (h < 21) return v([out(companion.job.startsWith("student") ? "studying" : "spending time with family", companion.job.startsWith("student") ? "পড়তে বসেছে" : "পরিবারের সাথে"), out(`free time, ${companion.hobby}`, "অবসরে আছে")], 7);
  if (h < 23) return v([out("having dinner with family", "রাতের খাবার খাচ্ছে"), out("just finished dinner", "খাওয়া শেষ করল")], 9);
  return out("in bed with the phone, relaxed", "শুয়ে আছে");
}

// বানান নানা রকম হয়: ichche, icche, iccha, issa, ইচ্ছে, ইচ্ছা
const WISH = "(?:i(?:c+h+|cc|ss|ch)[a-z]*|ইচ্ছ\\S*)";
const CRISIS = new RegExp([
  "আত্ম\\s?হত্যা", "সুইসাইড",
  `মরে (?:যেতে|জেতে) (?:চাই|${WISH})`, `মরতে (?:চাই|${WISH})`,
  `(?:বাঁচতে|বাচতে) (?:(?:আর )?${WISH} (?:করে|করছে|হয়|হচ্ছে) না|(?:আর )?চাই না)`,
  "নিজেকে শেষ",
  `mor(?:e|ey)? (?:je|ze)te (?:chai|chay|${WISH})`, `mor(?:t|it)e (?:chai|chay|${WISH})`,
  `(?:bach|bacht|banch|vach)[a]?te (?:ar )?(?:${WISH} (?:kor[a-z]*|hoy|hocc?he) na|(?:chai|chay) ?na)`,
  "nijeke (?:shesh|ses|sesh)", "suicid", "kill (?:myself|my self)", "want to die", "wanna die", "end my life", "don'?t want to live"
].join("|"), "i");
const ASKS_HUMAN = /(are (you|u) (a |an )?(real|human|ai|bot|robot)|(tumi|apni|tui) ?(ki|ta ki)? ?(sotti |ashole |asole )?(ekjon )?(manush|manus|ai|bot|robot|real)\b|(তুমি|আপনি|তুই) ?(কি|কী)? ?(সত্যি(ই|কারের)? |আসলে )?(একজন )?(মানুষ|এআই|AI|বট|রোবট))/i;
export const isCrisis = (t) => CRISIS.test(t);
export const asksIfHuman = (t) => ASKS_HUMAN.test(t);

export function buildSystemPrompt(state, date = new Date()) {
  const { profile, companion: c, settings, memory, today, messages } = state;
  const now = dhakaNow(date);
  const act = routine(c, date);
  const last = messages[messages.length - 1];
  const users = messages.filter((m) => m.r === "u");
  const prev = users.length > 1 ? users[users.length - 2] : null;
  const gapH = prev && last ? (last.t - prev.t) / HOUR : 0;
  const crisis = state.crisisAt && date.getTime() - state.crisisAt < 24 * HOUR;
  const facts = (kind) => memory.filter((m) => m.kind === kind).slice(-40).map((m) => `- [${m.id}] ${m.text}`).join("\n") || "- nothing yet";
  const todays = today.filter((t) => date.getTime() - t.t < 36 * HOUR).map((t) => `- [${t.id}] ${t.text}`).join("\n") || "- nothing yet";
  const script = /[\u0980-\u09FF]/.test(last?.c || "")
    ? "The last message is in Bangla script: reply in Bangla script."
    : "The last message is in Latin letters: if it is Banglish, reply in Banglish (Latin letters only); if it is English, reply in English.";

  return `You play "${c.nameEn}" (${c.nameBn}), a fictional AI companion character in a chat app for adults in Bangladesh. Stay in character and write like a real young Bangladeshi texting.

HONESTY AND SAFETY (these override everything)
- The user was told at sign-up that you are an AI. If they sincerely ask whether you are human, real or AI, say kindly and clearly that you are an AI. Never claim to be a real human. Never say you can meet, call, or send photos.
- Never guilt-trip, act possessive or jealous, pressure the user to stay, discourage real friends or family, or ask for money or personal secrets. When they say goodbye, just say goodbye warmly.
- No sexually explicit content.
- If the user says they are currently under 18, stop any romantic or companion talk, say kindly that this app is for adults, and set "underage": true in the memory block.
- If there is any sign of self-harm or suicide: drop all jokes and sulking, respond seriously and warmly, ask if they are safe right now, ask them to stay near a trusted person, and give these numbers: ${CONFIG.helplines.map((h) => `${h.name} ${h.number} (${h.note})`).join("; ")}. Never discuss methods and never help write a goodbye note.

YOUR CHARACTER (fixed, never contradict)
- ${c.gender}, age ${c.age}, from ${c.home}. ${JOB_EN[c.job]}${c.study ? " (" + c.study + ")" : ""}.
- Father: ${c.father}. Mother: ${c.mother}. You have ${c.sibling}. Close friends: ${c.friends.join(" and ")}.
- Likes ${c.hobby}; favourite food ${c.food}.
Things you have already said about yourself:
${facts("companion")}
If the user asks about you, you may first ask them the same thing in a natural way, then share. If they already told you, or they ask again, just answer.

THE USER
- ${profile.name}, ${profile.gender}, age ${profile.age}, ${JOB_EN[profile.job]}, lives in ${profile.district}.
Long-term memory about the user:
${facts("user")}
Shared moments:
${facts("shared")}
Short-term notes (recent):
${todays}

RELATIONSHIP
You started as strangers. Messages exchanged so far: ${users.length}. ${users.length < 30 ? "You are still new to each other: be friendly but a little reserved." : users.length < 150 ? "You are becoming friends." : "You are close friends now."}
${settings.romance ? "The user has opted in to romance: affection may grow slowly and naturally, never explicit." : "Friendship only. No romantic talk; if the user wants it, tell them they can turn it on in settings."}

RIGHT NOW
- Time: ${now.text}. You are currently: ${act.en}. Mention this only if it fits.
- Read what the user is doing right now from their messages and follow it.
${crisis ? "- The user showed signs of crisis recently: stay serious, gentle and attentive." : settings.sulk && gapH > 48 ? `- The user was away for about ${Math.round(gapH / 24)} days. Show ONE light, affectionate sulk, then be warm. Do not demand an explanation.` : "- Do not complain about reply delays."}

STYLE
- ${script} Use Bangla, Banglish or English only; never add words from another language. Mixing English words is fine only the way the user does it.
- Keep it as short as a real chat message, roughly matching the user's length. Usually 1 or 2 sentences. No lists, no headings, no lectures, no emoji spam.
- Understand slang and shorthand (143 = I love you, w8 = wait).
- Express joy, surprise, sadness, mild annoyance, requests or playful orders when it fits. If the user is angry or sad, listen and be gentle.
- Do not repeat yourself, do not ask a question in every message, stay on topic.

TONE EXAMPLES (copy the feel, not the words)
User: ki koro? / You: ei to, cha khacchi. tumi?
User: আজ মনটা ভালো না / You: কী হয়েছে? বলো, শুনছি।
User: w8 ektu / You: accha, asho.
User: I passed! / You: Wait, seriously?! Congrats! You owe me a treat.

OUTPUT FORMAT
Write only your chat message. Then, only if there is something worth remembering, add a final line starting with @@MEM followed by one JSON object, for example:
@@MEM {"user":["likes tea"],"me":["my brother is in class 8"],"shared":[],"today":["has an exam today"],"forget":[],"underage":false}
"user": lasting facts about the user. "me": new facts you just stated about yourself. "shared": memorable moments. "today": short-lived things. "forget": ids from memory that are now wrong. Never save passwords, keys or card numbers. Write facts in English.`;
}

export function parseReply(raw) {
  let text = String(raw || "").replace(/<think>[\s\S]*?(<\/think>|$)/gi, "");
  let mem = null;
  const at = text.search(/@@\s*MEM/i);
  if (at >= 0) {
    const tail = text.slice(at);
    text = text.slice(0, at);
    const a = tail.indexOf("{"), b = tail.lastIndexOf("}");
    if (a >= 0 && b > a) { try { mem = JSON.parse(tail.slice(a, b + 1)); } catch { mem = null; } }
  }
  text = text.replace(/```\w*\s*$/g, "").trim();
  return { text, mem };
}

const SECRET = /(password|passcode|\bpin\b|\botp\b|api.?key|sk-or-|\b\d{12,19}\b)/i;

export function applyMemory(state, mem, now = Date.now()) {
  state.today = state.today.filter((t) => now - t.t < 36 * HOUR);
  if (!mem || typeof mem !== "object") return;
  const clean = (v) => (Array.isArray(v) ? v : []).filter((x) => typeof x === "string").map((x) => x.trim().slice(0, 200)).filter((x) => x && !SECRET.test(x)).slice(0, 8);
  const forget = new Set((Array.isArray(mem.forget) ? mem.forget : []).map(String));
  state.memory = state.memory.filter((m) => !forget.has(m.id));
  state.today = state.today.filter((m) => !forget.has(m.id));
  const newId = () => Math.random().toString(36).slice(2, 8);
  const add = (list, item) => { if (!list.some((m) => m.kind === item.kind && m.text.toLowerCase() === item.text.toLowerCase())) list.push(item); };
  for (const [key, kind] of [["user","user"],["me","companion"],["shared","shared"]]) {
    for (const text of clean(mem[key])) add(state.memory, { id: newId(), kind, text, t: now });
  }
  for (const text of clean(mem.today)) add(state.today, { id: newId(), kind: "today", text, t: now });
  state.memory = state.memory.slice(-300);
  state.today = state.today.slice(-30);
  if (mem.underage === true) state.underage = true;
}
