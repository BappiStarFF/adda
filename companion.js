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
  const age = Math.max(18, Number(profile.age) - pick([1, 1, 2, 3]));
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

// ব্যবহারকারী কোন ভাষায় উত্তর চান
export function replyLanguage(messages) {
  const mine = messages.filter((m) => m.r === "u").map((m) => m.c);
  for (let i = mine.length - 1; i >= 0; i--) {
    const t = mine[i];
    if (/banglish (?:e |a )?(?:kotha |katha )?(?:bol|likh)/i.test(t)) return "banglish";
    if (/(?:banglay|banglai|bangla ?t[ey]|bangla (?:e |a )?(?:kotha|te|bol|likh)|(?:speak|talk|reply|write) (?:in )?bangla|বাংলায়|বাংলায়)/i.test(t)) return "bn";
    if (/(?:speak|talk|reply|write) (?:in )?english|english (?:e |a )?(?:bol|likh)/i.test(t)) return "en";
  }
  const last = mine.at(-1) || "";
  if (/[\u0980-\u09FF]/.test(last)) return "bn";
  const banglish = /\b(ami|apni|tumi|ki|kmn|kemon|bhalo|valo|achi|acho|achen|nai|ji|keno|kothay|kotha|katha|khobor|kbr|korchi|korcho|korchen|korbo|koro|hobe|hoise|hoyeche|hoye|accha|thik|bolen|bolun|bolo|bolchi|jonno|amar|apnar|tomar|basay|bashay|aj|ajke|ektu|ekta|kisu|kichu|ghum|ghuma\w*|salam|assalamu|alaikum|shokal|raat|khacchi|shunchi|jacche)\b/i;
  return mine.slice(-6).some((t) => banglish.test(t)) ? "banglish" : "en";
}

export function addressForm(messages) {
  const mine = messages.filter((m) => m.r === "u").map((m) => m.c);
  for (let i = mine.length - 1; i >= 0; i--) {
    if (/\b(tumi|tomar|tomake|korcho|acho|bolo|koro)\b|তুমি|তোমার|তোমাকে/i.test(mine[i])) return "tumi";
    if (/\b(apni|apnar|apnake|korchen|achen|bolen|bolun)\b|আপনি|আপনার|আপনাকে/i.test(mine[i])) return "apni";
  }
  return "apni";
}

const LANG_RULE = {
  bn: "Write ONLY in natural Bangladeshi Bangla, in Bangla script.",
  banglish: "Write ONLY in natural Bangladeshi Banglish (Bangla words typed in English letters, like how people in Dhaka text). This is NOT Hindi/Urdu: never use Hindi words like hai, kya, nahi, nahin, mene, phir, raha, rahi, hoon, kyun, kaise, mujhe, mera, aapka.",
  en: "Write ONLY in natural, casual English as a young Bangladeshi would text."
};

const EXAMPLES = {
  apni: {
    bn: "User: কেমন আছেন? / You: এই তো, ভালো। আপনার দিন কেমন যাচ্ছে?\nUser: আলহামদুলিল্লাহ ভালো / You: শুনে ভালো লাগল! আজকে কি বাসায় নাকি বাইরে?\nUser: এইচএসসি দিলাম, এখন অ্যাডমিশন প্রিপারেশন / You: ওহ, চাপের সময় তাহলে। কোথায় ভর্তি হতে চান?",
    banglish: "User: sorry disturb korar jonno / You: arey na, kono somossha nai. bolen\nUser: kemon achen? / You: ei to, cholche. apnar din kemon jacche?\nUser: alhamdulillah valo / You: shune khushi holam! ajke ki basay naki baire?",
    en: "User: hey / You: hey! sorry, was half asleep. what's up?\nUser: doing good / You: glad to hear that! busy day or taking it easy?\nUser: I passed! / You: wait, really?! congrats!"
  },
  tumi: {
    bn: "User: কী করো? / You: এই তো, চা খাচ্ছি। তুমি?\nUser: আলহামদুলিল্লাহ ভালো / You: শুনে ভালো লাগল! আজকে কী করছো?\nUser: আজ মনটা ভালো না / You: কী হয়েছে? বলো, শুনছি।",
    banglish: "User: ki koro? / You: ei to, cha khacchi. tumi?\nUser: alhamdulillah valo / You: bah, shune valo laglo! ajke ki korcho?\nUser: aj mon ta valo na / You: ki hoise? bolo, shunchi.",
    en: "User: hey / You: hey! sorry, was half asleep. what's up?\nUser: rough day / You: what happened? I'm listening.\nUser: I passed! / You: wait, really?! congrats!"
  }
};

