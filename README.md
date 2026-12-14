# DOL Cap Intake

**Live:** https://buzzywrld.github.io/Dol-Cap-Intake/

ISO deal submission form for **DOL Capital Solutions** (De Osu Levychin LLC). One self-contained page: four visual steps, a live deal ticket (LTV / LTC / DSCR), and a lender-ready deal sheet on submit.

## Files
| File | What it is |
|---|---|
| `index.html` | The form (HTML, CSS and JS in one file) |
| `deal-schema.json` | Field definitions for AI agents and integrations |
| `llms.txt` | Plain-language instructions for AI agents |

## Where submissions go
Top of the `<script>` in `index.html`:

Each submission goes to a Google Apps Script web app bound to the **DOL Deal Desk CRM** Google Sheet. The script:
- adds the deal as a row (status starts at `New`, ratios and deadline included)
- emails the deal sheet to contact@dolcapsolutions.com, with reply-to set to the ISO

The script lives in `apps-script/Code.gs`. The web app URL goes in `CONFIG.endpoint` at the top of the `<script>` in `index.html`. If the endpoint can't be reached, the ISO sees "Almost there" with a one-click email fallback, so nothing is lost silently.

### CRM columns
Deal ID, Received, **Status** (New, Reviewing, Need docs, Need info, Out to lenders, Term sheet, Closing, Closed, Dead), Next step, Lender, then every form field. Deadlines within 7 days turn red.

## Paste a deal email
ISOs can paste their normal deal email into "Paste the deal email". The form reads loan type, purpose, asset, address, amounts, credit, track record, deadline and exit from plain sentences, then asks only for what's missing.

## AI / automation
- `?mode=all` shows every field on one page.
- Prefill with query params using schema field names: `?loan_type=dscr&loan_amount=600000&value=800000&property_type=2_4_unit&property_state=NJ`
- `window.DOLIntake.fill(obj)`, `window.DOLIntake.getDeal()`, `await window.DOLIntake.submit()`

## ISO partner portal
`portal.html` (live at `/portal`). Partners sign in with their private link (`/portal#k=…`) or with a 6-digit code emailed to the address on the Reps tab (90-day session).

| Tab | What the partner sees |
|---|---|
| Submit a deal | The deal form, embedded, with their name/email/company locked from their profile |
| Pipeline | Their deals with a stepper (Received, In review, In process, Terms issued, Closing, Completed), dated activity, a **Needs** checklist with per-item upload, and any attribution flag. Deals from partners they brought on show as status only |
| Wallet | Personal, Referral and All payouts: earned, pending, payable, paid, with the fee rules spelled out |
| Referrals | Invite link (with the Agreement 4.2 disclaimer in the invite text) and one-off deal link |
| Profile | Accept the Referral Partner Agreement; upload W-9, ID, bank letter. Payouts stay on hold until DOL marks each verified |

Partner-facing wording never ties pay to loan size, closing or funding (Agreement 6.2, 3.2, 7.3). Lenders, Next step and internal notes are never sent.

### Payout rules (Settings tab)
Every rule from the Independent Referral Partner Agreement is a row in the **Settings** tab, so an amendment is a settings change:

| Setting | Default | Source |
|---|---|---|
| `fee_basis` | `client_collected` (switch to `all_gross` only after counsel signs off) | 6.2 |
| `tier_1_pct` / `tier_2_pct` / `tier_3_pct` | 10 / 15 / 20 | Schedule A |
| `payout_per` | `client` (or `deal`) | Schedule A |
| `referral_override_pct` | 0 (no override exists in the agreement) | |
| `attribution_lock_months` | 24 | 1.5 |
| `net_days` / `clawback_days` | 15 / 90 | 6.3 / 6.4 |
| `require_tax_docs` | Yes | 6.5, Schedule B |

A deal earns nothing when: Attribution is Self-referral or Existing Account, Hold reason is filled, Occupancy is Owner-occupied, or it is a 1-4 unit home without **Business purpose** and **Docs complete** marked Yes.

