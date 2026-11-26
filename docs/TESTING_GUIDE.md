# How to test W3GENT (what's built so far)

A simple walkthrough of everything that works today, Plans 1–7. Use **Google Chrome** on a computer. Each test takes a few minutes and you can do them in any order. The [quick checklist](#quick-checklist) at the end lists them all.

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

1. Go to https://w3gent.vercel.app and look at the landing page.
2. Open https://w3gent.vercel.app/app.
3. You should see the **Overview** and a menu: Overview, Discover, List your site, Compare, Sites, Capabilities, Watches, Activity, Settings, Docs.
4. At the bottom is the **W3GENT agent** chat panel.

✅ **Pass if:** the app loads, and the Overview shows your workspace with no errors.

---

## 2. Talk to W3GENT's agent

1. In the agent panel at the bottom, type: **What is in my workspace?**
2. Wait for the answer.

✅ **Pass if:** it answers with your real workspace (sites and activity), not invented data.

---

## 3. Add a site (Discover)

1. Click **Discover**.
2. In **Site address**, type `https://voltparts-agentic.vercel.app` and click **Import**.
3. A card asks to read VoltParts' public files. Click **Allow**.
4. Do the same for `https://mendwell-agentic.vercel.app`.
5. Scroll down to browse the **open index** of agentic sites (from the official directory, NANDA and listed sites).

✅ **Pass if:**
- both sites are imported and show up under **Sites**;
- if you click **Don't allow** instead, nothing is imported and nothing is sent.

---

## 4. Check a site (Sites, trust and live test)

1. Click **Sites**, then open **VoltParts**.
2. Look at the **trust card**: who owns it, what it can do, which partners it may contact, and when its files were last checked.
3. Look at the **graph** of its agents and tools.
4. Click **Run live test** and allow any cards.
5. When the test finishes, click **Share report** and open the link in a new tab.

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

1. Click **Capabilities**. Next to VoltParts, click **Read capabilities** and allow.
2. You'll see VoltParts' actions. `get_part_availability` says it's reusable, "read, any site".
3. Under it, click **Create a share**. For example, pick SKU `BAT-PXL7A-01`, quantity `1`, and any site.
4. Open the share's link in a new tab.
5. Back on Capabilities, **Revoke** the share, then reload the link.

✅ **Pass if:**
- the link shows VoltParts' live price and stock;
- after you revoke it, it says "This capability link was revoked."

---

## 7. Watch something (an agent that works while you're away)

1. On **Capabilities**, click **Watch this** next to `get_part_availability`. You can also go to **Watches** and pick it.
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

## 10. List your own site

1. Click **List your site**.
2. Paste a site's address. A readiness checklist shows what's ready and what's missing.
3. Listing a site publicly needs its owner to publish a small verification file. The page shows the exact line and the address to put it at, then **Check now**.

✅ **Pass if:** the checklist explains each item in plain words.

---

## 11. Settings, Activity and Docs

1. **Activity:** everything you did is listed, with no private details.
2. **Docs:** how each part works, the rules for the open index, and how to call W3GENT from your site.
3. **Settings:** notifications on or off, the AI model, and **Clear this browser's workspace**. Clearing deletes everything and starts fresh.

✅ **Pass if:** Activity matches what you did, and clearing the workspace leaves an empty app.

---

## Quick checklist

| # | Test | Pass? |
|---|---|---|
| 1 | App opens | ☐ |
| 2 | Agent answers with real data | ☐ |
| 3 | Import VoltParts and Mendwell | ☐ |
| 4 | Trust card, live test, shared report | ☐ |
| 5 | Compare two sites | ☐ |
| 6 | Share link shows live data; revoke works | ☐ |
| 7 | Watch is active and checked by the server | ☐ |
| 8 | One notification with tabs closed; recheck; confirm or cancel | ☐ |
| 9 | Mendwell starts a W3GENT watch in W3GENT's window | ☐ |
| 10 | Readiness checklist | ☐ |
| 11 | Activity, Docs, clear workspace | ☐ |

**If something looks wrong:** note the test number, what you clicked and what you saw, and take a screenshot.
