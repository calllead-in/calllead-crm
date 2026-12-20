# Put chat on our own website (S2C CRM)

Our website is just another tenant. Do these steps once.

## 1. Create the tenant and its people
1. Sign up a new company (for example "S2C Website") on the Sign up page and verify the email. This gives a 15-day trial with 5 seats.
2. Sign in as that tenant admin. Open the Team & Licenses tab and create your chat agents (role agent, team leader or supervisor). Each needs a seat. When the trial ends, buy seats from the Transactions tab.
3. Account Setup -> Chat tab: switch chat ON. This creates the "Website Chat" campaign and a few starter FAQs.
4. Campaigns -> Website Chat -> Members: add the agents who should receive chats.
5. In the Chat tab set bot name, greeting and colour. Under "Agents for chat" you can see who is available.

## 2. Upload the questions
1. Chat tab -> FAQ section -> "Upload CSV file": choose `doc/website-chat-faqs.csv` (164 questions). Choose "Add to my existing FAQs" to keep the starter FAQs, or "Replace all existing FAQs" to start clean.
2. Use the test box to type a few visitor questions and see which answer comes back. Change an answer or its keywords if a question matches the wrong FAQ.
3. Edit the file any time (Excel or Google Sheets, columns question, answer, keywords) and upload again. Duplicates are skipped. Limit: 500 FAQs, 2000 characters per answer.
4. Check these answers before going live: prices, trial length, payment methods and support wording. Keywords help matching: put the other ways people ask the same thing, including Hinglish.

## 3. Put the chat on the website
Our marketing pages already contain the code (`app/components/SiteChatWidget.jsx`, used in `app/(site)/layout.js`). You only set one value:
1. Chat tab -> copy the key from the script tag shown there: the part after data-key=" (it starts with `s2c_`).
2. Vercel -> your project -> Settings -> Environment Variables -> add `NEXT_PUBLIC_SITE_CHAT_KEY` = that key (Production). Save.
3. Redeploy (Deployments -> Redeploy). The value is read at build time, so a redeploy is required.
4. Open the home page in a private window: the chat button appears at the bottom corner.

The chat shows only on the marketing pages (home, features, pricing, download, contact, privacy, terms), not inside the portal or signup.

If your own domain is bought later: add it in the Chat tab under Allowed websites. Our app's own address always works.

### Using the chat on a different website (any other site)
Paste this once before `</body>` on every page: `<script src="https://YOUR-APP-ADDRESS/s2c-chat.js" data-key="s2c_YOUR_KEY" async></script>` and add that website in Allowed websites.

## 4. What a visitor can do
- Ask anything: the bot answers from the FAQ file, understands hi, thanks, bye (also Hinglish), shows up to 3 matching questions while typing and related questions after each answer.
- Tap "Talk to an agent": gives name, phone and email. A lead is created in the Website Chat campaign (same phone reuses the lead) and an available agent gets the chat.
- Chat live with the agent. If the agent is slow (60 seconds) the chat moves to the next free agent. If nobody is online, the visitor sees the no-agent message and the lead is still saved.
- Come back later: a chat marked "No response" continues as a new linked chat when the customer writes again.

## 5. What agents do
Sign in, switch "Available for chat" ON in the header (keep the tab open), watch the bell, open the Chat tab, reply, use "No response" or "End chat". Supervisors and admins see All chats and the chat report in Reports. Every chat is saved in the lead's history as Chat communication.

## 6. Test list
1. Open the website, ask "how much does it cost" and "price for 20 users": the right answers appear.
2. Ask something not in the list: the bot offers matching questions and "Talk to an agent".
3. Request an agent with a test phone number: the agent's bell rings and the chat is in the Chat tab.
4. Agent replies: the visitor sees it within 3 seconds.
5. No agent available: visitor sees the no-agent message, the lead exists.
6. The chat button does NOT appear in the portal.