### What you fill in on the Deals tab
`Needs` (one item per line or `;`), `Tier` (1-3), `Business purpose`, `Docs complete`, `Fee collected (client)`, `Fee from lender`, `Fee collected date`, `Client refund date`, `Hold reason`. `Occupancy` and `Attribution` are set by the form. The **Payouts** tab recalculates on every edit; record a payment by filling `Paid date` and `Paid ref` there. Partner uploads land in a private Drive folder ("DOL Portal Uploads") and are logged on the **Uploads** tab. Status changes are logged on **Timeline** and emailed to portal partners.

Backend lives in `apps-script/Code.gs` (same web app URL). Rows are written by header name, so CRM columns can be moved; new columns and tabs are added automatically, nothing is cleared.

## Master portal (DOL team)

`/admin` is the desk for DOL only: every deal across every partner, status and next-step edits that update the partner's portal, the claims queue, payouts (mark paid with a transfer ref), and the partner roster (pause, W-9 / ID / bank checks).

- Sign-in is an emailed 6-digit code, only for addresses in the Sheet's Settings tab, `admin_emails`. Add or remove inboxes there; nothing about who can sign in lives in this public repo. Removing an address ends its session on the next request.
- Sessions last 14 days. Every change is written to the `Admin log` tab with who made it.
- Emails go out from Settings `send_from` (default contact@dolcapsolutions.com) when that address is a verified "Send mail as" alias in the script owner's Gmail; otherwise from the owner's own address.

### Messages and withdraw (Dec 14)

- **Message DOL**: a chat button on every portal screen, plus "Message DOL" on each deal card. Quick questions (deal status, what we need, how pay works) answer instantly from the partner's own data. Anything typed is saved to the **Messages** tab and emails the alert list (one email per partner per 5 minutes, 30 messages an hour max).
- Buzzy and Mani read and reply in the master portal **Inbox** (one thread per partner and deal). A reply shows in the partner's portal and emails them. Partners never see which DOL address replied.
- **Withdraw**: a partner can pull their own open deal with a reason. The row stays in the CRM with status **Withdrawn** and a **Withdraw reason** (audit trail and 24-month lock). DOL gets an email. To reopen, change the status in the master portal.

## Link previews and icons
`og-image.jpg` (1200×630) is the preview card for texts, iMessage, WhatsApp, LinkedIn and Slack. Favicons: `favicon.ico`, `favicon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`. Fonts and colors match dolcapsolutions.com (Playfair Display, DM Sans, gold `#e8c97a` on `#08080e`).

## Hosting
Served with GitHub Pages from `main` / root. To use a custom domain (e.g. `intake.dolcapsolutions.com`):
1. Repo **Settings → Pages → Custom domain**, enter the subdomain, save.
2. At the DNS provider add a `CNAME` record: host `intake`, value `buzzywrld.github.io`.
3. Once DNS resolves, tick **Enforce HTTPS**.

### Accounts and safety (Dec 14)
- Anyone can open an account at `/portal#signup`. The row lands on the Reps tab as Pending and turns Active when they enter the emailed code. Set Status to Paused to block someone.
- When an email is verified, earlier public-form deals with that ISO email show in that partner's portal.
- Public-form submitters get a receipt with a prefilled signup link (Settings `email_iso_receipt`).
- Every value written to the Sheet is stored as text if it starts with = + - @ (no formula injection). Deal IDs and Received dates come from the server.
- Possible duplicates are flagged in the `Possible duplicate` column (menu: Flag possible duplicate deals). Nothing is deleted.
- Alert recipients: Settings tab `alert_emails` (comma separated). Optional Script property `NOTIFY_EXTRA`. Keep personal emails out of this public repo.

### Deals sent before the portal (attribution)
- A verified login email that matches a deal's ISO email links the deal automatically ("Verified (email match)").
- Partners see "Sent Deals Before The Portal?" in Deals: masked matches by phone, name or company, plus claim by Deal ID. Claims land on the **Claims** tab as Pending; set Status to Approved or Rejected (applies on edit, or menu Apply approved claims).
- Network > Your connections: "Who sent you the DOL form?" and "Who did you send it to?" go to the Claims tab too. For a "Referred by" approval, put the parent's Rep ID (e.g. R003) in DOL note. An approved "Forwarded to" list makes that partner the parent of anyone on it who signs up.
- Two claims on one deal = Disputed. Payouts only run on deals submitted in the portal or with an Attribution status starting "Verified" (you can also type Verified there yourself).

