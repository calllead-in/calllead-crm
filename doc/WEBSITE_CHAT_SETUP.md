
## Agents do not see the chat switch (fix, 21 Dec 2026)
A person can take chats only when their role is allowed AND they are added to the chat campaign. Account Setup -> Chat -> "Agents for chat" now lists every user with an allowed role who is not added yet, with "Add" and "Add all" buttons (and "Remove" for people already added). When chat is switched on for the first time, everybody with an allowed role is added automatically. After adding, the person refreshes the portal (or signs in again) and sees "Available for chat" in the header and the Chat tab. Tenant admin and admin roles are not in the default role list: tick "Managers" or add the role if they should take chats too.

## Contact page and footer details
They show the company details saved by the Super Admin (Account Setup -> Company Details), the same ones printed on receipts. If a field is empty there, the COMPANY_* variables are used. Changes appear within 5 minutes, or at once after saving.
