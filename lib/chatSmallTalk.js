import { normalizeText } from "@/lib/chatFaq";

// Built-in replies for everyday chit-chat, so the bot feels friendly even before a company has added FAQs.
// Used only when none of the company's own FAQs matched. English and common Hinglish. No AI.
const RULES = [
  { re: /^(hi+|hii+|hey+|heyy+|hello+|helo|hola|namaste|namaskar|sat sri akal|good (morning|afternoon|evening|day)|gm|ge)( (there|bot|team|sir|madam|everyone|friend))?$/, kind: "greeting" },
  { re: /^(how are you|how are u|how r u|how do you do|how is it going|hows it going|whats up|wassup|sup|kaise ho|kaise hain aap|kaisa hai|kya haal hai|kya hal hai)( (today|there))?$/, kind: "how" },
  { re: /^(who are you|who r u|what are you|are you a? ?(bot|robot|human|real|person|machine)|is this a bot|your name|what is your name|whats your name|tum kaun ho|aap kaun ho|aapka naam kya hai)$/, kind: "who" },
  { re: /^(thanks|thank you|thank u|thankyou|thx|ty|many thanks|thanks a lot|thank you so much|shukriya|dhanyavad|dhanyawad|shukria)( (a lot|so much|bot|team))?$/, kind: "thanks" },
  { re: /^(bye|bye bye|goodbye|good bye|see you|see ya|take care|alvida|tata|ok bye|okay bye|gn|good night)$/, kind: "bye" },
  { re: /^(ok|okay|okk|k|kk|fine|alright|cool|great|nice|good|got it|understood|theek hai|thik hai|accha|achha|ji|haan|han|yes|yep|sure)$/, kind: "ack" },
  { re: /^(help|menu|options|start|what can you do|what can i ask)$/, kind: "help" },
];

export function smallTalk(message, botName = "the assistant") {
  const t = normalizeText(message);
  if (!t || t.length > 60) return null;
  const rule = RULES.find((r) => r.re.test(t));
  if (!rule) return null;
  const bot = String(botName || "the assistant");
  switch (rule.kind) {
    case "greeting":
      return { kind: "greeting", answer: `Hello! I am ${bot}. I can answer common questions or connect you with our team. What would you like to know?`, prompt: "You can try asking:" };
    case "how":
      return { kind: "how", answer: "I am doing well, thank you for asking! How can I help you today?", prompt: "You can try asking:" };
    case "who":
      return { kind: "who", answer: `I am ${bot}, a virtual assistant. I can answer common questions, and if you would like to speak to a person, just tap 'Talk to an agent'.`, prompt: "You can try asking:" };
    case "thanks":
      return { kind: "thanks", answer: "You are welcome! Is there anything else I can help you with?", prompt: "" };
    case "bye":
      return { kind: "bye", answer: "Thank you for chatting with us. Have a great day!", prompt: "" };
    case "ack":
      return { kind: "ack", answer: "Great! Let me know if you have any other questions, or tap 'Talk to an agent' to speak to our team.", prompt: "" };
    default:
      return { kind: "help", answer: "I can answer questions about our company and connect you with our team. Here are some things you can ask:", prompt: "" };
  }
}