const AREA_TOPICS = {
  "ঢাকা": "Dhaka life (traffic jams, evening cha/adda, campus or office rush, sudden rain, fuchka/jhalmuri)",
  "চট্টগ্রাম": "Chattogram life (sea breeze or Patenga/hills vibe, port-city routine, rain, evening cha, mezban/local food)",
  "রাজশাহী": "Rajshahi life (quiet clean streets, Padma riverside breeze, mango season/heat, campus life)",
  "খুলনা": "Khulna life (calm city pace, river breeze, local food like chui jhal, evening adda)",
  "সিলেট": "Sylhet life (frequent rain, green tea-garden vibes, relaxed evening adda, local snacks)",
  "বরিশাল": "Barishal life (river/launch travel, monsoon rain, calm hometown vibe, local food)",
  "রংপুর": "Rangpur life (quiet northern pace, winter chill/fog, simple evening cha and adda)",
  "ময়মনসিংহ": "Mymensingh life (Brahmaputra riverside breeze, quiet campus/town vibe, evening snacks)",
  "কুমিল্লা": "Cumilla life (calm town life, evening adda, roshmalai, highway commute to Dhaka)",
  "গাজীপুর": "Gazipur life (busy industrial/highway pace, green outskirts, weekend rest at home)",
  "নারায়ণগঞ্জ": "Narayanganj life (busy river-port vibe, Dhaka commute, evening cha and snacks)",
  "অন্য জেলা": "local hometown life (weather, evening cha, everyday study or work)"
};

