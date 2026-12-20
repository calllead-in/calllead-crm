// Text for the marketing pages (home, features, use cases, FAQ). One place to edit wording.
// Prices are NOT written here: pages read them from lib/pricing.js.

export const FEATURE_TABS = [
  { id: "leads", icon: "📋", title: "Leads & campaigns", blurb: "One home for every lead, split into campaigns your teams can work separately.",
    points: ["Campaigns with their own statuses, custom fields, dispositions and templates", "Import leads from CSV, or push them in by API from your website or ad forms", "Duplicate numbers are detected so one customer is never listed twice", "Search, filter, edit, allocate and transfer prospects between agents", "Full history of calls, notes and messages on every lead"] },
  { id: "calling", icon: "📞", title: "Calling", blurb: "Agents work a queue and call with one tap. The outcome is recorded on the same screen.",
    points: ["Pending-calls queue and an active-call screen with a timer", "Dispositions with your own forms, notes and call history per lead", "Android app calls from the phone and syncs the call log to the lead", "Start a call on your laptop and finish it on your phone", "Live pop-up on your laptop when a CRM customer calls your phone"] },
  { id: "messaging", icon: "💬", title: "SMS, WhatsApp & email", blurb: "Ready templates with the lead's name filled in, sent from the call screen.",
    points: ["SMS, WhatsApp and email templates with lead variables", "WhatsApp opens with your message ready to send from the agent's own number", "Every send is logged and counted in the channel report", "Send from the laptop and finish on the phone with the Android app"] },
  { id: "followups", icon: "⏰", title: "Follow-ups", blurb: "Never lose a callback. The right agent is reminded at the right time.",
    points: ["Set a callback date while saving the call outcome", "Alert banner when a follow-up is due", "A dedicated Follow-Ups list for each agent", "Managers see follow-ups of the agents who report to them"] },
  { id: "chat", icon: "🗨️", title: "Website live chat", blurb: "A chat button for your own website. Common questions are answered instantly, the rest go to a live agent.",
    points: ["Paste one script tag on your website and the chat button appears", "Answers from your own FAQ list, uploaded from a CSV (up to 500 questions)", "Understands hi, thanks and bye, also in Hinglish, and suggests questions while typing", "'Talk to an agent' creates a lead and gives the chat to a free agent", "Slow reply? The chat moves to the next free agent automatically", "Chat history is saved on the lead as Chat communication"] },
  { id: "reports", icon: "📊", title: "Reports & tracking", blurb: "See what the team did today without asking anyone.",
    points: ["Graphical reports and tables for calls, talk time and outcomes", "Agent login and activity tracking", "SMS, WhatsApp and email send counts", "Chat report: open, no response and closed chats per agent and per day", "Download tables as CSV"] },
  { id: "teams", icon: "🔐", title: "Teams & security", blurb: "Everyone sees what their role needs, and each company's data stays separate.",
    points: ["Roles: tenant admin, supervisor, team leader and agent", "Visibility follows who reports to whom", "Automatic sign-out after inactivity", "Separate web and mobile session per calling user", "Licences, seats and coupons managed from the Transactions tab"] },
];

export const USE_CASES = [
  { icon: "🏦", title: "Loans & finance", text: "Qualify enquiries fast, record income and loan details in custom fields, and follow up on documents with callbacks.", fields: "Loan type, amount, income, documents pending" },
  { icon: "🛡️", title: "Insurance", text: "Keep renewal dates and policy interest on the lead, call before expiry and log each conversation.", fields: "Policy type, renewal date, premium, family members" },
  { icon: "🏠", title: "Real estate", text: "Assign site-visit leads to the right agent, schedule visits as follow-ups and message brochures on WhatsApp.", fields: "Budget, location, property type, visit date" },
  { icon: "🎓", title: "Education & admissions", text: "Handle admission enquiries from ads, your website form and chat, and track every student to enrolment.", fields: "Course, qualification, city, counselling date" },
  { icon: "💰", title: "Collections & recovery", text: "Work a queue of due accounts, record promises to pay and get reminded on the promised date.", fields: "Amount due, due date, promise date, last payment" },
  { icon: "🛒", title: "Sales & lead follow-up", text: "Any team that calls leads from ads, forms or referrals: one queue, one outcome per call, nothing forgotten.", fields: "Product, source, interest level, next step" },
  { icon: "🛠️", title: "Support & service calls", text: "Call customers back, log the issue in a disposition form and use website chat for first-line questions.", fields: "Issue type, ticket number, resolution" },
  { icon: "🏥", title: "Clinics & services", text: "Confirm appointments, call missed bookings back and send reminders by SMS or WhatsApp.", fields: "Service, appointment date, branch" },
];

export const SITE_FAQ = [
  ["What is S2C Telecalling CRM?", "It is software for sales and telecalling teams. It manages leads and campaigns, lets agents call from their phone, records the outcome of every call, sends SMS, WhatsApp and email from templates, schedules follow-ups, adds live chat to your website and gives managers reports."],
  ["Is there a free trial?", "Yes. You can sign up free for a 15-day trial with 5 seats. No payment is needed to start."],
  ["How much does it cost?", "You pay per user per month, and the rate drops with more users and longer plans. See the Pricing page for the full table and a calculator. Tenant Admin access is free."],
  ["How do I pay?", "Sign in, open the Transactions tab, choose users and plan length and pay by UPI, QR or bank transfer. Enter your UTR number and upload the screenshot. Seats start after we verify the payment."],
  ["What does the Android app do?", "After you grant permission, it syncs calls you make and receive from your CRM leads into the lead's history with direction and outcome. It also lets you start a call, SMS, WhatsApp or email on your laptop and finish it on your phone."],
  ["Does it record calls?", "No. The app never records audio. It only reads call details such as number, time, duration and type, and only for numbers that exist in your CRM."],
  ["What about iPhone?", "iOS does not allow any app to read the call log. iPhone users can use the full CRM in Safari or add it to the home screen, but call log sync is Android only."],
  ["How does the website chat work?", "You paste one script tag on your website. Visitors get answers from your FAQ list and can tap 'Talk to an agent'. That creates a lead and connects a free agent, who replies live from the CRM. Chats are saved on the lead."],
  ["Can I upload my own questions for the chat bot?", "Yes. Upload a CSV with question, answer and optional keywords columns, up to 500 questions, or add them one by one."],
  ["Who can see my team's calls and leads?", "Access follows roles and who reports to whom. Agents see their own work, supervisors and team leaders see their team, and tenant admins see the whole company. Each company's data is kept separate."],
  ["Can I import leads from Excel?", "Yes. Save the sheet as CSV and upload it in the campaign. Duplicate numbers are detected and an import log shows progress. You can also send leads in by API."],
  ["Do you offer coupons or discounts?", "Longer plans and bigger teams get a lower rate, and coupon codes can be applied on the payment screen when we run offers."],
  ["Do admins need a paid seat?", "No. Tenant Admin access is free. Seats are for agents, team leaders and supervisors."],
  ["Is my data safe?", "Data is sent over HTTPS, access is limited by company and role, and sessions sign out after inactivity. Read the Privacy policy for details."],
  ["Can I use it on my phone without the app?", "Yes. The web CRM works in any phone browser. Only call log sync and laptop-to-mobile actions need the Android app."],
  ["How do I get help or a demo?", "Use the chat button on this page, or the Contact page. Tap 'Talk to an agent' and our team will reach you."],
];
