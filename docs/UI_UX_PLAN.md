# CallLead UI/UX improvement plan

Based on reading the code in the uploaded zip. The screens were not run or viewed, so check each finding on a real device first.

## Rules for every task
- UI only. No changes to business logic, RBAC, state flows, API calls or payloads.
- One task per commit. Run `npm run build` (web) or build the APK (Android) after each.
- Every screen has loading, empty, error and disabled states.
- Touch targets: at least 44 px on web phones, 48 dp on Android.
- Use the tokens in `app/theme.css`. No new hex colours.

Priority: **P1** affects daily use, **P2** consistency, **P3** polish.

## Phase 1: Android app (P1)

| ID | Problem found | Change | Files | Done when |
|---|---|---|---|---|
| A1 | No handling for page load errors | Add a "No internet" screen with a Retry button (`onReceivedError`, main page only) | `MainActivity.kt` | Airplane mode shows Retry, not the browser error |
| A2 | No native loading indicator | Thin progress bar while the page loads | `MainActivity.kt` | Visible on a slow network |
| A3 | Sync button is 36 dp high with 12 sp text | 48 dp, 14 sp | `MainActivity.kt` | Easy to tap one-handed |
| A4 | Day/night theme, but screens hardcode white and dark text | Use a light theme until dark mode is designed; set dark status bar icons | `themes.xml`, the 3 activities | Readable with phone in dark mode |
| A5 | App navy and orange differ from web navy and blue | Move colours to `colors.xml`, matching `theme.css` | `themes.xml`, new `colors.xml`, activities | App and web look like one product |
| A6 | Setup is plain text and buttons | 3 step cards (permissions, account link, sync) with done/pending icons; one main button | `SetupActivity.kt` | User can see what is left to do |
| A7 | Call rows put 5 details on one bold line | Two lines: number and time; type and duration. Status chip on the right | `SyncActivity.kt` | Readable at large font size |

After Phase 1, raise the app version and update `public/downloads/version.json`.

## Phase 2: Website on phones (P1)

| ID | Problem found | Change | Files | Done when |
|---|---|---|---|---|
| W1 | Phone tabs are only 28–30 px high | Bottom bar with up to 4 main tabs for the role, plus "More" | `PortalHeader.jsx`, `globals.css` | All allowed tabs reachable; locked tabs still show locked |
| W2 | Browser `confirm()` and `prompt()` used for deletes and input | One shared `ConfirmDialog`: names the item, red button for delete, Escape closes, focus returns | new component, files calling `confirm`/`prompt` | No browser popups remain |
| W3 | No shared modal component found | One `Modal` / bottom sheet with focus trap; move modals to it one screen at a time | new component, `TransactionSection.jsx` first | Keyboard and phone both work |
| W4 | Calling screen is the main daily task | On phones keep Call, Save disposition and Follow-up fixed at the bottom | `ProspectCallWorkspace.jsx`, `ActiveCallingWorkspace.jsx`, `DialerActiveCallCard.jsx` | No scrolling to reach the next action |
| W5 | Wide tables | Check each at 360 px; turn daily-use lists into cards | Prospects, Follow-Ups, Reports | No sideways page scroll |

## Phase 3: Windows (P2)

No Windows app was found in the repository. **Decision for you:** use the website as an installable app (recommended, least work) or build a separate desktop app.

If installable website:

| ID | Change | Files | Done when |
|---|---|---|---|
| D1 | "Install on Windows" steps (Edge or Chrome) | `app/(site)/download/page.js` | Installs and opens in its own window |
| D2 | Wide layout: list on the left, lead details on the right from 1280 px | Prospects screens, `globals.css` | Agent keeps the list while viewing a lead |
| D3 | Keyboard: `/` search, `Esc` close, visible focus, tab order | portal components | Main calling flow works without a mouse |
| D4 | Clear status for calls sent to the phone: sent, delivered or failed, using data already available | `ChannelHandoffHost.jsx` | Agent knows whether the phone got it |

## Phase 4: Consistency (P2/P3)

| ID | Change | Notes |
|---|---|---|
| C1 | Replace emoji tab icons with the SVG style in `HeaderIcon.jsx` | Emoji look different on Windows and Android |
| C2 | Move about 300 inline `style={{}}` uses into CSS classes | Start with `AgentDurationReport.jsx`, `portal/page.js`, `RecycleBinModal.jsx` |
| C3 | Reduce breakpoints to 640, 1024 and 1280 px | Now includes near-duplicates such as 639/640 and 760/767/768 |
| C4 | Update the Design section of `docs/DOCUMENTATION.md` | It lists brand `#4f46e5`; `theme.css` uses `#1f5fbf` |
| C5 | Accessibility pass: labels, contrast 4.5:1, status shown with text as well as colour | All screens |

## Order of work
A1–A4, then W1, W2, W4, then A5–A7, W3, W5, then Phases 3 and 4.

## Screens to capture before starting
Login, Dialer, Prospects, lead details, Follow-Ups, Reports, Account Setup, and the three Android screens. Take them at phone width and at laptop width, to compare before and after.
