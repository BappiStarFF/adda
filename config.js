// অ্যাপের নাম, রং, নাম-তালিকা ইত্যাদি এই ফাইল থেকেই বদলানো যায়।
export const CONFIG = {
  appName: "আড্ডা",
  defaultModel: "auto",
  // "auto" হলে এই ক্রমে চেষ্টা হয়। মডেল বন্ধ হয়ে গেলে এখানে বদলান।
  autoModels: ["google/gemma-4-26b-a4b-it:free", "nvidia/nemotron-3.5-super-vl:free", "openrouter/free"],
  // পেইড মডেল: ব্যবহারকারী নিজে বেছে নিলে তবেই ব্যবহার হয়, খরচ তার ক্রেডিট থেকে
  paidModels: ["google/gemini-3.8-flash", "google/gemini-3.1-flash-lite"],
  // রং বদলাতে শুধু এই মানগুলো পাল্টান
  theme: {
    "--indigo": "#232a5c",
    "--cloth": "#f4f6f3",
    "--marigold": "#e9a21b",
    "--shapla": "#b83264",
    "--leaf": "#2c6e5b",
    "--ink": "#1c2033"
  },
  // প্রকাশের আগে এবং পরে মাঝে মাঝে নম্বরগুলো যাচাই করুন
  helplines: [
    { name: "জাতীয় জরুরি সেবা", number: "999", note: "যেকোনো সময়" },
    { name: "কান পেতে রই", number: "09612-119911", note: "প্রতিদিন দুপুর ৩টা থেকে রাত ৩টা" }
  ],
  names: {
    female: [["নুসরাত","Nusrat"],["তানিশা","Tanisha"],["ঐশী","Oishi"],["ফারিয়া","Faria"],["সাদিয়া","Sadia"],["অনন্যা","Ananya"],["তৃষা","Trisha"],["মিম","Mim"]],
    male: [["আরিফ","Arif"],["তানভীর","Tanvir"],["রাফি","Rafi"],["অর্ণব","Arnob"],["ফাহিম","Fahim"],["সৌরভ","Sourav"],["নাঈম","Nayeem"],["সাকিব","Sakib"]]
  },
  districts: ["ঢাকা","চট্টগ্রাম","রাজশাহী","খুলনা","সিলেট","বরিশাল","রংপুর","ময়মনসিংহ","কুমিল্লা","গাজীপুর","নারায়ণগঞ্জ","অন্য জেলা"],
  jobs: {
    student_hsc: "এইচএসসি শিক্ষার্থী",
    student_uni: "বিশ্ববিদ্যালয় / কলেজ শিক্ষার্থী",
    engineer: "ইঞ্জিনিয়ার",
    doctor: "ডাক্তার",
    teacher: "শিক্ষক",
    banker: "ব্যাংকার",
    freelancer: "ফ্রিল্যান্সার / অনলাইন কাজ",
    business: "ব্যবসা",
    private_job: "বেসরকারি চাকরি",
    homemaker: "ঘর সামলাই",
    job_seeker: "পড়া শেষ, এখন কিছু করছি না",
    other: "অন্য কিছু"
  }
};