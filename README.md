# DOL Cap Intake

**Live:** https://buzzywrld.github.io/Dol-Cap-Intake/

ISO deal submission form for **DOL Capital Solutions** (De Osu Legacy LLC). One self-contained page: four visual steps, a live deal ticket (LTV / LTC / DSCR), and a lender-ready deal sheet on submit.

## Files
| File | What it is |
|---|---|
| `index.html` | The form (HTML, CSS and JS in one file) |
| `deal-schema.json` | Field definitions for AI agents and integrations |
| `llms.txt` | Plain-language instructions for AI agents |

## Where submissions go
Top of the `<script>` in `index.html`:

```js
const CONFIG = {
  contactEmail: 'contact@dolcapsolutions.com',
  endpoint: 'https://formsubmit.co/ajax/contact@dolcapsolutions.com'
};
```

FormSubmit emails each deal (formatted sheet + JSON) to the inbox. The first submission triggers a one-time activation email; click it. To send deals to a CRM, Notion or a Sheet instead, swap `endpoint` for a Make / Zapier / Apps Script webhook URL that accepts JSON.

## AI / automation
- `?mode=all` shows every field on one page.
- Prefill with query params using schema field names: `?loan_type=dscr&loan_amount=600000&value=800000&property_type=2_4_unit&property_state=NJ`
- `window.DOLIntake.fill(obj)`, `window.DOLIntake.getDeal()`, `await window.DOLIntake.submit()`

## Hosting
Served with GitHub Pages from `main` / root. To use a custom domain (e.g. `intake.dolcapsolutions.com`):
1. Repo **Settings → Pages → Custom domain**, enter the subdomain, save.
2. At the DNS provider add a `CNAME` record: host `intake`, value `buzzywrld.github.io`.
3. Once DNS resolves, tick **Enforce HTTPS**.
