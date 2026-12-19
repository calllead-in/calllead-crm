// FAQ helpers shared by the admin screen (test box, CSV import) and the public chat bot. No server imports.
// Matching is plain keyword scoring - no AI.

export const FAQ_LIMITS = { question: 300, answer: 2000, keywords: 300, perTenant: 500, perImport: 500 };

const STOP = new Set(
  ("a an the is are was were be been am do does did to of in on at for from by with and or but if then so as it its this that these those " +
    "i you we they he she me my your our us can could would will shall should may might have has had not no yes please tell about what which who whom how when where why " +
    "kya hai hain ka ki ke ko se me mein par aur ya nahi nahin kaise kab kahan kyun koi mujhe aap hum tum").split(" ")
);

export function normalizeText(v) {
  return String(v || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stem(w) {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s")) return w.slice(0, -1);
  return w;
}

export function tokens(v) {
  return normalizeText(v)
    .split(" ")
    .filter((w) => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w)))
    .map(stem);
}

/**
 * Finds the best FAQ for a visitor's message.
 * Returns { match, suggestions } - match is null when nothing is close enough.
 */
export function matchFaq(message, faqs = [], { threshold = 0.65 } = {}) {
  const active = (faqs || []).filter((f) => f && f.is_active !== false && f.question && f.answer);
  const qTokens = [...new Set(tokens(message))];
  if (!active.length || !qTokens.length) return { match: null, suggestions: [] };

  const docs = active.map((f) => ({
    faq: f,
    qSet: new Set(tokens(f.question)),
    kSet: new Set(tokens(f.keywords)),
    norm: normalizeText(f.question),
  }));
  const df = new Map();
  for (const d of docs) for (const t of new Set([...d.qSet, ...d.kSet])) df.set(t, (df.get(t) || 0) + 1);
  const idf = (t) => Math.log(1 + docs.length / (df.get(t) || 1));

  // Words that appear in none of the FAQs ("much", "banana") say nothing about which FAQ fits, so they are ignored.
  const known = qTokens.filter((t) => df.has(t));
  if (!known.length) return { match: null, suggestions: [] };
  const msgNorm = normalizeText(message);
  const scored = docs.map((d) => {
    let hit = 0;
    let possible = 0;
    for (const t of known) {
      const w = idf(t);
      possible += w;
      if (d.kSet.has(t)) hit += w * 1.3;
      else if (d.qSet.has(t)) hit += w;
    }
    let score = possible ? hit / possible : 0;
    // How much of the FAQ question itself the visitor covered stops a one-word overlap from winning.
    const qCover = d.qSet.size ? [...d.qSet].filter((t) => known.includes(t)).length / d.qSet.size : 0;
    score = score * 0.7 + Math.min(1, qCover + (d.kSet.size ? [...d.kSet].filter((t) => known.includes(t)).length / d.kSet.size : 0) * 0.5) * 0.3;
    if (d.norm && (d.norm === msgNorm || msgNorm.includes(d.norm))) score = Math.max(score, 1);
    score *= 0.6 + (0.4 * known.length) / qTokens.length; // mostly-unknown messages must not win on one shared word
    if (d.norm && (d.norm === msgNorm || msgNorm.includes(d.norm))) score = Math.max(score, 1);
    return { faq: d.faq, score: Math.min(1, score) };
  });
  scored.sort((a, b) => b.score - a.score);

  const best = scored[0];
  const match = best && best.score >= threshold ? best : null;
  const suggestions = scored
    .filter((s) => s.score >= 0.2 && s !== match)
    .slice(0, 3)
    .map((s) => s.faq);
  return { match, suggestions };
}

// ---- CSV (handles quoted commas, "" escapes and line breaks inside an answer) ----
export function parseCsvText(text) {
  const src = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cur += '"'; i += 1; } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cur); cur = "";
      if (row.some((c) => String(c).trim() !== "")) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((c) => String(c).trim() !== "")) rows.push(row);
  return rows;
}

