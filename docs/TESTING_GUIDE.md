# How to test W3GENT (what's built so far)

A simple walkthrough of everything that works today, Plans 1–7b and O1 (the owner workspace). Use **Google Chrome** on a computer. Each test takes a few minutes and you can do them in any order. The [quick checklist](#quick-checklist) at the end lists them all.

**The three sites:**
- **W3GENT**: https://w3gent.vercel.app (the app is at `/app`)
- **VoltParts** (a parts shop): https://voltparts-agentic.vercel.app
- **Mendwell** (a repair shop): https://mendwell-agentic.vercel.app

**Before you start:**
- No account or API key is needed. A free demo AI is built in.
- Your work is kept in *this browser*. Another browser or a private window starts fresh.
- When a card asks **"Allow"**, click it. W3GENT never contacts another site without asking you first.
- AI answers vary a little each time. That's normal.

---

## 1. Open the app

1. Go to https://w3gent.vercel.app and click **Launch Studio**.
2. With nothing added yet, you see **"Add your site. See who uses it."** with one address field and **Try one: VoltParts / Mendwell**.
3. On a computer, the menu is a sidebar: your site, **Search or ask**, Overview · Actions & kit · Health, Watches, Discover, **Ask W3GENT**, Help & docs, Settings. On a narrow window it shrinks to icons; on a phone it's a bar at the bottom with **More**.

✅ **Pass if:** the page loads with no errors, and the menu fits the window at every width.

---

## 2. Talk to W3GENT's agent

1. Click **Ask W3GENT** (sidebar, or the ✦ button on a phone). A panel opens on the right.
2. Type: **What is in my workspace?** and wait for the answer.
3. Close the panel, open **Settings**, then open **Ask W3GENT** again.
4. Press **Ctrl K** (or **/**), type a question and pick **Ask W3GENT: …**: it's put in the chat box, not sent.

✅ **Pass if:** it answers with your real workspace, and the conversation is still there after changing pages.

---

## 3. Add your site

1. On the first screen, click **Try one: VoltParts** (or type `https://voltparts-agentic.vercel.app` and click **Add site**).
2. A card asks to read VoltParts' public files. Click **Allow**.
3. VoltParts' **Overview** opens. The header pill says **Healthy · 9/9 checks** within a few seconds: W3GENT's server checked its files.
4. Click the site name at the top of the sidebar. The menu shows **Your sites** and **Following · public view**, and **Add a site**. Add Mendwell the same way.

✅ **Pass if:**
- each site opens on its own Overview, with "Verify … to see who's waiting and who calls it" until you verify it;
- if you click **Don't allow** instead, nothing is added and nothing is sent.

---

## 4. Check a site (Health)

1. Open VoltParts and click **Health**. Each row has a dot: green is fine, amber needs a fix (and says how), grey is not done yet.
2. Open **Trust card and agent package**: who owns it, what it can do, which partners it may contact.
3. Open **Network and the full test**, then click **Run the full test** and allow any cards.
4. When it finishes, click **Share report** and open the link in a new tab.

✅ **Pass if:**
- the test shows each step with times, and a pass or fail;
- the report link opens a read-only page.

---

## 5. Compare sites

1. Click **Compare**.
2. Choose VoltParts and Mendwell.
3. In **Your question**, type something like: **Do you have anything for a Google Pixel 7a?**
4. Click **Compare** and allow the cards.

✅ **Pass if:** each site's answer shows side by side, with where it came from.

---

## 6. Reuse a capability (share link and embed)

1. Open VoltParts and click **Actions & kit**. Click **Read capabilities** and allow.
2. You'll see VoltParts' actions. `get_part_availability` says it's reusable, "read, any site".
3. Under it, click **Create a share**. For example, pick SKU `BAT-PXL7A-01`, quantity `1`, and any site.
4. Open the share's link in a new tab.
5. Back on **Actions & kit**, under **Your shares of this site**, **Revoke** the share, then reload the link.

✅ **Pass if:**
- the link shows VoltParts' live price and stock;
- after you revoke it, it says "This capability link was revoked."

---

## 7. Watch something (an agent that works while you're away)

1. On VoltParts' **Actions & kit**, click **Watch this** next to `get_part_availability`. You can also go to **Watches** and pick it.
2. Choose an item (for example `BAT-PXL7A-01`), the number **stock**, the condition `>=` and a value **one above** its current stock.
3. Click **Preview**. It shows the real current value and "Not true now".
4. Click **Activate watch**, then confirm.
5. Wait about 2 minutes and reload **Watches**.

✅ **Pass if:** the watch card shows **Active**, its **Last value**, **Last checked by W3GENT's server** and **Provider's update time**.

**Try this:** clear the value box. It says "Enter a number." and Preview is disabled.

---

## 8. Get a notification with every tab closed

1. Click **Settings**, then **Turn on notifications**, and allow them in Chrome.
2. Click **Send a test notification**. One notification should arrive.
3. Keep the watch from test 7 active, then **close every W3GENT tab**.
4. Make the condition true by adding stock in VoltParts' **/admin** page (this needs the owner's password).
5. Within about 2 minutes, **one** notification arrives.
6. Click it. The alert page opens and **rechecks** the stock live.
7. Click **Continue at voltparts-agentic.vercel.app**. VoltParts' own window opens.
8. **Confirm** makes a demo reservation and shows VoltParts' reference. **Cancel** changes nothing.

✅ **Pass if:**
- exactly one notification arrives;
- the alert rechecks before offering anything;
- after a confirm, the alert can't be used a second time.

---

## 9. Ask another site to watch for you (Mendwell calls W3GENT)

1. Open https://mendwell-agentic.vercel.app and click **Ask our agent**.
2. Ask: **Is the VoltParts Pixel 7a screen (SCR-PXL7A-01) in stock?** Allow VoltParts on the card.
3. When it says it's out of stock, type: **Yes please, have W3GENT tell me when it's back in stock.**
4. Allow **W3GENT** on the card, then click **Open W3GENT**.
5. W3GENT's own window opens. It says which site asked, shows the current stock, and offers "Also alert me in this browser".
6. Click **Start watch**. The window says **Watch started**. Close it.
7. Go to https://w3gent.vercel.app/app/watches.

✅ **Pass if:**
- Mendwell's chat shows W3GENT's short summary with a watch id;
- W3GENT's Watches page shows the watch with **"Started from mendwell-agentic.vercel.app"**;
- doing it again says **"You already watch this."**, and **Cancel** starts nothing.

---

## 10. Verify, list and share your own site

1. Open a site you run and click **Health**. Open **Ownership** and click **Get my code**.
2. Publish the line it shows at the address it gives (`/.well-known/w3gent-verify.txt`), then click **I've published it**.
3. The site moves to **Your sites** in the switcher, and its Overview shows **Next:**, the one thing worth doing next.
4. In **Open index listing**, click **List publicly**.
5. In **Public dashboard**, click **Turn on** and open the link in a private window.

✅ **Pass if:**
- an unpublished code says "No verification file at that address yet.";
- the public dashboard shows the site's health and nothing about your workspace; **Turn off** makes the link stop working.

---

## 11. Settings and Docs

1. **Settings:** your workspace, the AI model, notifications on or off, the **Activity** log (with "Chain intact" and the audit download), W3GENT's own public files, and **Clear this browser's workspace**.
2. **Help & docs:** how each part works, the rules for the open index, and how to call W3GENT from your site.
3. Old links still work: `/app/sites`, `/app/capabilities`, `/app/list` and `/app/activity` open their new places.

✅ **Pass if:** Activity matches what you did, and clearing the workspace returns you to the first screen.

---

## 12. Who's waiting and Callers (your site's numbers)

1. Open a site you verified. The Overview shows **Waiting**, **Calls** and **Alert → receipt**, the **Calls by site** chart, **Who's waiting** and **Who called**. Switch **Today · 7 days · 30 days**.
2. Open **Who's waiting**: each item with at least 3 watchers, the conditions they use and where watches were started. Click **Create a demand key**, copy it, reload: the key is gone and only **Replace key** and **Revoke key** remain.
3. Open **Callers**: calls through W3GENT (share links, embeds, alerts), with "Counting since".

✅ **Pass if:** no item with fewer than 3 watchers is named and no number under 3 is shown; an empty number shows "—" with its next step; the public dashboard shows the same cards.

---

## 13. Inbox, install and Receipts

1. Open **Inbox**: alerts waiting for you (**Review**, **Not now**), then the latest alerts and receipts.
2. On Android Chrome, install W3GENT (**Install W3GENT**, or the browser menu); it opens on the Inbox. Turn on notifications in Settings.
3. Turn the phone's network off and open W3GENT: you see "You're offline".
4. Act on an alert in the provider's window, then open **Receipts**: the receipt, what was true when you confirmed, and **Check with provider** ("Provider confirms: reserved"). **Export** saves `w3gent-receipts.json`.

✅ **Pass if:** a second alert for the same watch replaces the first notification; nothing in the offline page is about your data.

---

## 14. Drift Guard and owner alerts

1. Start a watch, then change the provider's files (on the test shop, or ask the owner of a test site). Open the next alert: it lists what changed and the **Continue** button stays off until you tick **I've reviewed these changes**.
2. **Settings → Notifications → Owner alerts**: one switch per verified site. With it on, at most one notification a day per site tells you what's new.

---

## 15. Ops console (owner only)

1. Open `https://w3gent-ops.shaiksameer5861.workers.dev` and sign in through Cloudflare Access.
2. Check **Growth**, **System health** and **Abuse**; try one action (for example pause a test site's call hook) and see it under **Recent actions**.

✅ **Pass if:** without Access the address refuses; no page shows a token, push endpoint or anything a person typed.

---

## 16. Export kit and call hook (verified owner)

1. Open your site, then **Actions & kit**, then **Export kit** and click **Make the kit**.
2. Click through the files; each has a header with `w3gent-kit-v1`, the date and your network file's hash. **Download kit (.zip)** and open it.
3. Under **Choose what w3gent.json allows**, pick a read, give your public feed's address and **Check feed**; pick fields and look at `w3gent.json`.
4. Put `bridge/w3gent-calls.js` on your site as `bridge/README.md` says. Call an action from a partner site, then open **Callers**: the caller shows as "hook" within a minute or two.

## 17. Callbacks to the calling site

1. In your own browser, on Mendwell, ask its assistant to watch a VoltParts part that is out of stock, and allow W3GENT.
2. In W3GENT's window, tick **Also tell mendwell-agentic.vercel.app when it happens** and start the watch.
3. On W3GENT's watch page you see **mendwell-agentic.vercel.app is told when this fires** with a stop button.
4. Restock the part in VoltParts' admin. Within a few minutes, open Mendwell again: it offers to book the repair.

## 18. Watch two things together

1. Add VoltParts and Mendwell, and read each one's actions on **Actions & kit**.
2. On **Watches**, open **Watch two things together**: VoltParts `stock > 0` for a part, and Mendwell `days_to_next_slot <= 2` for `battery`. Click **Watch both**.
3. When both become true you get one notification. Its page shows **Step 1 of 2** and **Step 2 of 2**; confirm each in that site's own window, then see both in **Receipts**.

## 19. Make a site watchable

1. Open https://w3gent.vercel.app/watchable and test `https://voltparts-agentic.vercel.app`: every line says Pass.
2. Under **Make w3gent.json**, read `https://voltparts-agentic.vercel.app/api/public/availability.json`: it says you already publish a file.
3. On VoltParts, under **Check fit**, press **Alert me when the Pixel 7a screen is back**, then **Start watch** on W3GENT. The watch shows on **Watches**.

## Quick checklist

| # | Test | Pass? |
|---|---|---|
| 1 | App opens; the menu fits desktop, tablet and phone | ☐ |
| 2 | Ask W3GENT answers with real data and keeps the chat across pages | ☐ |
| 3 | Add VoltParts and Mendwell; health pill shows the server check | ☐ |
| 4 | Health sections, full test, shared report | ☐ |
| 5 | Compare two sites | ☐ |
| 6 | Share link shows live data; revoke works | ☐ |
| 7 | Watch is active and checked by the server | ☐ |
| 8 | One notification with tabs closed; recheck; confirm or cancel | ☐ |
| 9 | Mendwell starts a W3GENT watch in W3GENT's window | ☐ |
| 10 | Verify, list, public dashboard on and off | ☐ |
| 11 | Settings (with Activity), Docs, old links, clear workspace | ☐ |
| 12 | Overview numbers, Who's waiting (floor of 3, key shown once), Callers | ☐ |
| 13 | Inbox, install on Android, offline page, Receipts check and export | ☐ |
| 14 | Drift Guard review; owner alerts per site | ☐ |
| 15 | Ops console behind Cloudflare Access | ☐ |

**If something looks wrong:** note the test number, what you clicked and what you saw, and take a screenshot.
