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

## ISO rep portal
`portal.html` (live at `/portal`). Reps open a private link (`/portal#k=…`) once and stay signed in on that device.

- **Submit a deal** (default view): the same form, embedded, with the rep's name/email/company locked from their profile.
- **Pipeline**: the rep's own deals with a rep-facing status (Received, In review, Action needed, With lenders, Offer in, Closing, Funded, Declined) and the **Rep update** text from the CRM. Lenders, Next step and internal notes are never sent.
- **ISO program**: an invite link (`/portal#join=CODE`) that creates a Pending rep under them, plus a one-off deal link (`/?ref=CODE`). One referral level. Parents see their ISOs' deals as status only (product, amount, state, status), never borrower details.

Backend lives in `apps-script/Code.gs` (same web app URL). Rows are written by header name, so CRM columns can be moved. New columns (Rep ID, Parent rep ID, Referred by, Submitted via, Rep update, Status updated) are added to the right end automatically. A `Reps` tab holds reps; only a SHA-256 hash of each portal key is stored. Admin actions are in the Sheet's **DOL Portal** menu: Add a rep, Approve selected rep and send link, Issue new link (turns off the old one), Turn on status-change tracking.

## Link previews and icons
`og-image.jpg` (1200×630) is the preview card for texts, iMessage, WhatsApp, LinkedIn and Slack. Favicons: `favicon.ico`, `favicon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`. Fonts and colors match dolcapsolutions.com (Playfair Display, DM Sans, gold `#e8c97a` on `#08080e`).

## Hosting
Served with GitHub Pages from `main` / root. To use a custom domain (e.g. `intake.dolcapsolutions.com`):
1. Repo **Settings → Pages → Custom domain**, enter the subdomain, save.
2. At the DNS provider add a `CNAME` record: host `intake`, value `buzzywrld.github.io`.
3. Once DNS resolves, tick **Enforce HTTPS**.