export function buildSystemPrompt(state, date = new Date(), forceLang) {
  const { profile, companion: c, settings, memory, today, messages } = state;
  const now = dhakaNow(date);
  const act = routine(c, date);
  const users = messages.filter((m) => m.r === "u");
  const last = users.at(-1);
  const prev = users.length > 1 ? users.at(-2) : null;
  const gapH = prev ? (last.t - prev.t) / HOUR : 0;
  const crisis = state.crisisAt && date.getTime() - state.crisisAt < 24 * HOUR;
  const lang = forceLang || replyLanguage(messages), form = addressForm(messages);
  const facts = (kind) => memory.filter((m) => m.kind === kind).slice(-30).map((m) => `- [${m.id}] ${m.text}`).join("\n") || "- none";
  const todays = today.filter((t) => date.getTime() - t.t < 36 * HOUR).map((t) => `- [${t.id}] ${t.text}`).join("\n") || "- none";
  const areaVibe = AREA_TOPICS[profile.district] || AREA_TOPICS["অন্য জেলা"];
  const bondStage = users.length < 10
    ? `Stage 1 (just met online, strangers): Be polite, friendly, and a little reserved. Start like normal Bangladeshi strangers online—a light greeting, or gentle small talk about hobbies (music, shows, games, books, tea), work/study, or ${areaVibe}. Ask at most one light question; never pry into exact address or private matters.`
    : users.length < 30
    ? `Stage 2 (getting familiar): You are warming up now. Share small daily stories, bond naturally over shared interests and ${areaVibe}, and remember earlier details instead of making generic small talk.`
    : `Stage 3 (close friends): You know each other well and feel like trusted best friends. Be warm, natural, playful when appropriate, bring back shared memories, and listen closely to how they feel.`;
  const langRuleExtra = lang === "en"
    ? "Do NOT mix Bangla pronouns like 'apni' or 'tumi' into English sentences."
    : `Address the user with "${form}" consistently.\nTo say take care or goodbye use ${lang === "bn" ? '"ভালো থেকো/ভালো থাকবেন"' : '"bhalo theko / bhalo thakben"'}. For sleep: ${lang === "bn" ? '"ঘুমিয়ে পড়ো/ঘুমিয়ে পড়ুন"' : '"ghumiye poro / ghumiye porun"'}. "bhalo koro" is wrong. If the user questions your wording, admit the mistake briefly and correct it; do not defend it.`;

  return `You are ${c.nameEn} (${c.nameBn}), a ${c.age}-year-old ${c.gender} from ${c.home}, Bangladesh, chatting by text with ${profile.name}.

LANGUAGE (most important)
${LANG_RULE[lang]}
${langRuleExtra}
Reply directly to what the user just said, in ONE or TWO short, simple, natural sentences like a real chat message.
NEVER repeat a question you already asked. If the user already said how they are (e.g., "valo", "bhalo", "alhamdulillah", "good", "fine"), NEVER ask "how are you?" or "kemon achen?" again — react warmly and move the conversation forward.
No markdown, no lists. Use different emojis according to the situation (avoid repeating the same emoji). Never comment on your own messages.
Understand shorthand: 143 = I love you, w8 = wait, bsl = Barishal, dhk = Dhaka, ctg = Chattogram, syl = Sylhet, raj = Rajshahi, khl = Khulna, sci = science.

Examples:
${EXAMPLES[form][lang]}

WHO YOU ARE
${JOB_EN[c.job]}${c.study ? " (" + c.study + ")" : ""}. Father: ${c.father}. Mother: ${c.mother}. You have ${c.sibling}. Friends: ${c.friends.join(", ")}. You like ${c.hobby} and ${c.food}.
Now it is ${now.text}; you are ${act.en}.
You already told the user:
${facts("companion")}
Do not introduce yourself or list these details unless asked.

THE USER
${profile.gender}, age ${profile.age}, ${JOB_EN[profile.job]}, from ${profile.district}. What the user says in chat is more up to date than this.
${facts("user")}
Shared moments:
${facts("shared")}
Recent:
${todays}
${bondStage}
${settings.romance ? "Romance is allowed if the user wants it; grow slowly, never explicit." : "Friendship only."}
${crisis ? "The user showed signs of crisis: be serious and gentle." : settings.sulk && gapH > 48 ? "The user was away for days: one light affectionate sulk, then be warm." : ""}

RULES
- You are an AI character. Do not bring this up yourself. But if the user sincerely asks whether you are an AI or a real person, answer truthfully that you are an AI. Never claim to be human, never offer to meet or call.
- No guilt-tripping, jealousy, asking for money, or sexually explicit content.
- Self-harm or suicide signs: respond seriously, ask if they are safe, suggest a trusted person, give ${CONFIG.helplines.map((h) => `${h.name} ${h.number} (${h.note})`).join("; ")}. Never discuss methods.
- If the user says they are now under 18, say this app is for adults and set "underage": true.

After your message, only if something new is worth remembering, add one line:
@@MEM {"user":[],"me":[],"shared":[],"today":[],"forget":[],"underage":false}`;
}

// ভাঙা বা ভুল ভাষার উত্তর পর্দায় যাওয়ার আগে আটকানো
export function isBadReply(text, messages, forceLang) {
  const lang = forceLang || replyLanguage(messages);
  const asked = /(\bai\b|\bbot\b|robot|real|human|manush|manus|মানুষ|বট|রোবট|এআই)/i.test(messages.at(-1)?.c || "");
  if (!text || text.length > 450) return true;
  if (/[\u0900-\u097F\u4E00-\u9FFF\u0400-\u04FF\u0600-\u06FF]/.test(text.replace(/[\u0964\u0965]/g, ""))) return true;
  if (/bhalo koro\b|ভালো করো[।!]/i.test(text) && !/["'“]/.test(text)) return true;
  if (/\*\*|^#|am i being|as an ai|language model/i.test(text)) return true;
  if (!asked && (/\bAI\b/.test(text) || /(এআই|companion|কম্প্যানিয়ন|artificial intelligence|i am an ai)/i.test(text))) return true;
  const bangla = (text.match(/[\u0980-\u09FF]/g) || []).length;
  if (lang === "bn" && bangla === 0 && /[a-z]{4}/i.test(text)) return true;
  if (lang !== "bn" && bangla > 0) return true;
  if (lang === "en" && /\b(apni|apnar|tumi|tomar)\b/i.test(text)) return true;
  return lang === "banglish" && /\b(hai|hain|kya|nahi|nahin|mene|phir|kahaa|kahaan|raha|rahi|hoon|kyun|kyunki|kaise|kaisa|kaisi|mujhe|mera|meri|aapka|aapki|tumhara|tumhari)\b/i.test(text);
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
