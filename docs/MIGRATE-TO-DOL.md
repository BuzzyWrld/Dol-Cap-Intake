# Move the backend to a DOL-owned account

Why: the backend runs under an account outside the dolcapsolutions.com Workspace, which cannot add contact@dolcapsolutions.com as a "Send mail as" alias. Portal emails therefore go out as "DOL Capital Solutions" from that non-DOL address. Running the backend from a dolcapsolutions.com account fixes this, because a same-domain alias needs no SMTP setup.

Who: Mani, signed in as **mani@dolcapsolutions.com** (DOL Workspace). About 20 minutes.

What carries over in the copy: every tab (Deals, Reps, Settings, Messages, Claims, Payouts, Timeline, Uploads, Admin log) and the script code.
What does NOT carry over: Script properties, triggers, the web app deployment, admin and partner sign-in sessions, and the uploads Drive folder.

## Before you start
- Pick a quiet time. Deals sent to the old URL after step 1 land in the OLD sheet; step 9 copies them across.
- On the old sheet, open Extensions > Apps Script > Project Settings (gear) > Script properties. Write down the values of `NOTIFY_EXTRA` and `ADMIN_EXTRA` if they exist. Do not copy `sess_...`, `adm_...` or `UPLOAD_ROOT`.

## 1. Copy the sheet
1. Open "DOL Deal Desk CRM" as mani@dolcapsolutions.com.
2. File > Make a copy. Name it `DOL Deal Desk CRM`, folder: a DOL shared drive or My Drive. Leave "Share it with the same people" unchecked. Click Make a copy.
3. Open the copy. Click Share > General access > Restricted. Add only the people who need it.

## 2. Add contact@ as a send-as alias (DOL Gmail)
1. Gmail (mani@dolcapsolutions.com) > gear > See all settings > Accounts > "Send mail as" > Add another email address.
2. Name `DOL Capital Solutions`, email `contact@dolcapsolutions.com`, keep "Treat as an alias" checked > Next.
3. Same domain, so Google adds it directly, or sends a confirmation to contact@ (click the link there).
4. It must show in the "Send mail as" list before step 5.

## 3. Paste the latest code
1. In the copy: Extensions > Apps Script. The copied Code.gs is there.
2. Select all in Code.gs, delete, paste the latest file from `apps-script/Code.gs` on the main branch of this repo. Save (Ctrl/Cmd+S).

## 4. Script properties
Project Settings (gear) > Script properties > Add script property. Re-enter `NOTIFY_EXTRA` and `ADMIN_EXTRA` with the values you wrote down. Save.

## 5. Deploy a NEW web app
1. Deploy > New deployment > gear > Web app.
2. Description `DOL backend`. Execute as: **Me (mani@dolcapsolutions.com)**. Who has access: **Anyone**.
3. Deploy > Authorize access > pick mani@dolcapsolutions.com > Advanced > Go to project > **Allow** (Sheets, Gmail send, Drive).
4. Copy the Web app URL (ends in `/exec`). This is the NEW URL.

## 6. Turn on tracking
Reload the sheet. Menu **DOL Portal > Turn on status-change tracking and emails**. Approve if asked. This also resets the Status dropdown on the Deals tab to the full list.

## 7. Check Settings
Settings tab: `send_from` = `contact@dolcapsolutions.com`. `admin_emails` lists the master portal addresses. `alert_emails` lists who gets alerts. Leave the pay rows (flat_pct, tiers) as they are.

## 8. Swap the URL on the site
The site stores the backend URL in ONE place:

- `config.js`, line 4: `window.DOL_ENDPOINT = '...'` (read by `index.html`, `portal.html` and `admin.html`)

Also update the documentation copy for AI agents:
- `llms.txt`, line 20 (Endpoint) and line 26 (curl example)

Change both to the NEW URL, commit to `main`. GitHub Pages serves it within about a minute.

## 9. Cutover check (same day)
1. Open the OLD sheet and the NEW sheet side by side, Deals tab.
2. Compare the last row number (row count) and the last Deal ID in each.
3. If the OLD sheet has rows the NEW one does not (deals sent during the swap), copy those whole rows into the NEW sheet at the bottom. Do the same for Messages, Claims and Uploads if their counts differ.
4. Submit one test deal on intake.dolcapsolutions.com. It must appear in the NEW sheet, and the alert email must come from contact@dolcapsolutions.com.
5. Sign in to intake.dolcapsolutions.com/admin. The code email must come from contact@.

## 10. After the cutover
- Everyone signs in again once: partner and admin sessions live in Script properties, which do not copy.
- Uploaded files stay in the old "DOL Portal Uploads" Drive folder (owned by the current script owner), and links in the Uploads tab still work for people it is shared with. Share that folder with mani@dolcapsolutions.com, or move the files into the new folder the new backend creates on its first upload.
- Old backend: in the OLD sheet's Apps Script, Deploy > Manage deployments > Archive the old web app once the NEW sheet has run cleanly for a few days. Do not delete the old sheet.