const HEAD = {
  question: ["question", "questions", "q", "faq", "query"],
  answer: ["answer", "answers", "a", "reply", "response"],
  keywords: ["keywords", "keyword", "tags", "synonyms", "also_matches"],
};

/** CSV text -> { items: [{question, answer, keywords}], error } */
export function parseFaqCsv(text) {
  const rows = parseCsvText(text);
  if (rows.length < 2) return { items: [], error: "The file needs a header row (question, answer) and at least one FAQ." };
  const head = rows[0].map((h) => normalizeText(h).replace(/ /g, "_"));
  const idx = {};
  for (const [key, names] of Object.entries(HEAD)) idx[key] = head.findIndex((h) => names.includes(h));
  if (idx.question < 0 || idx.answer < 0) return { items: [], error: "Header row must have the columns: question, answer (keywords is optional)." };
  const items = [];
  for (const r of rows.slice(1)) {
    const question = String(r[idx.question] || "").trim();
    const answer = String(r[idx.answer] || "").trim();
    if (!question || !answer) continue;
    items.push({ question, answer, keywords: idx.keywords >= 0 ? String(r[idx.keywords] || "").trim() : "" });
  }
  return { items, error: items.length ? "" : "No complete question + answer rows were found." };
}

// Ready-made answers every company starts with. They never state facts about the business: they move the visitor to "Talk to an agent".
// Admins can edit or delete them. The same list is the downloadable sample file.
export const STARTER_FAQS = [
  { question: "Hi", answer: "Hello! Welcome. I can answer common questions or connect you with our team. What would you like to know?", keywords: "hi hello hey hii namaste namaskar morning afternoon evening" },
  { question: "Thank you", answer: "You are welcome! Is there anything else I can help you with?", keywords: "thanks thx shukriya dhanyavad dhanyawad" },
  { question: "Bye", answer: "Thank you for chatting with us. Have a great day!", keywords: "goodbye alvida tata" },
  { question: "What services do you offer?", answer: "We would be happy to explain our services in detail. Tap 'Talk to an agent', share your details and our team will contact you.", keywords: "products offerings provide services kaam" },
  { question: "How much does it cost?", answer: "Pricing depends on your requirements. Tap 'Talk to an agent' and our team will share the exact price and any current offers.", keywords: "price pricing cost rate charges fees quote kitna paisa" },
  { question: "Can I talk to someone?", answer: "Yes. Tap 'Talk to an agent', enter your name and phone number, and our team will get back to you.", keywords: "agent human person call representative executive talk speak" },
  { question: "What are your working hours?", answer: "Our team is available during business hours. Leave your details with 'Talk to an agent' and we will contact you at the earliest.", keywords: "timing timings open hours time schedule" },
  { question: "Where are you located?", answer: "Please leave your details with 'Talk to an agent' and our team will share our address and directions.", keywords: "address location office branch map" },
  { question: "How can I contact you?", answer: "You can tap 'Talk to an agent' here, and our team will call you back on the number you share.", keywords: "contact phone email number call reach" },
  { question: "Can I get a demo?", answer: "Of course! Tap 'Talk to an agent', share your details, and our team will arrange a demo at a time that suits you.", keywords: "demo trial free sample try" },
  { question: "How can I get support?", answer: "Please tap 'Talk to an agent' and describe your problem. Our support team will help you as soon as possible.", keywords: "help support issue problem complaint" },
  { question: "What payment methods do you accept?", answer: "We accept common payment methods. Our team will confirm the options available when they contact you.", keywords: "payment pay upi card netbanking cash" },
  { question: "Do you offer discounts or offers?", answer: "We run offers from time to time. Tap 'Talk to an agent' to find out what is available right now.", keywords: "discount offer coupon deal" },
];

const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
export const SAMPLE_FAQ_CSV =
  "question,answer,keywords\n" + STARTER_FAQS.map((f) => [f.question, f.answer, f.keywords].map(csvCell).join(",")).join("\n") + "\n";
