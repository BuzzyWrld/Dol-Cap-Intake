/**
 * DOL Deal Desk CRM: backend for intake.dolcapsolutions.com and the ISO rep portal.
 * Bound to the "DOL Deal Desk CRM" Google Sheet.
 *
 * Updating an existing install: paste this whole file over Code.gs, save, then
 * Deploy > Manage deployments > pencil icon > Version: New version > Deploy.
 * Editing the existing deployment keeps the same web app URL.
 * Reload the Sheet: a "DOL Portal" menu appears. Use it to add reps and issue portal links.
 *
 * Fresh install only: run setupFreshSheet() on an EMPTY sheet, then
 * Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone.
 */

// Extra inboxes go in Project Settings > Script properties > NOTIFY_EXTRA (comma separated), never in this public file.
/** Who gets deal, signup, upload and payout alerts: Settings tab > alert_emails (comma separated), plus Script property NOTIFY_EXTRA. */
/** Every email goes through here so partners see the DOL address, not the script owner's (Settings > send_from). */
let aliases_ = null;
/** Settings send_from if it is a verified Gmail "Send mail as" alias of the script owner, else ''. */
function fromAlias_() {
  let from = '';
  try { from = String(settings_().send_from || '').trim().toLowerCase(); } catch (_) {}
  if (!from) return '';
  try {
    if (aliases_ === null) {
      const c = CacheService.getScriptCache(), hit = c.get('gm_aliases');
      aliases_ = hit !== null ? JSON.parse(hit) : GmailApp.getAliases().map(a => String(a).toLowerCase());
      if (hit === null) c.put('gm_aliases', JSON.stringify(aliases_), 21600);
    }
    return aliases_.indexOf(from) >= 0 ? from : '';
  } catch (err) { console.error(err); return ''; }
}
function mail_(m) {
  const from = fromAlias_();
  if (from) {
    try {
      GmailApp.sendEmail(m.to, m.subject, m.body, {from: from, name: m.name || 'DOL Capital Solutions', replyTo: m.replyTo || from});
      return;
    } catch (err) { console.error(err); }
  }
  MailApp.sendEmail(Object.assign({name: 'DOL Capital Solutions'}, m));
}
/** Saves a Gmail DRAFT for a principal to review and send. Nothing is sent. Returns the draft id. */
function draft_(m) {
  const from = fromAlias_(), o = {name: 'DOL Capital Solutions'};
  if (from) { o.from = from; o.replyTo = from; }
  return GmailApp.createDraft(m.to, m.subject, m.body, o).getId();
}
function notifyTo_() {
  let list = '';
  try { list = String(settings_().alert_emails || ''); } catch (_) {}
  try { list += ',' + (PropertiesService.getScriptProperties().getProperty('NOTIFY_EXTRA') || ''); } catch (_) {}
  const seen = {}, out = list.split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) && !seen[x] && (seen[x] = 1));
  return (out.length ? out : ['contact@dolcapsolutions.com']).join(',');
}
const SHEET_NAME = 'Deals';
const REPS_SHEET = 'Reps';
const PORTAL_URL = 'https://intake.dolcapsolutions.com/portal';
const FORM_URL = 'https://intake.dolcapsolutions.com/';

const COLUMNS = [
  ['Deal ID', 'deal_id', 120], ['Received', 'received', 95], ['Status', 'status', 115], ['Next step', 'next_step', 260],
  ['Lender', 'lender', 130], ['Product', 'loan_type', 110], ['Purpose', 'purpose', 110], ['Asset', 'property_type', 110],
  ['Address', 'property_address', 170], ['City', 'property_city', 100], ['State', 'property_state', 55],
  ['Loan amount', 'loan_amount', 105], ['Value', 'value', 100], ['Rehab budget', 'rehab_budget', 100], ['ARV', 'arv', 100],
  ['Existing debt', 'existing_debt', 100], ['Borrower cash', 'borrower_equity', 100], ['Monthly rent', 'monthly_rent', 95], ['NOI', 'noi', 95],
  ['LTV', 'ltv', 60], ['LTC', 'ltc', 60], ['ARV-LTV', 'arv_ltv', 70], ['DSCR est', 'dscr', 70],
  ['Deadline', 'close_date', 95], ['Close timeline', 'close_timeline', 95], ['Exit', 'exit_strategy', 115],
  ['Borrower', 'borrower_name', 170], ['Credit', 'fico', 80], ['Experience', 'experience', 90],
  ['ISO', 'iso_name', 120], ['ISO company', 'iso_company', 150], ['ISO email', 'iso_email', 190], ['ISO phone', 'iso_phone', 110],
  ['Docs ready', 'docs_ready', 180], ['Docs link', 'docs_link', 160], ['Notes', 'notes', 360], ['Source', 'source', 100],
  ['Units', 'units', 55], ['Revenue', 'annual_revenue', 100], ['Yrs in biz', 'time_in_business', 70], ['Industry', 'industry', 110],
  // Portal columns. Added to the right end of an existing sheet automatically; nothing is cleared.
  ['Rep ID', 'rep_id', 70], ['Parent rep ID', 'parent_rep_id', 90], ['Referred by', 'referred_by', 90], ['Submitted via', 'submitted_via', 100],
  ['Rep update', 'rep_update', 260], ['Status updated', 'status_updated', 110],
  // v1 portal columns. Occupancy and Attribution are set by the form; the rest are yours to fill.
  ['Occupancy', 'occupancy', 110], ['Attribution', 'attribution', 170], ['Hold reason', 'hold_reason', 170],
  ['Needs', 'needs', 240], ['Docs folder', 'docs_folder', 160],
  ['Tier', 'tier', 60], ['Business purpose', 'bp_verified', 90], ['Docs complete', 'docs_complete', 90],
  ['Fee collected (client)', 'fee_client', 120], ['Fee from lender', 'fee_lender', 110], ['Fee collected date', 'fee_date', 110], ['Client refund date', 'refund_date', 110],
  ['Possible duplicate', 'dup_of', 150],
  // Attribution for deals sent before the portal: Verified (portal, email match or approved claim), Claim pending, Disputed, or blank.
  ['Attribution status', 'attr_status', 150], ['Attribution note', 'attr_note', 220],
  // DOL-set rate for this deal (overrides the partner's rate and the default). Set from the master portal.
  ['Rate %', 'rate_pct', 70],
  // Set when the partner withdraws a deal in the portal. The row is never deleted (audit trail and the 24-month lock).
  ['Withdraw reason', 'withdraw_reason', 200],
  // Residential (owner-occupied) deals go to our residential lending partner. "CCM: David Schley" = borrower sent to his CrossCountry application link.
  ['Routed to', 'routed', 140],
  // Test rows (email with +doltest, or name starting DOL Test): no alerts, no CCM handoff, left out of admin totals.
  ['Test', 'test', 55],
  // Where the deal came from, from ?src= on the link (for example leo-meta, lender-decline, connector:partner). Scored on the Sources tab.
  ['Source tag', 'src', 140],
  // Deal ops: who the deal is waiting on (Client, Lender, DOL, ISO) and since when. The hourly sweep fills Ops flag:
  // DOL over 4 business hours is flagged and emailed to the principals once; Client, Lender and ISO get a chase DRAFT every 48 hours.
  // Chase to = the email a chase draft goes to (blank: the ISO email for Client and ISO waits; Lender waits need it filled).
  ['Waiting on', 'waiting_on', 90], ['Waiting since', 'waiting_since', 110], ['Chase to', 'chase_to', 170], ['Last chase', 'last_chase', 110], ['Ops flag', 'ops_flag', 240],
  // Triage: basic checks run on every new deal. Flags only, a deal is never blocked. Title / contract name = owner on the vesting deed (refi)
  // or buyer on the purchase contract; fill it when you have it and the borrower match is checked.
  ['Title / contract name', 'title_name', 170], ['Triage flags', 'triage', 320]
];
const REP_COLUMNS = ['Rep ID', 'Name', 'Company', 'Email', 'Phone', 'Ref code', 'Parent rep ID', 'Status', 'Key hash', 'Key issued', 'Created', 'Notes',
  'Agreement accepted', 'Agreement version', 'W-9 verified', 'ID verified', 'Bank verified', 'Docs folder',
  'Says referred by', 'Says forwarded to', 'Rate %', 'Source tag'];
const REP_STATUSES = ['Pending', 'Active', 'Paused'];
// What a rep sees for each internal status. Lenders and internal notes are never sent to reps.
// Wording follows the Referral Partner Agreement: no lender, funding or placement language toward partners.
const REP_STATUS = {'New': 'Received', 'Reviewing': 'In review', 'On hold': 'In review', 'Need docs': 'Action needed', 'Need info': 'Action needed',
  'Out to lenders': 'In process', 'Term sheet': 'Terms issued', 'Closing': 'Closing', 'Closed': 'Completed', 'Dead': 'Declined', 'Withdrawn': 'Withdrawn'};
const REP_STEPS = ['Received', 'In review', 'In process', 'Terms issued', 'Closing', 'Completed'];
const STATUSES = ['New', 'Reviewing', 'On hold', 'Need docs', 'Need info', 'Out to lenders', 'Term sheet', 'Closing', 'Closed', 'Dead', 'Withdrawn'];
const MONEY = ['loan_amount', 'value', 'rehab_budget', 'arv', 'existing_debt', 'borrower_equity', 'monthly_rent', 'noi', 'annual_revenue', 'fee_client', 'fee_lender'];
const PCT = ['ltv', 'ltc', 'arv_ltv'];
const LABELS = {
  loan_type: {bridge: 'Bridge', dscr: 'DSCR / Rental', construction: 'Construction', fix_flip: 'Fix & Flip', commercial: 'Commercial RE', business_capital: 'Business Capital', mca: 'MCA', multifamily: 'Multifamily', const_to_perm: 'Const-to-Perm', other: 'Other', residential: 'Home loan'},
  purpose: {purchase: 'Purchase', refinance: 'Refinance', cash_out_refi: 'Cash-out refi', construction_draw: 'New build', working_capital: 'Working capital', equipment: 'Equipment', abl: 'Asset-based line', acquisition: 'Acquisition', refinance_debt: 'Refi debt'},
  property_type: {sfr: 'SFR', '2_4_unit': '2-4 Unit', multifamily_5plus: '5+ Units', mixed_use: 'Mixed-Use', retail: 'Retail', office: 'Office', industrial: 'Industrial', land: 'Land'},
  close_timeline: {asap: 'ASAP', '30_days': '30 days', '60_days': '60 days', '90_plus_days': '90+ days'},
  exit_strategy: {sell: 'Sell', refi_dscr: 'Refi to DSCR', refi_conventional: 'Refi to bank/perm', hold: 'Hold'},
  fico: {lt_620: '< 620', '620_679': '620-679', '680_719': '680-719', '720_759': '720-759', '760_plus': '760+'},
  experience: {'0': 'First deal', '1_2': '1-2 deals', '3_9': '3-9 deals', '10_plus': '10+ deals'},
  occupancy: {investment: 'Investment', owner_occupied: 'Owner-occupied'}
};

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return byName_(SHEET_NAME) || ss.getSheets()[0].setName(SHEET_NAME);
}

/* ---------- rows are mapped by header name, so columns can be moved or added safely ---------- */

function headers_(sh) {
  const lc = sh.getLastColumn();
  return lc ? sh.getRange(1, 1, 1, lc).getValues()[0].map(h => String(h).trim()) : [];
}
/** Adds any missing CRM headers to the right end. Never clears or reorders. */
function ensureHeaders_(sh) {
  const have = headers_(sh);
  const missing = COLUMNS.map(c => c[0]).filter(h => have.indexOf(h) < 0);
  if (missing.length) {
    sh.getRange(1, have.length + 1, 1, missing.length).setValues([missing])
      .setFontWeight('bold').setFontColor('#E8C97A').setBackground('#121215');
  }
  return have.concat(missing);
}
const KEY_BY_HEADER = {}; COLUMNS.forEach(([h, k]) => { KEY_BY_HEADER[h] = k; });

function cell_(key, d) {
  const c = d.calculated || {};
  let v = key in c ? c[key] : d[key];
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.join(', ');
  if (LABELS[key] && LABELS[key][v]) return LABELS[key][v];
  if (key === 'received' || key === 'close_date' || key === 'status_updated' || key === 'fee_date' || key === 'refund_date' || key === 'waiting_since' || key === 'last_chase') { const dt = new Date(String(v).length === 10 ? v + 'T12:00:00' : v); return isNaN(dt) ? v : dt; }
  return v;
}
/** Text that starts with = + - @ (or a tab/CR) would run as a Sheets formula. Store it as plain text. */
function safe_(v) { return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }
function safeRow_(arr) { return arr.map(safe_); }
function toRow_(d, hdrs) { return safeRow_(hdrs.map(h => KEY_BY_HEADER[h] ? cell_(KEY_BY_HEADER[h], d) : '')); }

/** Fresh install only. Refuses to run on a sheet that already has deals. */
function setupFreshSheet() {
  const sh = sheet_();
  if (sh.getLastRow() > 1) throw new Error('Deals already has data. setupFreshSheet() would erase it, so it stopped. Nothing was changed.');
  sh.clear();
  const n = COLUMNS.length;
  sh.getRange(1, 1, 1, n).setValues([COLUMNS.map(c => c[0])])
    .setFontWeight('bold').setFontColor('#E8C97A').setBackground('#121215').setVerticalAlignment('middle');
  sh.setFrozenRows(1); sh.setFrozenColumns(3); sh.setRowHeight(1, 34);
  COLUMNS.forEach(([, , w], i) => sh.setColumnWidth(i + 1, w));
  const col = key => COLUMNS.findIndex(c => c[1] === key) + 1;
  const rows = sh.getMaxRows() - 1;
  MONEY.forEach(k => sh.getRange(2, col(k), rows).setNumberFormat('$#,##0'));
  PCT.forEach(k => sh.getRange(2, col(k), rows).setNumberFormat('0.0%'));
  sh.getRange(2, col('dscr'), rows).setNumberFormat('0.00"x"');
  ['received', 'close_date', 'status_updated', 'fee_date', 'refund_date'].forEach(k => sh.getRange(2, col(k), rows).setNumberFormat('mmm d, yyyy'));
  ['notes', 'next_step', 'rep_update'].forEach(k => sh.getRange(2, col(k), rows).setWrap(true));
  sh.getRange(2, 1, rows, n).setVerticalAlignment('top');

  const status = sh.getRange(2, col('status'), rows);
  ensureStatusValidation_(sh);
  const colors = {'New': '#FFF4CC', 'Reviewing': '#E3ECFF', 'On hold': '#F3D6F0', 'Need docs': '#FFE3D6', 'Need info': '#FFE3D6', 'Out to lenders': '#E6DDFB', 'Term sheet': '#D9F2E4', 'Closing': '#C8EBD5', 'Closed': '#B5E1C5', 'Dead': '#E5E5E5', 'Withdrawn': '#EDE7DA'};
  const rules = Object.entries(colors).map(([s, bg]) => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s).setBackground(bg).setRanges([status]).build());
  const deadline = sh.getRange(2, col('close_date'), rows);
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND(' + deadline.getCell(1, 1).getA1Notation() + '<>"",' + deadline.getCell(1, 1).getA1Notation() + '-TODAY()<=7)')
    .setBackground('#F8D0C8').setFontColor('#8A1C0C').setRanges([deadline]).build());
  sh.setConditionalFormatRules(rules);
  if (sh.getFilter()) sh.getFilter().remove();
  sh.getRange(1, 1, sh.getMaxRows(), n).createFilter();
}

/* ---------- reps ---------- */

function repsSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = byName_(REPS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(REPS_SHEET);
    sh.getRange(1, 1, 1, REP_COLUMNS.length).setValues([REP_COLUMNS])
      .setFontWeight('bold').setFontColor('#E8C97A').setBackground('#121215');
    sh.setFrozenRows(1);
    sh.getRange(2, REP_COLUMNS.indexOf('Status') + 1, sh.getMaxRows() - 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(REP_STATUSES, true).build());
    sh.hideColumns(REP_COLUMNS.indexOf('Key hash') + 1);
  }
  if (!due_('reps_headers')) return sh;
  const have = headers_(sh), missing = REP_COLUMNS.filter(h => have.indexOf(h) < 0);
  if (missing.length) sh.getRange(1, have.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold').setFontColor('#E8C97A').setBackground('#121215');
  return sh;
}
/** All rows of a sheet as objects keyed by header, plus _row (1-based sheet row). */
function records_(sh) {
  const mk = memo_ && sh.getName();
  if (mk && memo_[mk]) return memo_[mk];
  const vals = sh.getDataRange().getValues(); // one call instead of three
  if (vals.length < 2) return mk ? (memo_[mk] = []) : [];
  const h = vals[0].map(x => String(x).trim());
  let last = vals.length; while (last > 1 && vals[last - 1].every(x => x === '' || x == null)) last--;
  const out = vals.slice(1, last).map((r, i) => { const o = {_row: i + 2}; h.forEach((k, j) => { o[k] = r[j]; }); return o; });
  if (mk) memo_[mk] = out;
  return out;
}
function setCells_(sh, row, obj) {
  memo_ = null; if (sh.getName() === SETTINGS_SHEET) { settingsMemo_ = null; try { CacheService.getScriptCache().remove(SETTINGS_CACHE); } catch (_) {} } // a write makes memoized reads stale
  const h = headers_(sh);
  Object.keys(obj).forEach(k => { const j = h.indexOf(k); if (j >= 0) sh.getRange(row, j + 1).setValue(safe_(obj[k])); });
}
function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function newKey_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function newRefCode_(name, reps) {
  const base = String(name || 'rep').toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]/g, '').slice(0, 12) || 'rep';
  const taken = {}; reps.forEach(r => { taken[String(r['Ref code']).toLowerCase()] = 1; });
  let code;
  do { code = base + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 4).toUpperCase(); } while (taken[code.toLowerCase()]);
  return code;
}
function nextRepId_(reps) {
  const n = reps.reduce((m, r) => Math.max(m, parseInt(String(r['Rep ID']).replace(/\D/g, ''), 10) || 0), 0);
  return 'R' + String(n + 1).padStart(3, '0');
}
function repByKey_(key) {
  if (!key || String(key).length < 32) return null;
  const h = hash_(key);
  if (String(key).indexOf('s.') === 0) { // session from email sign-in
    const sess = JSON.parse(PropertiesService.getScriptProperties().getProperty('sess_' + h) || 'null');
    if (!sess || sess.exp < Date.now()) return null;
    return records_(repsSheet_()).filter(r => r['Rep ID'] === sess.rep && r['Status'] === 'Active')[0] || null;
  }
  return records_(repsSheet_()).filter(r => r['Key hash'] === h && r['Status'] === 'Active')[0] || null;
}
function repByCode_(code) {
  if (!code) return null;
  const c = String(code).trim().toLowerCase();
  return records_(repsSheet_()).filter(r => String(r['Ref code']).toLowerCase() === c && r['Status'] === 'Active')[0] || null;
}
/** A partner's own rate override (Reps tab "Rate %", set by DOL only), or 0. */
function repRate_(r) { const n = num_(r && r['Rate %']); return n != null && n > 0 && n <= 50 ? n : 0; }
function publicRep_(r) {
  return {rep_id: r['Rep ID'], name: r['Name'], company: r['Company'], email: r['Email'], phone: r['Phone'], ref_code: r['Ref code'],
    agreement_accepted: iso_(r['Agreement accepted']), agreement_version: r['Agreement version'] || '',
    w9: yes_(r['W-9 verified']), id: yes_(r['ID verified']), bank: yes_(r['Bank verified']), payout_ready: repReady_(r),
    says_referred_by: r['Says referred by'] || '', says_forwarded_to: r['Says forwarded to'] || '',
    rate: repRate_(r)};
}

/* ---------- web app ---------- */

/** Intake form and portal post here (text/plain JSON). A post with no action is a deal submission. */
// Reads run side by side. Only actions that write take the script lock, so one partner's page load never waits behind another's.
const READ_ACTIONS = {ping: 1, boot: 1, me: 1, pipeline: 1, referrals: 1, wallet: 1, claimables: 1, messages: 1, login_start: 1, admin_start: 1, admin_overview: 1, admin_payouts: 1};
const BACKEND_VERSION = 'ops-4';
function doPost(e) {
  resetRequest_();
  let p = {};
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (_) { return json_({ok: false, error: 'bad_json'}); }
  if (p.website) return json_({ok: true}); // honeypot: bots fill it, people never see it
  const a = p.action || 'submit';
  if (a === 'ping') return json_({ok: true, version: BACKEND_VERSION});
  if (READ_ACTIONS[a]) memoOn_(); // read-only requests read each tab once
  const lock = READ_ACTIONS[a] ? null : LockService.getScriptLock();
  if (lock && !lock.tryLock(20000)) return json_({ok: false, error: 'busy'});
  try {
    if (a === 'submit') return json_(submit_(p));
    if (a === 'join') return json_(signup_(p)); // old join links use the same verified flow
    if (a === 'signup') return json_(signup_(p));
    if (a === 'login_start') return json_(loginStart_(p));
    if (a === 'login_verify') return json_(loginVerify_(p));
    if (a === 'admin_start') return json_(adminStart_(p));
    if (a === 'admin_verify') return json_(adminVerify_(p));
    if (String(a).indexOf('admin_') === 0) {
      const who = adminByKey_(p.key);
      if (!who) return json_({ok: false, error: 'invalid_key'});
      return json_(admin_(who, a, p));
    }
    const rep = repByKey_(p.key);
    if (!rep) return json_({ok: false, error: 'invalid_key'});
    if (a === 'boot') return json_(boot_(rep));
    if (a === 'me') return json_({ok: true, rep: publicRep_(rep), portal_url: PORTAL_URL, form_url: FORM_URL, terms: publicTerms_()});
    if (a === 'pipeline') return json_(pipeline_(rep));
    if (a === 'referrals') return json_(referrals_(rep));
    if (a === 'wallet') return json_(wallet_(rep));
    if (a === 'upload') return json_(upload_(rep, p));
    if (a === 'accept_agreement') return json_(acceptAgreement_(rep));
    if (a === 'request_payout') return json_(requestPayout_(rep));
    if (a === 'signout') return json_(signout_(p.key));
    if (a === 'claimables') return json_(claimables_(rep));
    if (a === 'claim') return json_(claim_(rep, p));
    if (a === 'connections') return json_(connections_(rep, p));
    if (a === 'messages') return json_(messages_(rep));
    if (a === 'send_message') return json_(sendMessage_(rep, p));
    if (a === 'withdraw') return json_(withdraw_(rep, p));
    return json_({ok: false, error: 'unknown_action'});
  } catch (err) {
    console.error(err);
    return json_({ok: false, error: String(err)});
  } finally { if (lock) lock.releaseLock(); }
}

/* ---------- speed helpers ---------- */

/** Runs a write from inside a read action under the script lock (no-op wrap if this request already holds it). */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (lock.hasLock && lock.hasLock()) return fn();
  if (!lock.tryLock(20000)) throw new Error('busy');
  if (memo_) memo_ = {}; // re-read under the lock: another request may have written meanwhile
  try { return fn(); } finally { lock.releaseLock(); }
}
/** Per-request memo of whole-tab reads. Only switched on for read-only work, after any writes in that request. */
let memo_ = null, sheets_ = {};
function memoOn_() { memo_ = {}; }
/** Tab lookup, remembered for the rest of the request. */
function byName_(name) { return sheets_[name] || (sheets_[name] = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name)); }
/** Cache values over 100 KB are split into pieces (CacheService limit). */
function cachePutBig_(k, str, ttl) {
  try {
    const c = CacheService.getScriptCache(), size = 90000, n = Math.ceil(str.length / size);
    if (n > 20) return;
    const o = {}; o[k] = 'parts:' + n; for (let i = 0; i < n; i++) o[k + '_' + i] = str.slice(i * size, (i + 1) * size);
    c.putAll(o, ttl);
  } catch (err) { console.error(err); }
}
function cacheGetBig_(k) {
  try {
    const c = CacheService.getScriptCache(), head = c.get(k);
    if (!head || head.indexOf('parts:') !== 0) return null;
    const n = Number(head.slice(6)), keys = []; for (let i = 0; i < n; i++) keys.push(k + '_' + i);
    const got = c.getAll(keys); let s = '';
    for (let i = 0; i < n; i++) { if (got[keys[i]] == null) return null; s += got[keys[i]]; }
    return s;
  } catch (_) { return null; }
}
/** Payouts as last calculated if fresh (5 min, or until any write), else recalculated once under the lock. */
const PAYOUTS_FRESH = 'po_fresh', PAYOUTS_TTL = 300;
function payoutRows_() {
  if (CacheService.getScriptCache().get(PAYOUTS_FRESH)) return records_(payoutsSheet_()).filter(o => o['Payout ID']);
  return withLock_(() => recalcPayouts_());
}
/** Header and dropdown checks run at most every 6 hours instead of on every request. */
function due_(k) { return onceFor_('due_' + k, 21600); }
let claimed_ = false;
/** Clears per-request memos (Apps Script starts each request fresh; this keeps tests and triggers honest too). */
function resetRequest_() { memo_ = null; sheets_ = {}; claimed_ = false; settingsMemo_ = null; }
/** One round trip for the whole partner portal: profile, terms, deals, wallet, network, older deals, messages. */
function boot_(rep) {
  claimDeals_(rep); payoutRows_(); // the only writes, done first
  if (!memo_) memoOn_();
  return {ok: true, version: BACKEND_VERSION, rep: publicRep_(rep), terms: publicTerms_(), portal_url: PORTAL_URL, form_url: FORM_URL,
    pipeline: pipeline_(rep), wallet: wallet_(rep), referrals: referrals_(rep), claimables: claimables_(rep), messages: messages_(rep)};
}
/** Time trigger (every 10 minutes, set by "Turn on status-change tracking"): keeps payouts current so page loads only read. */
function warmUp() {
  resetRequest_();
  try { withLock_(() => recalcPayouts_()); } catch (err) { console.error(err); }
  try { if (due_('ops_triggers_' + BACKEND_VERSION)) ensureOpsTriggers_(); } catch (err) { console.error(err); } // new deploys turn the sweep on by themselves
}

function submit_(p) {
  const d = p.deal;
  if (!d || !d.loan_type || !d.loan_amount) return {ok: false, error: 'missing required fields'};
  // Home loan pre-qual (home-loan.html): a borrower for a home they will live in. Always routed to CCM, never paid, no partner receipt.
  const homeLoan = p.form === 'home_loan';
  if (homeLoan) {
    d.loan_type = 'residential'; d.occupancy = 'owner_occupied';
    d.notes = 'Home loan pre-qual. Borrower: ' + [d.iso_name, d.iso_email, d.iso_phone].filter(Boolean).join(' / ') + '. Consented to contact by CrossCountry Mortgage.';
  }
  // Never trust rep fields sent by the browser: they come only from the Reps tab below.
  ['rep_id', 'parent_rep_id', 'referred_by', 'submitted_via', 'rep_update', 'status_updated', 'lender', 'next_step', 'routed'].forEach(k => { delete d[k]; });
  Object.keys(d).forEach(k => { if (typeof d[k] === 'string') d[k] = d[k].slice(0, 2000); });
  const existing = records_(sheet_());
  const taken = {}; existing.forEach(r => { taken[String(r['Deal ID'])] = 1; });
  // Keep the form's ID only if it is well formed and unused; otherwise the server issues one.
  // A home-loan page resend (network dropped after the save) returns the saved row instead of a second one.
  if (homeLoan && taken[d.deal_id]) {
    const prev = existing.filter(r => String(r['Deal ID']) === String(d.deal_id))[0];
    if (prev && String(prev['ISO email']).toLowerCase() === String(d.iso_email || '').toLowerCase()) {
      const again = {ok: true, deal_id: d.deal_id, repeat: true}; if (String(prev['Routed to'] || '').trim() || yes_(prev['Test'])) again.apply_url = ccmUrl_(); return again;
    }
  }
  if (!/^DOL-\d{6}-[A-Z0-9]{4}$/.test(String(d.deal_id || '')) || taken[d.deal_id]) {
    do { d.deal_id = 'DOL-' + Utilities.formatDate(new Date(), 'America/New_York', 'yyMMdd') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X'); } while (taken[d.deal_id]);
  }
  d.received = new Date().toISOString(); // server time only: attribution depends on it
  d.status = 'New'; d.source = homeLoan ? 'Home loan pre-qual' : 'Intake form'; d.submitted_via = 'Public form';
  d.status_updated = new Date().toISOString();
  if (p.key) {
    const rep = repByKey_(p.key);
    if (!rep) return {ok: false, error: 'invalid_key'};
    d.rep_id = rep['Rep ID']; d.parent_rep_id = rep['Parent rep ID'] || '';
    d.iso_name = rep['Name']; d.iso_email = rep['Email'] || d.iso_email;
    if (rep['Company']) d.iso_company = rep['Company'];
    if (rep['Phone']) d.iso_phone = rep['Phone'];
    d.submitted_via = 'Portal'; d.source = 'Portal'; d.attr_status = 'Verified (portal)';
  } else if (p.ref) {
    const ref = repByCode_(p.ref);
    if (ref) { d.referred_by = ref['Rep ID']; d.submitted_via = 'Referral link'; }
  }
  if (!d.iso_email) return {ok: false, error: 'missing required fields'};
  d.src = cleanSrc_(p.src || d.src, p.src_type || d.src_type); delete d.src_type;
  ['dup_of', 'attr_status', 'attr_note', 'attribution', 'hold_reason', 'needs', 'docs_folder', 'tier', 'rate_pct', 'withdraw_reason', 'bp_verified', 'docs_complete', 'fee_client', 'fee_lender', 'fee_date', 'refund_date',
    'waiting_on', 'waiting_since', 'chase_to', 'last_chase', 'ops_flag', 'title_name', 'triage'].forEach(k => { delete d[k]; });
  const sh = sheet_();
  const hdrs = ensureHeaders_(sh);
  d.attribution = attribution_(d, existing);
  d.dup_of = dupOf_(d, existing);
  const test = isTest_(d);
  if (test) { d.test = 'Yes'; d.status = 'Withdrawn'; d.withdraw_reason = 'Test submission'; }
  const ccm = d.occupancy === 'owner_occupied';
  if (ccm && !test) {
    d.hold_reason = 'Owner-occupied: route to residential partner. No referral fee.';
    d.routed = CCM_ROUTE; d.lender = 'David Schley (CCM)';
    d.next_step = 'Borrower applies at the CCM link (URLA). Confirm with David that it came in.';
  }
  if (!test && !d.routed) { d.waiting_on = 'DOL'; d.waiting_since = d.received; } // a new deal waits on DOL until someone reviews it
  if (!test) { try { d.triage = triageOf_(recordOf_(d, hdrs), existing, true).join('\n'); } catch (err) { console.error(err); } }
  sh.appendRow(toRow_(d, hdrs));
  try { CacheService.getScriptCache().removeAll([OVERVIEW_CACHE, PAYOUTS_FRESH]); } catch (_) {} // settings did not change: keep them cached
  const row = sh.getLastRow();
  logEvent_(d.deal_id, 'Received', d.submitted_via === 'Portal' ? 'Submitted in the portal' : 'Submitted on the deal form');
  let who = '\nAttribution: ' + d.attribution + (d.triage ? '\nTriage (flags only, not blocked):\n- ' + d.triage.split('\n').join('\n- ') : '');
  if (d.rep_id) who += '\nPortal rep: ' + d.rep_id + (d.parent_rep_id ? ' (brought on by ' + d.parent_rep_id + ')' : '');
  else if (d.referred_by) who += '\nReferred by: ' + d.referred_by;
  if (!test) try {
    mail_({to: notifyTo_(), replyTo: d.iso_email, subject: dealSubject_(d),
      body: (p.deal_sheet || JSON.stringify(d, null, 2)) + who + '\n\nCRM row ' + row + ': ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
  } catch (mailErr) { console.error(mailErr); }
  if (!homeLoan && !test && !d.rep_id && yes_(settings_().email_iso_receipt) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.iso_email)) && onceFor_('rc_' + hash_(String(d.iso_email).toLowerCase()), 21600) && budget_('receipt', 25)) {
    const q = ['signup=1', 'email=' + encodeURIComponent(d.iso_email), 'name=' + encodeURIComponent(d.iso_name || ''), 'company=' + encodeURIComponent(d.iso_company || '')].join('&');
    try {
      mail_({to: d.iso_email, replyTo: 'contact@dolcapsolutions.com', name: 'DOL Capital Solutions', subject: 'Deal received: ' + d.deal_id,
        body: 'We received your deal ' + d.deal_id + '. You will hear back within 24 hours.\n\nTrack it live in your partner portal:\n' + PORTAL_URL + '#' + q});
    } catch (mailErr) { console.error(mailErr); }
  }
  const out = {ok: true, deal_id: d.deal_id, row: row};
  if (ccm) out.apply_url = ccmUrl_();
  return out;
}
const CCM_ROUTE = 'CCM: David Schley';
/** Test submissions: an email with +doltest, or a name starting "DOL Test". */
function isTest_(d) {
  const emails = [d.iso_email, d.borrower_email].map(x => String(x || '').toLowerCase());
  return emails.some(e => /\+doltest@/.test(e)) || /^dol test\b/i.test(String(d.iso_name || '').trim()) || /^dol test\b/i.test(String(d.borrower_name || '').trim());
}
function ccmUrl_() { const u = String(settings_().ccm_apply_url || '').trim(); return /^https:\/\//.test(u) ? u : ''; }

function iso_(v) { return v instanceof Date ? v.toISOString() : (v ? String(v) : ''); }
function num_(v) { const n = parseFloat(String(v).replace(/[^0-9.]/g, '')); return isNaN(n) ? null : n; }

function pipeline_(rep) {
  claimDeals_(rep);
  const id = rep['Rep ID'];
  const deals = records_(sheet_());
  const names = {}; records_(repsSheet_()).forEach(r => { names[r['Rep ID']] = r['Name']; });
  const events = eventsByDeal_();
  const base = r => ({deal_id: r['Deal ID'], received: iso_(r['Received']), product: r['Product'], amount: num_(r['Loan amount']),
    state: r['State'], status: repStatus_(r), status_updated: iso_(r['Status updated'] || r['Received'])});
  const mine = deals.filter(r => r['Rep ID'] === id).map(r => Object.assign(base(r), {
    purpose: r['Purpose'], city: r['City'], borrower: r['Borrower'], rep_update: r['Rep update'] || '',
    needs: needsList_(r['Needs']), uploads: uploadsFor_(r['Deal ID']), flag: partnerFlag_(r),
    routed: String(r['Routed to'] || '').trim() ? 'residential' : '', apply_url: String(r['Routed to'] || '').trim() ? ccmUrl_() : '',
    timeline: timeline_(r, events[r['Deal ID']] || [])}));
  // Downline: status only. No borrower, address, financials, lender or notes.
  const downline = deals.filter(r => r['Rep ID'] !== id && (r['Parent rep ID'] === id || r['Referred by'] === id)).map(r => Object.assign(base(r), {
    from: r['Rep ID'] ? (names[r['Rep ID']] || r['Rep ID']) : (r['ISO'] || 'Referral link')}));
  const byDate = (a, b) => String(b.received).localeCompare(String(a.received));
  return {ok: true, mine: mine.sort(byDate), downline: downline.sort(byDate), steps: REP_STEPS};
}

function referrals_(rep) {
  const id = rep['Rep ID'];
  const deals = records_(sheet_());
  const subs = records_(repsSheet_()).filter(r => r['Parent rep ID'] === id).map(r => {
    const theirs = deals.filter(d => d['Rep ID'] === r['Rep ID']);
    return {name: r['Name'], company: r['Company'], status: r['Status'], joined: iso_(r['Created']),
      deals: theirs.length, completed: theirs.filter(d => d['Status'] === 'Closed').length};
  });
  const oneOff = deals.filter(d => d['Referred by'] === id && !d['Rep ID']).length;
  const t = publicTerms_();
  return {ok: true, override_pct: t.override_pct, ref_code: rep['Ref code'], join_url: PORTAL_URL + '#join=' + rep['Ref code'],
    deal_url: FORM_URL + '?ref=' + rep['Ref code'], home_url: FORM_URL + 'home-loan?ref=' + rep['Ref code'], subs: subs, referral_link_deals: oneOff};
}

/** Someone opened a rep's join link and signed up. Goes in as Pending until you approve. */
function join_(p) {
  const name = String(p.name || '').trim().slice(0, 80), email = String(p.email || '').trim().toLowerCase().slice(0, 120);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {ok: false, error: 'name_and_email_required'};
  const parent = repByCode_(p.ref);
  if (!parent) return {ok: false, error: 'invalid_ref'};
  const sh = repsSheet_(); const reps = records_(sh);
  if (String(parent['Email']).toLowerCase() === email) return {ok: false, error: 'self_referral'};
  if (reps.some(r => String(r['Email']).toLowerCase() === email)) return {ok: true, pending: true}; // already on file; same answer, nothing leaks
  const row = {'Rep ID': nextRepId_(reps), 'Name': name, 'Company': String(p.company || '').slice(0, 80), 'Email': email,
    'Phone': String(p.phone || '').slice(0, 30), 'Ref code': newRefCode_(name, reps), 'Parent rep ID': parent['Rep ID'],
    'Status': 'Pending', 'Created': new Date(), 'Notes': 'Joined via ' + parent['Name'] + "'s link", 'Source tag': cleanSrc_(p.src, p.src_type)};
  sh.appendRow(safeRow_(headers_(sh).map(h => row[h] !== undefined ? row[h] : '')));
  try {
    mail_({to: notifyTo_(), subject: 'New ISO signup: ' + name + ' (via ' + parent['Name'] + ')',
      body: name + (row['Company'] ? ' · ' + row['Company'] : '') + '\n' + email + (row['Phone'] ? ' · ' + row['Phone'] : '') +
        '\nBrought on by: ' + parent['Name'] + ' (' + parent['Rep ID'] + ')' +
        '\n\nTo approve: open the Reps tab, click their row, then DOL Portal > Approve selected rep and send link.\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
  } catch (mailErr) { console.error(mailErr); }
  return {ok: true, pending: true};
}

/** Open signup from the portal or the form's "Track it" link. Creates a Pending row; the email code makes it Active. */
function signup_(p) {
  bustOverview_();
  const name = String(p.name || '').trim().slice(0, 80), email = String(p.email || '').trim().toLowerCase().slice(0, 120);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {ok: false, error: 'name_and_email_required'};
  const sh = repsSheet_(), reps = records_(sh);
  const found = reps.filter(r => String(r['Email']).toLowerCase() === email)[0];
  const cache = CacheService.getScriptCache(), h = hash_(email);
  const parent = p.ref ? repByCode_(p.ref) : null;
  const viaParent = parent && String(parent['Email']).toLowerCase() !== email;
  const details = {name: name, company: String(p.company || '').trim().slice(0, 80), phone: String(p.phone || '').trim().slice(0, 30), parent: viaParent ? parent['Rep ID'] : ''};
  if (found) {
    // Details and the inviting partner apply only when the inbox owner enters the code (see loginVerify_).
    if (found['Status'] === 'Pending') cache.put('sd_' + h, JSON.stringify(details), 3600);
    if (found['Status'] === 'Active' || found['Status'] === 'Pending') sendCode_(email, '', found['Status'] === 'Active' ? found['Phone'] : '');
    return {ok: true}; // same answer, nothing leaks
  }
  if (!budget_('signup', 40)) return {ok: false, error: 'busy'};
  cache.put('sd_' + h, JSON.stringify(details), 3600);
  const row = {'Rep ID': nextRepId_(reps), 'Name': name, 'Company': details.company, 'Email': email,
    'Phone': details.phone, 'Ref code': newRefCode_(name, reps), 'Parent rep ID': '',
    'Status': 'Pending', 'Created': new Date(), 'Notes': 'Signed up in the portal', 'Source tag': cleanSrc_(p.src, p.src_type)};
  sh.appendRow(safeRow_(headers_(sh).map(h => row[h] !== undefined ? row[h] : '')));
  sendCode_(email);
  try {
    mail_({to: notifyTo_(), subject: 'New partner signup: ' + name + (viaParent ? ' (via ' + parent['Name'] + ')' : ''),
      body: name + (row['Company'] ? ' · ' + row['Company'] : '') + '\n' + email + (row['Phone'] ? ' · ' + row['Phone'] : '') +
        '\n\nTheir account opens when they enter the emailed code. To block someone, set Status to Paused on the Reps tab.\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
  } catch (mailErr) { console.error(mailErr); }
  return {ok: true};
}
/** Deals sent on the public form with this partner's (verified) email now show in their portal. */
function claimDeals_(rep) {
  const email = String(rep['Email'] || '').toLowerCase();
  if (!email || claimed_) return 0;
  claimed_ = true;
  const sh = sheet_();
  const match = r => !r['Rep ID'] && String(r['ISO email']).trim().toLowerCase() === email && !/^Disputed/.test(String(r['Attribution status']));
  if (!records_(sh).some(match)) return 0; // usual case: nothing to claim, no write, no lock
  return withLock_(() => {
    ensureHeaders_(sh);
    let n = 0;
    records_(sh).forEach(r => { if (match(r)) { setCells_(sh, r._row, {'Rep ID': rep['Rep ID'], 'Attribution status': 'Verified (email match)'}); n++; } });
    if (n) bustOverview_();
    return n;
  });
}

/* ---------- attribution for deals sent before the portal ---------- */
// Claims tab: partners ask for deals and name who sent them the form. DOL sets Status to Approved or Rejected.
const CLAIMS_SHEET = 'Claims';
const CLAIM_COLUMNS = ['Time', 'Claim ID', 'Rep ID', 'Partner', 'Type', 'Deal ID', 'Detail', 'Evidence', 'Status', 'DOL note', 'Applied'];
function claimsSheet_() {
  const isNew = !byName_(CLAIMS_SHEET);
  const sh = tab_(CLAIMS_SHEET, CLAIM_COLUMNS);
  if (isNew && sh.getMaxRows() > 1) sh.getRange(2, CLAIM_COLUMNS.indexOf('Status') + 1, sh.getMaxRows() - 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Pending', 'Approved', 'Rejected'], true).build());
  return sh;
}
const digits_ = v => String(v || '').replace(/\D/g, '').slice(-10);
const month_ = v => { const d = new Date(v); return isNaN(d) ? '' : Utilities.formatDate(d, 'America/New_York', 'MMM yyyy'); };
/** Masked view of a deal for a partner who has not been approved for it: no borrower, address or contact data. */
function masked_(r) { return {deal_id: r['Deal ID'], product: r['Product'], state: r['State'], amount: num_(r['Loan amount']), month: month_(r['Received'])}; }
function claimsOf_(repId) { return records_(claimsSheet_()).filter(c => c['Rep ID'] === repId); }

/** Unlinked deals that look like this partner's (same phone, or same name, or same company). Masked. */
function claimables_(rep) {
  claimDeals_(rep);
  const name = norm_(rep['Name']), co = norm_(rep['Company']), ph = digits_(rep['Phone']);
  const mine = {}; claimsOf_(rep['Rep ID']).forEach(c => { if (c['Type'] === 'Submitter') mine[c['Deal ID']] = c['Status']; });
  const out = records_(sheet_()).filter(r => r['Deal ID'] && !r['Rep ID'] && (
      (ph.length === 10 && digits_(r['ISO phone']) === ph) || (name && norm_(r['ISO']) === name) || (co && co.length > 3 && norm_(r['ISO company']) === co) || mine[r['Deal ID']]))
    .map(r => Object.assign(masked_(r), {claim: mine[r['Deal ID']] || ''}));
  return {ok: true, deals: out, referred_by: rep['Says referred by'] || '', forwarded_to: rep['Says forwarded to'] || ''};
}

/** Partner asks for a deal (from the list, or by the deal ID on their receipt). DOL approves on the Claims tab. */
function claim_(rep, p) {
  bustOverview_();
  const id = String(p.deal_id || '').trim().toUpperCase().slice(0, 20);
  const sh = sheet_(); ensureHeaders_(sh);
  const row = records_(sh).filter(r => String(r['Deal ID']).toUpperCase() === id)[0];
  if (!row) return {ok: false, error: 'not_found'};
  if (row['Rep ID'] === rep['Rep ID']) return {ok: true, already: true};
  const cs = claimsSheet_(), all = records_(cs);
  if (all.some(c => c['Rep ID'] === rep['Rep ID'] && c['Deal ID'] === row['Deal ID'] && c['Type'] === 'Submitter' && c['Status'] !== 'Rejected')) return {ok: true, pending: true};
  if (all.filter(c => c['Rep ID'] === rep['Rep ID'] && c['Status'] === 'Pending').length >= 25) return {ok: false, error: 'too_many'};
  const others = all.filter(c => c['Deal ID'] === row['Deal ID'] && c['Type'] === 'Submitter' && c['Rep ID'] !== rep['Rep ID'] && c['Status'] !== 'Rejected');
  const contested = others.length > 0 || !!row['Rep ID'];
  const ev = ['Form ISO: ' + (row['ISO'] || '-') + ' / ' + (row['ISO email'] || '-') + ' / ' + (row['ISO phone'] || '-'),
    'Partner: ' + rep['Name'] + ' / ' + rep['Email'] + ' / ' + (rep['Phone'] || '-')].join('\n');
  cs.appendRow(safeRow_([new Date(), 'C' + Utilities.getUuid().slice(0, 6).toUpperCase(), rep['Rep ID'], rep['Name'], 'Submitter', row['Deal ID'],
    String(p.note || '').slice(0, 300), ev, 'Pending', contested ? 'Contested: another partner also claims this deal' : '', '']));
  setCells_(sh, row._row, {'Attribution status': contested ? 'Disputed' : 'Claim pending'});
  try { mail_({to: notifyTo_(), subject: 'Deal claim: ' + rep['Name'] + ' says ' + row['Deal ID'] + ' is theirs' + (contested ? ' (DISPUTED)' : ''),
    body: ev + '\n\nApprove or reject on the Claims tab (Status column).\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()}); } catch (err) { console.error(err); }
  return {ok: true, pending: true, disputed: contested};
}

/** "Who sent you the form?" and "Who did you send it to?" Saved on the Reps tab and queued for DOL to approve. */
function connections_(rep, p) {
  const by = String(p.referred_by || '').trim().slice(0, 200), to = String(p.forwarded_to || '').trim().slice(0, 1000);
  const rs = repsSheet_(), cs = claimsSheet_(), now = new Date();
  const upd = {};
  if (by && by !== rep['Says referred by']) { upd['Says referred by'] = by;
    cs.appendRow(safeRow_([now, 'C' + Utilities.getUuid().slice(0, 6).toUpperCase(), rep['Rep ID'], rep['Name'], 'Referred by', '', by, matchRepText_(by, rep), 'Pending', '', ''])); }
  if (to && to !== rep['Says forwarded to']) { upd['Says forwarded to'] = to;
    cs.appendRow(safeRow_([now, 'C' + Utilities.getUuid().slice(0, 6).toUpperCase(), rep['Rep ID'], rep['Name'], 'Forwarded to', '', to, '', 'Pending', '', ''])); }
  if (Object.keys(upd).length) {
    setCells_(rs, rep._row, upd);
    try { mail_({to: notifyTo_(), subject: 'Partner connections: ' + rep['Name'],
      body: (by ? 'Says referred by: ' + by + '\n' : '') + (to ? 'Says forwarded the form to: ' + to + '\n' : '') + '\nApprove on the Claims tab.\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()}); } catch (err) { console.error(err); }
  }
  return {ok: true};
}
/** Best guess at which partner a typed name/email means, for DOL's review. Never applied without approval. */
function matchRepText_(text, self) {
  const t = String(text).toLowerCase(), hits = records_(repsSheet_()).filter(r => r['Rep ID'] !== self['Rep ID'] && (
    (r['Email'] && t.indexOf(String(r['Email']).toLowerCase()) >= 0) || (r['Ref code'] && t.indexOf(String(r['Ref code']).toLowerCase()) >= 0) ||
    (norm_(r['Name']).length > 3 && norm_(t).indexOf(norm_(r['Name'])) >= 0)));
  return hits.length === 1 ? 'Likely ' + hits[0]['Rep ID'] + ' ' + hits[0]['Name'] : hits.length ? 'Several matches: ' + hits.map(r => r['Rep ID']).join(', ') : 'No partner match yet';
}
/** The partner whose APPROVED "forwarded to" list contains this email. */
function inviterFor_(email) {
  const e = String(email || '').toLowerCase(); if (!e) return '';
  const c = records_(claimsSheet_()).filter(x => x['Type'] === 'Forwarded to' && x['Status'] === 'Approved' && String(x['Detail']).toLowerCase().indexOf(e) >= 0)[0];
  return c ? c['Rep ID'] : '';
}
/** Apply every Approved claim not yet applied. Runs when the Claims tab is edited, or from the menu. */
function applyClaims_() {
  const cs = claimsSheet_(), claims = records_(cs), dsh = sheet_(), rs = repsSheet_();
  ensureHeaders_(dsh);
  let n = 0;
  claims.forEach(c => {
    if (c['Applied'] || (c['Status'] !== 'Approved' && c['Status'] !== 'Rejected')) return;
    const deals = records_(dsh), reps = records_(rs);
    if (c['Type'] === 'Submitter') {
      const d = deals.filter(r => r['Deal ID'] === c['Deal ID'])[0];
      if (d && c['Status'] === 'Approved') {
        const rival = claims.some(o => o !== c && o['Type'] === 'Submitter' && o['Deal ID'] === c['Deal ID'] && o['Status'] === 'Approved' && o['Rep ID'] !== c['Rep ID']);
        setCells_(dsh, d._row, rival ? {'Attribution status': 'Disputed', 'Attribution note': 'Two approved claims: pick one'} :
          {'Rep ID': c['Rep ID'], 'Attribution status': 'Verified (approved claim ' + c['Claim ID'] + ')', 'Attribution note': c['DOL note'] || ''});
      } else if (d && c['Status'] === 'Rejected' && /^(Claim pending|Disputed)/.test(String(d['Attribution status']))) {
        const open = claims.some(o => o !== c && o['Type'] === 'Submitter' && o['Deal ID'] === c['Deal ID'] && o['Status'] === 'Pending');
        setCells_(dsh, d._row, {'Attribution status': open ? 'Claim pending' : ''});
      }
    } else if (c['Type'] === 'Referred by' && c['Status'] === 'Approved') {
      // DOL confirms the parent by writing the Rep ID (e.g. R003) in DOL note; otherwise use a single clear match.
      const m = String(c['DOL note'] || '').match(/\bR\d{3,}\b/) || String(c['Evidence'] || '').match(/^Likely (R\d{3,})/);
      const pid = m ? (m[1] || m[0]) : '';
      const me = reps.filter(r => r['Rep ID'] === c['Rep ID'])[0];
      if (me && pid && pid !== me['Rep ID'] && reps.some(r => r['Rep ID'] === pid)) setCells_(rs, me._row, {'Parent rep ID': pid});
    } else if (c['Type'] === 'Forwarded to' && c['Status'] === 'Approved') {
      reps.filter(r => !r['Parent rep ID'] && r['Rep ID'] !== c['Rep ID'] && r['Email'] && String(c['Detail']).toLowerCase().indexOf(String(r['Email']).toLowerCase()) >= 0)
        .forEach(r => setCells_(rs, r._row, {'Parent rep ID': c['Rep ID'], 'Notes': 'Parent from an approved "forwarded to" list'}));
    }
    cs.getRange(c._row, CLAIM_COLUMNS.indexOf('Applied') + 1).setValue(new Date()); n++;
  });
  if (n) recalcPayouts_();
  return n;
}
function menuApplyClaims() { const n = applyClaims_(); SpreadsheetApp.getUi().alert(n + ' claim(s) applied.'); }

function short$_(n) {
  n = num_(n); if (n == null) return '';
  if (n >= 1e6) return '$' + Number((n / 1e6).toFixed(2)) + 'M';
  if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
  return '$' + n;
}
function dealSubject_(d) {
  if (d.routed) return '[CCM residential] ' + dealSubject0_(d);
  return dealSubject0_(d);
}
function dealSubject0_(d) {
  const prod = (LABELS.loan_type && LABELS.loan_type[d.loan_type]) || d.loan_type || 'Deal';
  return 'New deal ' + d.deal_id + ': ' + prod + ' · ' + short$_(d.loan_amount) + (d.property_state ? ' · ' + String(d.property_state).slice(0, 20) : '') + (d.dup_of ? ' · possible duplicate of ' + d.dup_of : '');
}
/** Same borrower and same address or amount within 60 days = flag only. Nothing is ever deleted. */
/** Same property = same street address + same city. Borrower and amount only add a note, never required. Withdrawn and Dead rows are never matched. */
const ADDR_WORDS = {street: 'st', avenue: 'ave', av: 'ave', road: 'rd', drive: 'dr', boulevard: 'blvd', lane: 'ln', court: 'ct', place: 'pl', terrace: 'ter', parkway: 'pkwy', highway: 'hwy', circle: 'cir',
  north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw'};
function addrKey_(addr, city) {
  let a = String(addr || '').toLowerCase().split(',')[0];
  a = a.replace(/\s(#|apt|apartment|unit|suite|ste|fl|floor|rm|room)\b.*$/, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const c = norm_(city);
  if (c && a.slice(-c.length) === c) a = a.slice(0, -c.length).trim(); // "2 Uthe Blvd Ravena"
  a = a.split(' ').map(w => ADDR_WORDS[w] || w).join(' ');
  return /^\d/.test(a) ? a : ''; // a key needs a street number, so "Portfolio: ..." never matches
}
function dupMatch_(addr, city, borrower, amount, rows) {
  const k = addrKey_(addr, city), c = norm_(city);
  if (!k) return null;
  const hit = rows.filter(r => !/^(Withdrawn|Dead)$/.test(String(r['Status'] || '')) && addrKey_(r['Address'], r['City']) === k &&
    (!c || !norm_(r['City']) || norm_(r['City']) === c))[0];
  if (!hit) return null;
  const why = ['same address' + (c && norm_(hit['City']) ? ' and city' : '')];
  if (borrower && norm_(hit['Borrower']) && (norm_(hit['Borrower']).indexOf(norm_(borrower)) >= 0 || norm_(borrower).indexOf(norm_(hit['Borrower'])) >= 0)) why.push('similar borrower');
  const a1 = num_(amount), a2 = num_(hit['Loan amount']);
  if (a1 && a2 && Math.abs(a1 - a2) / Math.max(a1, a2) <= 0.1) why.push('amount within 10%');
  return {id: String(hit['Deal ID']), why: why.join(', ')};
}
function dupOf_(d, rows) {
  const m = dupMatch_(d.property_address, d.property_city, d.borrower_name, d.loan_amount, rows);
  return m ? m.id + ' (' + m.why + ')' : '';
}
/** Menu: mark existing rows that look like duplicates (email backfill + form). Flags only. */
function menuFlagDuplicates() {
  const sh = sheet_(); ensureHeaders_(sh);
  const rows = records_(sh), h = headers_(sh), col = h.indexOf('Possible duplicate') + 1;
  let n = 0;
  rows.forEach((r, i) => {
    if (r['Possible duplicate'] || /^(Withdrawn|Dead)$/.test(String(r['Status'] || ''))) return; // never overwrite, never re-flag closed rows
    const m = dupMatch_(r['Address'], r['City'], r['Borrower'], r['Loan amount'], rows.slice(0, i));
    if (m) { sh.getRange(r._row, col).setValue(m.id + ' (' + m.why + ')'); n++; }
  });
  SpreadsheetApp.getUi().alert(n + ' possible duplicate(s) flagged in the "Possible duplicate" column. Nothing was deleted.');
}

function doGet() { return json_({ok: true, service: 'DOL Deal Desk CRM', version: BACKEND_VERSION}); } // open the web app URL to see which version is live
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- admin menu in the Sheet ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('DOL Portal')
    .addItem('Add a rep…', 'menuAddRep')
    .addItem('Approve selected rep and send link', 'menuApproveSelected')
    .addItem('Issue new link for selected rep', 'menuReissueSelected')
    .addSeparator()
    .addItem('Recalculate partner payouts', 'menuRecalcPayouts')
    .addItem('Flag possible duplicate deals', 'menuFlagDuplicates')
    .addItem('Apply approved claims', 'menuApplyClaims')
    .addItem('Score sources (Sources tab)', 'menuScoreSources')
    .addItem('Run deal ops sweep now', 'menuOpsSweep')
    .addItem('Send approval digest now', 'menuApprovalDigest')
    .addItem('Run triage checks on open deals', 'menuTriage')
    .addItem('Open payout settings', 'menuSettings')
    .addSeparator()
    .addItem('Turn on status-change tracking and emails', 'installStatusTrigger')
    .addToUi();
}

function issueLink_(sh, rep, sendEmail) {
  const key = newKey_();
  setCells_(sh, rep._row, {'Key hash': hash_(key), 'Key issued': new Date(), 'Status': 'Active'});
  const link = PORTAL_URL + '#k=' + key;
  let mailed = false;
  if (sendEmail && rep['Email']) {
    try {
      mail_({to: rep['Email'], replyTo: 'contact@dolcapsolutions.com', name: 'DOL Capital Solutions',
        subject: 'Your DOL Capital Solutions ISO portal',
        body: 'Hi ' + String(rep['Name']).split(' ')[0] + ',\n\nHere is your private portal link. Bookmark it and do not share it: anyone with it can see your pipeline.\n\n' + link +
          '\n\nSubmit deals, track their status, and grab your referral link to bring on other ISOs.\n\nDOL Capital Solutions'});
      mailed = true;
    } catch (e) { console.error(e); }
  }
  return {link: link, mailed: mailed};
}
function showLink_(rep, res) {
  const t = HtmlService.createHtmlOutput('<div style="font:14px sans-serif"><p><b>' + rep['Name'] + '</b>' + (res.mailed ? ' was emailed this link.' : ': copy this link and send it to them.') +
    ' It is shown only once; the sheet stores a scrambled copy. Issuing a new link turns this one off.</p><textarea style="width:100%;height:70px" onclick="this.select()">' + res.link + '</textarea></div>').setWidth(520).setHeight(200);
  SpreadsheetApp.getUi().showModalDialog(t, 'Portal link');
}
function menuAddRep() {
  const ui = SpreadsheetApp.getUi();
  const n = ui.prompt('Add a rep', 'Full name', ui.ButtonSet.OK_CANCEL); if (n.getSelectedButton() !== ui.Button.OK) return;
  const em = ui.prompt('Add a rep', 'Email (their portal link can be sent here)', ui.ButtonSet.OK_CANCEL); if (em.getSelectedButton() !== ui.Button.OK) return;
  const co = ui.prompt('Add a rep', 'Company (optional)', ui.ButtonSet.OK_CANCEL);
  const sh = repsSheet_(); const reps = records_(sh);
  const name = n.getResponseText().trim(), email = em.getResponseText().trim().toLowerCase();
  if (!name) return ui.alert('Name is required.');
  const row = {'Rep ID': nextRepId_(reps), 'Name': name, 'Company': co.getResponseText().trim(), 'Email': email,
    'Ref code': newRefCode_(name, reps), 'Status': 'Active', 'Created': new Date(), 'Notes': 'Added by admin'};
  sh.appendRow(safeRow_(headers_(sh).map(h => row[h] !== undefined ? row[h] : '')));
  const rep = records_(sh).filter(r => r['Rep ID'] === row['Rep ID'])[0];
  const send = email && ui.alert('Email the portal link to ' + email + ' now?', ui.ButtonSet.YES_NO) === ui.Button.YES;
  showLink_(rep, issueLink_(sh, rep, send));
}
function selectedRep_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(); const sh = ss.getActiveSheet();
  if (sh.getName() !== REPS_SHEET) { SpreadsheetApp.getUi().alert('Open the Reps tab and click the rep\'s row first.'); return null; }
  const row = sh.getActiveRange().getRow();
  const rep = records_(sh).filter(r => r._row === row)[0];
  if (!rep) { SpreadsheetApp.getUi().alert('Click a rep row (not the header).'); return null; }
  return {sh: sh, rep: rep};
}
function menuApproveSelected() {
  const s = selectedRep_(); if (!s) return;
  const ui = SpreadsheetApp.getUi();
  const send = s.rep['Email'] && ui.alert('Approve ' + s.rep['Name'] + ' and email their link to ' + s.rep['Email'] + '?', ui.ButtonSet.YES_NO) === ui.Button.YES;
  showLink_(s.rep, issueLink_(s.sh, s.rep, send));
}
function menuReissueSelected() {
  const s = selectedRep_(); if (!s) return;
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('Issue a new link for ' + s.rep['Name'] + '? Their old link stops working.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  showLink_(s.rep, issueLink_(s.sh, s.rep, false));
}

/* ---------- status changes show up in the rep's pipeline ---------- */

/** Deal ID column: warning-only protection, so a stray keystroke asks "are you sure?" before it changes an ID. Nobody is locked out. */
function protectDealIds_(sh) {
  try {
    const col = headers_(sh).indexOf('Deal ID') + 1; if (!col) return;
    const desc = 'DOL: Deal IDs link Timeline, Payouts, Messages and Uploads. Do not edit.';
    if (sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).some(p => p.getDescription() === desc)) return;
    sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).protect().setDescription(desc).setWarningOnly(true);
  } catch (err) { console.error(err); }
}
function installStatusTrigger() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'onDealEdit').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onDealEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'warmUp').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('warmUp').timeBased().everyMinutes(10).create();
  ensureOpsTriggers_(true); ensureWaitingValidation_(sheet_());
  ensureHeaders_(sheet_()); ensureStatusValidation_(sheet_(), true); protectDealIds_(sheet_()); repsSheet_(); settings_(); timelineSheet_(); uploadsSheet_(); payoutsSheet_(); claimsSheet_();
  SpreadsheetApp.getUi().alert('Done. When you change a deal\'s Status, Rep update or Needs, the partner\'s portal updates and (if notify_partners is Yes in Settings) they get an email. Fee columns recalculate payouts.');
}
/** Stamps "Status updated", logs the partner-facing timeline, emails the partner, and recalculates payouts when fee columns change. */
function onDealEdit(e) {
  const sh = e.range.getSheet();
  // Hand edits on these tabs change what partners and the master portal see: drop the cached copies so the next load is current.
  if ([PAYOUTS_SHEET, REPS_SHEET, SETTINGS_SHEET, MESSAGES_SHEET, UPLOADS_SHEET].indexOf(sh.getName()) >= 0) { bustOverview_(); return; }
  if ((sh.getName() !== SHEET_NAME && sh.getName() !== CLAIMS_SHEET) || e.range.getRow() < 2) return;
  resetRequest_();
  const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return;
  try { bustOverview_(); if (sh.getName() === CLAIMS_SHEET) applyClaims_(); else onDealEdit_(e, sh); } finally { lock.releaseLock(); }
}
function onDealEdit_(e, sh) {
  const h = headers_(sh);
  const c1 = e.range.getColumn(), c2 = c1 + e.range.getNumColumns() - 1;
  const hit = name => { const c = h.indexOf(name) + 1; return c && c >= c1 && c <= c2; };
  if (hit('Status') || hit('Rep update') || hit('Needs')) {
    const su = h.indexOf('Status updated') + 1;
    if (su) sh.getRange(e.range.getRow(), su, e.range.getNumRows(), 1).setValue(new Date());
  }
  if (['Title / contract name', 'Borrower', 'Address', 'City', 'Purpose'].some(hit) && e.range.getNumRows() === 1) retriageRow_(sh, e.range.getRow());
  if (hit('Waiting on')) { // a new owner restarts the clock and the chase cycle
    const r0 = e.range.getRow(), nr = e.range.getNumRows();
    [['Waiting since', new Date()], ['Last chase', ''], ['Ops flag', '']].forEach(([name, v]) => { const c = h.indexOf(name) + 1; if (c) sh.getRange(r0, c, nr, 1).setValue(v); });
  }
  const single = e.range.getNumRows() === 1 && e.range.getNumColumns() === 1;
  if (single && (hit('Status') || hit('Needs'))) {
    const row = records_(sh).filter(r => r._row === e.range.getRow())[0];
    if (row) {
      const before = hit('Status') ? REP_STATUS[e.oldValue] || 'Received' : null;
      const now = repStatus_(row);
      if (hit('Status') && before !== now) { logEvent_(row['Deal ID'], now, ''); notifyPartner_(row, now); }
      if (hit('Needs') && String(e.value || '').trim() && needsList_(row['Needs']).length) notifyPartner_(row, 'Action needed');
    }
  }
  if (['Fee collected (client)', 'Fee from lender', 'Fee collected date', 'Client refund date', 'Tier', 'Rate %', 'Business purpose', 'Docs complete', 'Attribution', 'Hold reason', 'Occupancy'].some(hit)) {
    try { recalcPayouts_(); } catch (err) { console.error(err); }
  }
}

/**
 * The live script also had a one-time seedCrewDeals() that loaded deals received by
 * email before the form existed. It is left out of this public repo because it holds
 * borrower details. Deal data lives only in the private CRM Sheet.
 */

/* =====================================================================
 * Portal v1: settings, attribution, timeline, uploads, payouts, sign-in.
 * Payout rules follow the Independent Referral Partner Agreement:
 *   6.2  pay on consulting fees actually collected (fee_basis = client_collected)
 *   1.5  24-month attribution lock (Existing Account)
 *   6.3  Net 15 after the trigger; 6.4 90-day clawback; 6.5 W-9/W-8 before payment
 *   Sch. A  tiers 10/15/20%, single payout per referred Client. Default flat_pct = 0 so the signed tiers govern. Set flat_pct only after Schedule A is amended in writing.
 * Every rule is a row in the Settings tab, so a signed amendment is a settings change, not a rebuild.
 * ===================================================================== */

const SETTINGS_SHEET = 'Settings', TIMELINE_SHEET = 'Timeline', UPLOADS_SHEET = 'Uploads', PAYOUTS_SHEET = 'Payouts';
const SETTING_DEFAULTS = [
  ['fee_basis', 'client_collected', 'client_collected = pay only on consulting fees the client paid DOL (Agreement 6.2 as signed). all_gross = also count fees from lending partners (only after counsel signs off on an amended 6.2).'],
  ['flat_pct', 0, 'Leave 0 so the signed Schedule A tiers below govern. Only set a flat default rate (for example 10) after Schedule A is amended in writing. % of the fee basis. DOL sets rates; partners never choose. Set a partner\'s own rate (Reps tab "Rate %") or a deal\'s rate (Deals tab "Rate %") in the master portal. Set 0 to use the Schedule A tiers below instead.'],
  ['rate_max_pct', 20, 'Only used when flat_pct is set: top of the range partners see. Keep it at or below what the signed agreement provides. With flat_pct 0, partners see the Schedule A tier range.'],
  ['est_fee_pct', 1.5, 'Typical DOL fee as % of the loan, used ONLY for the dollar examples and calculator partners see in the earnings calculator. Pay itself is always on the fee actually collected. Set 0 to hide dollar estimates.'],
  ['tier_1_pct', 10, 'Schedule A Tier 1, Referral only. % of the fee basis.'],
  ['tier_2_pct', 15, 'Schedule A Tier 2, Qualified introduction.'],
  ['tier_3_pct', 20, 'Schedule A Tier 3, Full facilitation.'],
  ['default_tier', 1, 'Tier used when a deal\'s Tier cell is blank.'],
  ['payout_per', 'client', 'client = one payout per referred client (Schedule A). deal = every deal with a collected fee pays.'],
  ['referral_override_pct', 0, '% paid to the partner who brought on the submitting partner. The current agreement has no such fee: keep 0 until Schedule A is amended.'],
  ['attribution_lock_months', 24, 'Agreement 1.5: a client registered by another partner within this many months is an Existing Account.'],
  ['net_days', 15, 'Agreement 6.3: days after the fee is collected before a payout is due.'],
  ['clawback_days', 90, 'Agreement 6.4: a client refund within this many days of collection reverses the payout.'],
  ['require_tax_docs', 'Yes', 'Yes = no payout until the partner accepted the agreement and W-9, ID and bank are marked verified on the Reps tab.'],
  ['notify_partners', 'Yes', 'Yes = email portal partners when a deal\'s status changes or Needs is filled in.'],
  ['agreement_version', '2026', 'Version partners accept in the portal.'],
  ['alert_emails', 'contact@dolcapsolutions.com, mani@dolcapsolutions.com, ryan@dolcapsolutions.com', 'Who gets deal, signup, upload and payout alerts. Comma separated. Add or remove addresses here; no code change needed.'],
  ['admin_emails', 'mani@dolcapsolutions.com, ryan@dolcapsolutions.com', 'Who can sign in to the master portal (intake.dolcapsolutions.com/admin). Comma separated. Add other inboxes here, never in the code. Removing an address signs it out on its next request.'],
  ['send_from', 'contact@dolcapsolutions.com', 'Address every portal email comes from. Must be a verified "Send mail as" alias in the Gmail of the account that owns this script; if it is not, emails fall back to that account\'s own address.'],
  ['ccm_apply_url', 'https://app.crosscountrymortgage.com/#/signup?referrerId=david.schley%40ccm.com', 'Borrower application link for residential (owner-occupied) deals: David Schley, CrossCountry Mortgage. Shown after the form is sent and in the partner portal. No referral fee is paid on these deals (RESPA Section 8).'],
  ['sms_codes', 'No', 'Yes = also text the sign-in code to an Active partner\'s phone on file (never a number typed at signup). Needs Twilio keys in Apps Script > Project Settings > Script properties: TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM.'],
  ['email_iso_receipt', 'Yes', 'Yes = email a receipt with a "track it in your portal" link to anyone who submits on the public form.'],
  ['dol_sla_hours', 4, 'Deal ops: business hours a deal may wait on DOL before it is flagged and the principals get one alert.'],
  ['chase_hours', 48, 'Deal ops: hours a deal may wait on the Client, Lender or ISO before a follow-up email is DRAFTED in Gmail for approval. Drafts are never sent automatically.'],
  ['business_hours', '9-18', 'Deal ops: business hours in New York time, Monday to Friday, as start-end on a 24 hour clock.'],
  ['holidays', '2026-12-25, 2027-01-01', 'Deal ops: dates (yyyy-mm-dd, comma separated) that do not count as business days.'],
  ['ops_alerts', 'Yes', 'Yes = email the principals (admin_emails) when a deal crosses the DOL time limit. One email per deal per wait.'],
  ['chase_drafts', 'Yes', 'Yes = draft 48 hour chase emails in Gmail Drafts for approval. No = flag only.'],
  ['approval_digest', 'Yes', 'Yes = one approval queue email to the principals (admin_emails) at 8am New York time on business days.'],
  ['digest_when_empty', 'No', 'Yes = send the morning digest even when nothing is waiting.']
];

function tab_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = byName_(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setFontColor('#E8C97A').setBackground('#121215');
    sh.setFrozenRows(1);
  }
  return sh;
}
let settingsMemo_ = null;
const SETTINGS_CACHE = 'settings_v1';
function settings_() {
  if (settingsMemo_) return settingsMemo_;
  try { const c = CacheService.getScriptCache().get(SETTINGS_CACHE); if (c) return (settingsMemo_ = JSON.parse(c)); } catch (_) {}
  const sh = tab_(SETTINGS_SHEET, ['Setting', 'Value', 'What it does']);
  const have = {}; records_(sh).forEach(r => { have[String(r['Setting']).trim()] = r['Value']; });
  const add = SETTING_DEFAULTS.filter(d => !(d[0] in have));
  if (add.length) { sh.getRange(sh.getLastRow() + 1, 1, add.length, 3).setValues(add); sh.setColumnWidth(3, 520); }
  const out = {}; SETTING_DEFAULTS.forEach(d => { out[d[0]] = d[0] in have && have[d[0]] !== '' ? have[d[0]] : d[1]; });
  ['flat_pct', 'rate_max_pct', 'est_fee_pct', 'tier_1_pct', 'tier_2_pct', 'tier_3_pct', 'default_tier', 'referral_override_pct', 'attribution_lock_months', 'net_days', 'clawback_days', 'dol_sla_hours', 'chase_hours']
    .forEach(k => { out[k] = num_(out[k]) || 0; });
  out.fee_basis = String(out.fee_basis).trim() === 'all_gross' ? 'all_gross' : 'client_collected';
  out.payout_per = String(out.payout_per).trim() === 'deal' ? 'deal' : 'client';
  try { CacheService.getScriptCache().put(SETTINGS_CACHE, JSON.stringify(out), 300); } catch (_) {}
  return (settingsMemo_ = out);
}
function publicTerms_() {
  const S = settings_();
  return {fee_basis: S.fee_basis, flat_pct: S.flat_pct, rate_max_pct: S.rate_max_pct, est_fee_pct: S.est_fee_pct, tiers: [S.tier_1_pct, S.tier_2_pct, S.tier_3_pct], payout_per: S.payout_per,
    override_pct: S.referral_override_pct, lock_months: S.attribution_lock_months, net_days: S.net_days,
    clawback_days: S.clawback_days, agreement_version: String(S.agreement_version), require_tax_docs: yes_(S.require_tax_docs)};
}

function yes_(v) { return v === true || /^(y|yes|true|x|✓|verified)$/i.test(String(v || '').trim()); }
function repReady_(r) { return !!r['Agreement accepted'] && yes_(r['W-9 verified']) && yes_(r['ID verified']) && yes_(r['Bank verified']); }
function needsList_(v) { return String(v || '').split(/\n|;|•/).map(x => x.trim()).filter(Boolean); }
function repStatus_(r) {
  const base = REP_STATUS[r['Status']] || 'Received';
  return needsList_(r['Needs']).length && !/^(Completed|Declined|Withdrawn)$/.test(base) ? 'Action needed' : base;
}
/** What the partner may see about attribution. Never names the other partner. */
function partnerFlag_(r) {
  const a = String(r['Attribution'] || ''), hold = String(r['Hold reason'] || '');
  if (/^Self-referral/.test(a)) return 'Not eligible for a referral fee: you are listed as the borrower.';
  if (/^Existing Account/.test(a)) return 'This client was registered earlier. DOL will confirm attribution in writing within 10 business days.';
  if (/^Owner-occupied/.test(hold) || String(r['Occupancy']) === 'Owner-occupied') return 'Owner-occupied: routed to a residential partner. Not eligible for a referral fee.';
  return '';
}

/* ---------- attribution (Agreement 1.5 and 5.2) ---------- */

function norm_(s) {
  return String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(llc|inc|corp|corporation|co|ltd|lp|llp|the|holdings?|group|investments?|properties|capital)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
function normAddr_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(street|st|avenue|ave|road|rd|drive|dr|boulevard|blvd|lane|ln|court|ct|place|pl)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
function attribution_(d, rows) {
  const S = settings_();
  const iso = norm_(d.iso_name), co = norm_(d.iso_company), bor = norm_(d.borrower_name);
  if (bor && ((iso.split(' ').length >= 2 && bor.indexOf(iso) >= 0) || (co && co === bor))) return 'Self-referral: partner is the borrower (no fee)';
  const addr = normAddr_(d.property_address), cutoff = Date.now() - S.attribution_lock_months * 30.44 * 864e5;
  const mine = String(d.iso_email || '').toLowerCase();
  const prior = rows.filter(r => {
    const t = new Date(r['Received']).getTime();
    if (isNaN(t) || t < cutoff) return false;
    const sameClient = bor && norm_(r['Borrower']) === bor;
    const sameAddr = addr && addr.length > 4 && normAddr_(r['Address']) === addr;
    return sameClient || sameAddr;
  });
  if (!prior.length) return 'New registration';
  const other = prior.filter(r => String(r['ISO email']).toLowerCase() !== mine && (!d.rep_id || r['Rep ID'] !== d.rep_id));
  if (!other.length) return 'Repeat client (same partner)';
  const first = other.sort((a, b) => new Date(a['Received']) - new Date(b['Received']))[0];
  return 'Existing Account: registered by ' + (first['ISO'] || 'another partner') + ' on ' +
    Utilities.formatDate(new Date(first['Received']), Session.getScriptTimeZone(), 'MMM d, yyyy') + ' (' + first['Deal ID'] + '). Confirm in writing within 10 business days.';
}

/* ---------- timeline ---------- */

function timelineSheet_() { return tab_(TIMELINE_SHEET, ['Time', 'Deal ID', 'Status', 'Note']); }
function logEvent_(dealId, status, note) { if (dealId) timelineSheet_().appendRow(safeRow_([new Date(), dealId, status, note || ''])); }
function eventsByDeal_() {
  const out = {};
  records_(timelineSheet_()).forEach(r => { (out[r['Deal ID']] = out[r['Deal ID']] || []).push({t: iso_(r['Time']), status: r['Status'], note: r['Note'] || ''}); });
  return out;
}
function timeline_(r, evs) {
  const list = evs.slice().sort((a, b) => String(a.t).localeCompare(String(b.t)));
  if (!list.length || list[0].status !== 'Received') list.unshift({t: iso_(r['Received']), status: 'Received', note: ''});
  const cur = repStatus_(r);
  if (list[list.length - 1].status !== cur) list.push({t: iso_(r['Status updated'] || r['Received']), status: cur, note: ''});
  return list;
}
function notifyPartner_(row, status) {
  const S = settings_();
  if (!yes_(S.notify_partners) || !row['Rep ID']) return; // portal partners only; email-only ISOs are handled by hand
  const rep = records_(repsSheet_()).filter(r => r['Rep ID'] === row['Rep ID'])[0];
  if (!rep || !rep['Email']) return;
  const needs = needsList_(row['Needs']);
  try {
    mail_({to: rep['Email'], replyTo: 'contact@dolcapsolutions.com', name: 'DOL Capital Solutions',
      subject: row['Deal ID'] + ': ' + status,
      body: 'Hi ' + String(rep['Name']).split(' ')[0] + ',\n\n' + row['Deal ID'] + ' (' + (row['Product'] || 'deal') + (row['City'] ? ', ' + row['City'] : '') + ') is now: ' + status + '.\n' +
        (row['Rep update'] ? '\n' + row['Rep update'] + '\n' : '') +
        (needs.length ? '\nWhat we need:\n- ' + needs.join('\n- ') + '\n\nUpload it in your portal.\n' : '') +
        '\n' + PORTAL_URL + '\n\nDOL Capital Solutions'});
  } catch (err) { console.error(err); }
}

/* ---------- uploads: files go to a private Drive folder per partner and deal ---------- */

const UPLOAD_KINDS = {deal: 'Deal document', w9: 'W-9 / W-8', id: 'Government ID', bank: 'Bank details (voided check or bank letter)'};
const UPLOAD_MIME = /^(application\/pdf|image\/(png|jpe?g|heic|heif|webp)|application\/(msword|vnd\.openxmlformats-officedocument\.[a-z.]+|vnd\.ms-excel)|text\/csv)$/;
function uploadsSheet_() { return tab_(UPLOADS_SHEET, ['Time', 'Rep ID', 'Deal ID', 'Kind', 'Need', 'File', 'URL']); }
function uploadsFor_(dealId) {
  return records_(uploadsSheet_()).filter(r => r['Deal ID'] === dealId).map(r => ({t: iso_(r['Time']), need: r['Need'] || '', file: r['File']}));
}
function folder_(parent, name) { const it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
function uploadRoot_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('UPLOAD_ROOT');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) {} }
  const f = DriveApp.createFolder('DOL Portal Uploads');
  props.setProperty('UPLOAD_ROOT', f.getId());
  return f;
}
function upload_(rep, p) {
  bustOverview_();
  const kind = UPLOAD_KINDS[p.kind] ? p.kind : '';
  const name = String(p.name || 'file').replace(/[^\w .()-]/g, '_').slice(0, 120);
  const mime = String(p.mime || '');
  if (!kind || !p.data) return {ok: false, error: 'bad_request'};
  if (!UPLOAD_MIME.test(mime)) return {ok: false, error: 'file_type'};
  if (String(p.data).length > 14e6) return {ok: false, error: 'too_big'}; // about 10 MB
  const repFolder = folder_(uploadRoot_(), rep['Rep ID'] + ' ' + rep['Name']);
  let target, deal = null;
  if (kind === 'deal') {
    const sh = sheet_();
    deal = records_(sh).filter(r => r['Deal ID'] === p.deal_id && r['Rep ID'] === rep['Rep ID'])[0];
    if (!deal) return {ok: false, error: 'not_your_deal'};
    target = folder_(repFolder, deal['Deal ID']);
    if (!deal['Docs folder']) setCells_(sh, deal._row, {'Docs folder': target.getUrl()});
  } else {
    target = folder_(repFolder, 'Partner documents');
    const rs = repsSheet_(); const me = records_(rs).filter(r => r['Rep ID'] === rep['Rep ID'])[0];
    if (me && !me['Docs folder']) setCells_(rs, me._row, {'Docs folder': repFolder.getUrl()});
  }
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm');
  const file = target.createFile(Utilities.newBlob(Utilities.base64Decode(p.data), mime, stamp + ' ' + (kind === 'deal' ? '' : p.kind.toUpperCase() + ' ') + name));
  const need = String(p.need || '').slice(0, 200);
  uploadsSheet_().appendRow(safeRow_([new Date(), rep['Rep ID'], deal ? deal['Deal ID'] : '', UPLOAD_KINDS[kind], need, file.getName(), file.getUrl()]));
  try {
    mail_({to: notifyTo_(), subject: 'Upload from ' + rep['Name'] + ': ' + (deal ? deal['Deal ID'] : UPLOAD_KINDS[kind]),
      body: rep['Name'] + ' (' + rep['Rep ID'] + ') uploaded ' + file.getName() + (need ? '\nFor: ' + need : '') + '\n' + file.getUrl() +
        (kind === 'deal' ? '\n\nWhen it checks out, delete the item from the deal\'s Needs cell.' : '\n\nWhen it checks out, mark ' + {w9: 'W-9', id: 'ID', bank: 'Bank'}[kind] + ' verified = Yes on the Reps tab.')});
  } catch (err) { console.error(err); }
  return {ok: true, file: file.getName()};
}

/* ---------- agreement acceptance ---------- */

function acceptAgreement_(rep) {
  bustOverview_();
  const S = settings_(), sh = repsSheet_();
  setCells_(sh, rep._row, {'Agreement accepted': new Date(), 'Agreement version': String(S.agreement_version)});
  try { mail_({to: notifyTo_(), subject: rep['Name'] + ' accepted the Referral Partner Agreement (' + S.agreement_version + ')',
    body: 'Recorded on the Reps tab. Keep the countersigned copy on file.'}); } catch (err) { console.error(err); }
  return {ok: true, rep: publicRep_(records_(sh).filter(r => r._row === rep._row)[0])};
}

/* ---------- payouts ---------- */

const PAYOUT_COLUMNS = ['Payout ID', 'Rep ID', 'Partner', 'Type', 'Deal ID', 'Client', 'Product', 'Fee basis', 'Rate', 'Amount', 'Status', 'Reason',
  'Fee collected date', 'Payable date', 'Paid date', 'Paid ref', 'Admin note'];
const PAYOUT_MANUAL = ['Paid date', 'Paid ref', 'Admin note'];
function payoutsSheet_() { return tab_(PAYOUTS_SHEET, PAYOUT_COLUMNS); }

/** Why a deal earns nothing, or '' if it can earn. */
function gate_(d) {
  const a = String(d['Attribution'] || ''), hold = String(d['Hold reason'] || '').trim();
  if (String(d['Routed to'] || '').trim()) return 'Residential: sent to our residential lending partner. No referral fee (RESPA Section 8)';
  if (/^Self-referral/.test(a)) return 'Self-referral: partner is the borrower';
  if (/^Existing Account/.test(a)) return 'Existing Account (Agreement 1.5)';
  if (hold) return 'On hold: ' + hold;
  if (String(d['Submitted via']) !== 'Portal' && !/^Verified/.test(String(d['Attribution status'] || '')))
    return /^Disputed/.test(String(d['Attribution status'])) ? 'Attribution disputed: DOL reviewing' : 'Attribution not approved yet';
  if (String(d['Occupancy']) === 'Owner-occupied') return 'Owner-occupied: not a business-purpose loan';
  const product = String(d['Product'] || ''), asset = String(d['Asset'] || '');
  const dwelling = !/^(Business Capital|MCA)$/.test(product) && /^(SFR|2.4 Unit)$/i.test(asset.trim());
  if (dwelling && !(yes_(d['Business purpose']) && yes_(d['Docs complete']))) return '1-4 unit home: mark Business purpose and Docs complete Yes once documented';
  return '';
}

function recalcPayouts_() {
  const S = settings_(), sh = payoutsSheet_();
  const reps = {}, byEmail = {};
  records_(repsSheet_()).forEach(r => { reps[r['Rep ID']] = r; if (r['Email']) byEmail[String(r['Email']).toLowerCase()] = r; });
  const keep = {}; records_(sh).forEach(r => { keep[r['Payout ID']] = r; });
  const deals = records_(sheet_()).filter(d => d['Fee collected date'] && !isNaN(new Date(d['Fee collected date'])))
    .sort((a, b) => new Date(a['Fee collected date']) - new Date(b['Fee collected date']));
  const seen = {}, out = [], now = new Date();
  deals.forEach(d => {
    const rep = reps[d['Rep ID']] || byEmail[String(d['ISO email'] || '').toLowerCase()] || null;
    const partnerKey = rep ? rep['Rep ID'] : String(d['ISO email'] || d['ISO'] || '').toLowerCase();
    const feeClient = num_(d['Fee collected (client)']) || 0, feeLender = num_(d['Fee from lender']) || 0;
    const basis = feeClient + (S.fee_basis === 'all_gross' ? feeLender : 0);
    let reason = gate_(d);
    if (!reason && basis <= 0) reason = feeLender > 0 ? 'Fee came from a lending partner; current terms pay on client-collected fees only (6.2)' : 'No consulting fee collected';
    if (!reason && S.payout_per === 'client') {
      const k = partnerKey + '|' + (norm_(d['Borrower']) || d['Deal ID']);
      if (seen[k]) reason = 'One payout per client (Schedule A): paid on ' + seen[k]; else seen[k] = d['Deal ID'];
    }
    const tier = Math.min(3, Math.max(1, parseInt(String(d['Tier']).replace(/\D/g, ''), 10) || S.default_tier || 1));
    // Rate: partner override (Reps "Rate %"), else the flat rate, else the Schedule A tier.
    const dealRate = repRate_({'Rate %': d['Rate %']}), own = repRate_(rep), pct = dealRate || own || S.flat_pct || S['tier_' + tier + '_pct'];
    const why = dealRate ? 'Deal rate ' + dealRate + '%' : own ? 'Your rate ' + own + '%' : S.flat_pct ? 'Standard ' + S.flat_pct + '%' : 'Tier ' + tier;
    const feeDate = new Date(d['Fee collected date']), payable = new Date(feeDate.getTime() + S.net_days * 864e5);
    const refund = d['Client refund date'] ? new Date(d['Client refund date']) : null;
    const refunded = refund && !isNaN(refund) && refund - feeDate <= S.clawback_days * 864e5;
    const line = (type, repRow, pct) => {
      const id = d['Deal ID'] + (type === 'Personal' ? '-P' : '-R');
      const m = keep[id] || {};
      const amount = reason ? 0 : Math.round(basis * pct) / 100;
      let status;
      if (!amount) status = 'Not payable';
      else if (refunded) status = m['Paid date'] ? 'Clawback' : 'Cancelled';
      else if (m['Paid date']) status = 'Paid';
      else if (!repRow) status = 'Needs portal account';
      else if (yes_(S.require_tax_docs) && !repReady_(repRow)) status = 'On hold: partner documents';
      else status = now >= payable ? 'Payable' : 'Pending';
      out.push({'Payout ID': id, 'Rep ID': repRow ? repRow['Rep ID'] : '', 'Partner': repRow ? repRow['Name'] : (d['ISO'] || ''), 'Type': type,
        'Deal ID': d['Deal ID'], 'Client': d['Borrower'] || '', 'Product': d['Product'] || '', 'Fee basis': basis, 'Rate': pct / 100,
        'Amount': status === 'Cancelled' ? 0 : amount, 'Status': status, 'Reason': reason || (type === 'Referral' ? 'Override on ' + (rep ? rep['Name'] : '') : why),
        'Fee collected date': feeDate, 'Payable date': payable, 'Paid date': m['Paid date'] || '', 'Paid ref': m['Paid ref'] || '', 'Admin note': m['Admin note'] || ''});
    };
    line('Personal', rep, pct);
    const parent = rep && rep['Parent rep ID'] ? reps[rep['Parent rep ID']] : null;
    if (parent && S.referral_override_pct > 0) line('Referral', parent, S.referral_override_pct);
  });
  // Rows that were paid by hand but no longer compute (deal edited) are kept so nothing paid disappears.
  Object.keys(keep).forEach(id => { if (keep[id]['Paid date'] && !out.some(o => o['Payout ID'] === id)) { const r = Object.assign({}, keep[id]); delete r._row; r['Status'] = 'Paid (review: deal changed)'; out.push(r); } });
  try { CacheService.getScriptCache().put(PAYOUTS_FRESH, '1', PAYOUTS_TTL); } catch (_) {}
  if (memo_) delete memo_[PAYOUTS_SHEET];
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), PAYOUT_COLUMNS.length).clearContent();
  if (out.length) {
    sh.getRange(2, 1, out.length, PAYOUT_COLUMNS.length).setValues(out.map(o => safeRow_(PAYOUT_COLUMNS.map(h => o[h] === undefined ? '' : o[h]))));
    sh.getRange(2, PAYOUT_COLUMNS.indexOf('Fee basis') + 1, out.length, 1).setNumberFormat('$#,##0.00');
    sh.getRange(2, PAYOUT_COLUMNS.indexOf('Amount') + 1, out.length, 1).setNumberFormat('$#,##0.00');
    sh.getRange(2, PAYOUT_COLUMNS.indexOf('Rate') + 1, out.length, 1).setNumberFormat('0%');
  }
  return out;
}

function wallet_(rep) {
  const rows = payoutRows_().filter(r => r['Rep ID'] === rep['Rep ID']);
  const items = rows.map(r => ({id: r['Payout ID'], type: r['Type'], deal_id: r['Deal ID'], product: r['Product'],
    client: r['Type'] === 'Personal' ? r['Client'] : '', // referral lines never show the other partner's client
    basis: r['Fee basis'], rate: r['Rate'], amount: num_(r['Amount']) || 0, status: r['Status'], reason: r['Type'] === 'Personal' ? r['Reason'] : '',
    collected: iso_(r['Fee collected date']), payable: iso_(r['Payable date']), paid: iso_(r['Paid date']),
    requested: /^Payout requested/.test(String(r['Admin note'] || ''))}));
  const sum = (list, pred) => Math.round(list.filter(pred).reduce((s, i) => s + i.amount, 0) * 100) / 100;
  const totals = list => ({
    paid: sum(list, i => i.status === 'Paid'),
    payable: sum(list, i => i.status === 'Payable'),
    pending: sum(list, i => i.status === 'Pending' || /^On hold/.test(i.status)),
    clawback: sum(list, i => i.status === 'Clawback'),
    earned: sum(list, i => /^(Paid|Payable|Pending|On hold)/.test(i.status))});
  return {ok: true, terms: publicTerms_(), rep: publicRep_(rep), items: items,
    totals: {personal: totals(items.filter(i => i.type === 'Personal')), referral: totals(items.filter(i => i.type === 'Referral')), all: totals(items)}};
}

/** Partner asks for everything currently Payable. Payment still goes out by hand; this flags the lines and emails DOL. */
function requestPayout_(rep) {
  bustOverview_();
  const sh = payoutsSheet_();
  const lines = recalcPayouts_().filter(r => r['Rep ID'] === rep['Rep ID'] && r['Status'] === 'Payable' && !/^Payout requested/.test(String(r['Admin note'] || '')));
  if (!lines.length) return {ok: false, error: 'nothing_payable'};
  const stamp = 'Payout requested ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMM d, yyyy');
  const rows = records_(sh);
  lines.forEach(l => { const r = rows.filter(x => x['Payout ID'] === l['Payout ID'])[0]; if (r) setCells_(sh, r._row, {'Admin note': stamp}); });
  const total = Math.round(lines.reduce((s, l) => s + (num_(l['Amount']) || 0), 0) * 100) / 100;
  try {
    mail_({to: notifyTo_(), subject: 'Payout request: ' + rep['Name'] + ' $' + total.toFixed(2),
      body: rep['Name'] + ' (' + rep['Rep ID'] + ') requested payment of ' + lines.length + ' payable line(s):\n\n' +
        lines.map(l => l['Payout ID'] + '  ' + l['Type'] + '  $' + (num_(l['Amount']) || 0).toFixed(2)).join('\n') +
        '\n\nPay by the method on file, then fill Paid date and Paid ref on the Payouts tab.\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
  } catch (err) { console.error(err); }
  return {ok: true, total: total, count: lines.length};
}

/* ---------- sign in with an emailed code (the private link still works) ---------- */

function loginStart_(p) {
  const email = String(p.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {ok: false, error: 'email'};
  const cache = CacheService.getScriptCache(), h = hash_(email);
  const rep = records_(repsSheet_()).filter(r => String(r['Email']).toLowerCase() === email && (r['Status'] === 'Active' || r['Status'] === 'Pending'))[0];
  if (rep) sendCode_(email, '', rep['Status'] === 'Active' ? rep['Phone'] : '');
  return {ok: true}; // same answer whether or not the email is on file
}
/** Email a 6-digit code (10 minutes, one per minute per email). */
/** Mail budget per 6 hours, and keep at least 15 sends of daily quota for deal alerts and codes. */
function budget_(name, max) {
  try { if (typeof MailApp.getRemainingDailyQuota === 'function' && MailApp.getRemainingDailyQuota() < 15) return false; } catch (_) {}
  const cache = CacheService.getScriptCache(), k = 'bud_' + name, n = Number(cache.get(k) || 0);
  if (n >= max) return false;
  cache.put(k, String(n + 1), 21600); return true;
}
function onceFor_(k, ttl) { const c = CacheService.getScriptCache(); if (c.get(k)) return false; c.put(k, '1', ttl); return true; }
const ADMIN_URL = 'https://intake.dolcapsolutions.com/admin';
/**
 * Emails a 6-digit code plus a one-tap sign-in link (both last 10 minutes, one use, one per minute per email).
 * The code leads the subject and sits alone on a line so iPhone and Gmail offer "Copy code".
 * phone: only a number already on file for an Active partner. Never a number typed at signup, or a stranger could prove someone else's email.
 */
function sendCode_(email, ns, phone) {
  const cache = CacheService.getScriptCache(), h = hash_((ns ? ns + '|' : '') + email);
  if (!cache.get('lc_cool_' + h) && Number(cache.get('lf_' + h) || 0) < 10 && budget_('code', 60)) {
    const code = String(100000 + Math.floor(Math.random() * 900000)), token = newKey_(), th = hash_(token);
    cache.put('lc_' + h, JSON.stringify({h: hash_(code), n: 0, m: th}), 600);
    cache.put('ml_' + th, JSON.stringify({e: email, ns: ns || ''}), 600);
    cache.put('lc_cool_' + h, '1', 60);
    const link = (ns === 'admin' ? ADMIN_URL : PORTAL_URL) + '#m=' + token;
    try {
      mail_({to: email, replyTo: 'contact@dolcapsolutions.com', name: 'DOL Capital Solutions',
        subject: code + ' is your DOL ' + (ns === 'admin' ? 'master portal' : 'portal') + ' code',
        body: code + '\n\nis your DOL Capital Solutions sign-in code. It expires in 10 minutes.\n\nOr tap to sign in on this device:\n' + link +
          '\n\nIf you did not ask for it, ignore this email.'});
    } catch (err) { console.error(err); }
    if (phone && !ns) sendSms_(phone, code + ' is your DOL portal code. It expires in 10 minutes.\n\n@intake.dolcapsolutions.com #' + code);
  }
}
/** Texts go out only when Settings > sms_codes is Yes and Twilio keys are in Script properties (TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM). */
function sendSms_(phone, text) {
  try {
    if (!yes_(settings_().sms_codes)) return false;
    const props = PropertiesService.getScriptProperties(), sid = props.getProperty('TWILIO_SID'), tok = props.getProperty('TWILIO_TOKEN'), from = props.getProperty('TWILIO_FROM');
    if (!sid || !tok || !from) return false;
    const d = String(phone || '').replace(/\D/g, '');
    const to = d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : String(phone).trim().indexOf('+') === 0 && d.length >= 8 ? '+' + d : '';
    if (!to || !budget_('sms', 40)) return false;
    const res = UrlFetchApp.fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', {
      method: 'post', payload: {To: to, From: from, Body: text}, muteHttpExceptions: true,
      headers: {Authorization: 'Basic ' + Utilities.base64Encode(sid + ':' + tok)}});
    if (res.getResponseCode() >= 300) { console.error('SMS failed ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 300)); return false; }
    return true;
  } catch (err) { console.error(err); return false; }
}
/** Checks a typed code, or a one-tap link token, for this namespace ('' partners, 'admin'). Returns {email} or {error}. */
function checkCode_(p, ns) {
  const cache = CacheService.getScriptCache(), pre = ns ? ns + '|' : '';
  if (p.magic) {
    const mk = 'ml_' + hash_(String(p.magic)), m = JSON.parse(cache.get(mk) || 'null');
    if (!m || m.ns !== (ns || '')) return {error: 'expired'};
    const h = hash_(pre + m.e); cache.remove(mk); cache.remove('lc_' + h); cache.remove('lf_' + h);
    return {email: m.e};
  }
  const email = String(p.email || '').trim().toLowerCase(), code = String(p.code || '').replace(/\D/g, '');
  const h = hash_(pre + email), entry = JSON.parse(cache.get('lc_' + h) || 'null'), fails = Number(cache.get('lf_' + h) || 0);
  if (fails >= 10) return {error: 'too_many'}; // locked for 6 hours across new codes
  if (!entry) return {error: 'expired'};
  if (entry.n >= 5) { cache.remove('lc_' + h); return {error: 'too_many'}; }
  if (hash_(code) !== entry.h) { entry.n++; cache.put('lc_' + h, JSON.stringify(entry), 600); cache.put('lf_' + h, String(fails + 1), 21600); return {error: 'bad_code'}; }
  cache.remove('lf_' + h); cache.remove('lc_' + h); if (entry.m) cache.remove('ml_' + entry.m); // the link dies with the code
  return {email: email};
}
function loginVerify_(p) {
  const chk = checkCode_(p, '');
  if (chk.error) return {ok: false, error: chk.error};
  const email = chk.email, cache = CacheService.getScriptCache(), h = hash_(email);
  const rs = repsSheet_();
  const rep = records_(rs).filter(r => String(r['Email']).toLowerCase() === email && (r['Status'] === 'Active' || r['Status'] === 'Pending'))[0];
  if (!rep) return {ok: false, error: 'expired'};
  if (rep['Status'] === 'Pending') { // email proven: open the account with the details from the latest signup
    const sd = JSON.parse(cache.get('sd_' + h) || 'null') || {};
    const upd = {'Status': 'Active', 'Key issued': new Date()};
    if (sd.name) upd['Name'] = sd.name;
    if (sd.company) upd['Company'] = sd.company;
    if (sd.phone) upd['Phone'] = sd.phone;
    if (sd.parent && sd.parent !== rep['Rep ID']) {
      const par = records_(rs).filter(r => r['Rep ID'] === sd.parent)[0];
      upd['Parent rep ID'] = sd.parent; upd['Notes'] = 'Joined via ' + (par ? par['Name'] : sd.parent) + "'s link";
    }
    if (!upd['Parent rep ID'] && !rep['Parent rep ID']) {
      const inv = inviterFor_(email);
      if (inv && inv !== rep['Rep ID']) { upd['Parent rep ID'] = inv; upd['Notes'] = 'Parent from an approved "forwarded to" list'; }
    }
    setCells_(rs, rep._row, upd); cache.remove('sd_' + h);
    Object.assign(rep, upd);
  }
  claimDeals_(rep);
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(), now = Date.now(), mine = [];
  Object.keys(all).forEach(k => {
    if (k.indexOf('sess_') !== 0) return;
    let v = null; try { v = JSON.parse(all[k]); } catch (_) {}
    if (!v || v.exp < now) props.deleteProperty(k); else if (v.rep === rep['Rep ID']) mine.push([k, v.exp]);
  });
  mine.sort((a, b) => a[1] - b[1]).slice(0, Math.max(0, mine.length - 9)).forEach(x => props.deleteProperty(x[0])); // 10 devices max
  const key = 's.' + newKey_();
  props.setProperty('sess_' + hash_(key), JSON.stringify({rep: rep['Rep ID'], exp: now + 90 * 864e5}));
  return {ok: true, key: key};
}
function signout_(key) {
  if (String(key || '').indexOf('s.') === 0) PropertiesService.getScriptProperties().deleteProperty('sess_' + hash_(key));
  return {ok: true};
}

/* ---------- menu actions ---------- */

function menuRecalcPayouts() {
  const n = recalcPayouts_().length;
  SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PAYOUTS_SHEET).activate();
  SpreadsheetApp.getUi().alert(n + ' payout line(s) recalculated. To record a payment, fill Paid date (and Paid ref) on the Payouts tab.');
}
function menuSettings() { settings_(); SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SETTINGS_SHEET).activate(); }


/* =====================================================================
 * Master portal for DOL (intake.dolcapsolutions.com/admin).
 * Sign-in: emailed 6-digit code, only for addresses in Settings > admin_emails
 * (plus Script property ADMIN_EXTRA). Allowlist is re-checked on every request.
 * Every change is written to the Admin log tab.
 * ===================================================================== */

const ADMIN_LOG_SHEET = 'Admin log';
const ADMIN_DEAL_FIELDS = {status: 'Status', next_step: 'Next step', needs: 'Needs', rep_update: 'Rep update', hold_reason: 'Hold reason',
  lender: 'Lender', tier: 'Tier', rate_pct: 'Rate %', bp_verified: 'Business purpose', docs_complete: 'Docs complete',
  fee_client: 'Fee collected (client)', fee_lender: 'Fee from lender', fee_date: 'Fee collected date', refund_date: 'Client refund date',
  attr_status: 'Attribution status', attr_note: 'Attribution note', rep_id: 'Rep ID', routed: 'Routed to', waiting_on: 'Waiting on', chase_to: 'Chase to', title_name: 'Title / contract name'};
const ADMIN_DATE_FIELDS = {fee_date: 1, refund_date: 1};
const ADMIN_YES_FIELDS = {bp_verified: 1, docs_complete: 1};

function adminEmails_() {
  let list = '';
  try { list = String(settings_().admin_emails || ''); } catch (_) {}
  try { list += ',' + (PropertiesService.getScriptProperties().getProperty('ADMIN_EXTRA') || ''); } catch (_) {}
  return list.split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
}
function adminStart_(p) {
  const email = String(p.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {ok: false, error: 'email'};
  if (adminEmails_().indexOf(email) >= 0) sendCode_(email, 'admin');
  return {ok: true}; // same answer either way
}
function adminVerify_(p) {
  const chk = checkCode_(p, 'admin');
  if (chk.error) return {ok: false, error: chk.error};
  const email = chk.email;
  if (adminEmails_().indexOf(email) < 0) return {ok: false, error: 'expired'};
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(), now = Date.now();
  Object.keys(all).forEach(k => { if (k.indexOf('adm_') !== 0) return; let v = null; try { v = JSON.parse(all[k]); } catch (_) {} if (!v || v.exp < now) props.deleteProperty(k); });
  const key = 'a.' + newKey_();
  props.setProperty('adm_' + hash_(key), JSON.stringify({email: email, exp: now + 14 * 864e5}));
  adminLog_(email, 'Signed in', '', '');
  return {ok: true, key: key, email: email};
}
function adminByKey_(key) {
  if (!key || String(key).indexOf('a.') !== 0 || String(key).length < 32) return null;
  const s = JSON.parse(PropertiesService.getScriptProperties().getProperty('adm_' + hash_(key)) || 'null');
  if (!s || s.exp < Date.now() || adminEmails_().indexOf(s.email) < 0) return null;
  return s.email;
}
function adminLog_(who, action, target, detail) {
  tab_(ADMIN_LOG_SHEET, ['Time', 'Admin', 'Action', 'Target', 'Detail']).appendRow(safeRow_([new Date(), who, action, target || '', String(detail || '').slice(0, 2000)]));
}

function admin_(who, a, p) {
  if (a === 'admin_overview') return adminOverview_(who);
  if (a === 'admin_update_deal') return adminUpdateDeal_(who, p);
  if (a === 'admin_claim') return adminClaim_(who, p);
  if (a === 'admin_rep') return adminRep_(who, p);
  if (a === 'admin_payout') return adminPayout_(who, p);
  if (a === 'admin_payouts') return {ok: true, payouts: payoutRows_().map(publicPayout_)};
  if (a === 'admin_reply') return adminReply_(who, p);
  if (a === 'admin_mark_read') return adminMarkRead_(who, p);
  if (a === 'admin_signout') { PropertiesService.getScriptProperties().deleteProperty('adm_' + hash_(p.key)); return {ok: true}; }
  return {ok: false, error: 'unknown_action'};
}

/** Value check: LTV over 100% (or Value under half the loan) usually means Value holds a purchase price or a typo. Display only, never written to the Sheet. */
function valueFlag_(r) {
  const amt = num_(r['Loan amount']), val = num_(r['Value']);
  return amt && val && amt / val > 1 ? 'Check value: loan is ' + Math.round(amt / val * 100) + '% of Value' : '';
}
function publicPayout_(o) {
  return {id: o['Payout ID'], rep_id: o['Rep ID'], partner: o['Partner'], type: o['Type'], deal_id: o['Deal ID'],
    client: o['Client'], amount: num_(o['Amount']) || 0, status: o['Status'], reason: o['Reason'], payable: iso_(o['Payable date']),
    paid: iso_(o['Paid date']), paid_ref: o['Paid ref'] || '', requested: /^Payout requested/.test(String(o['Admin note'] || ''))};
}
const OVERVIEW_CACHE = 'adm_overview', OVERVIEW_TTL = 120, DEBUG_TIMING = false; // every write clears it, so 2 minutes only covers hand edits outside the Deals and Claims tabs
function bustOverview_() { try { CacheService.getScriptCache().removeAll([OVERVIEW_CACHE, PAYOUTS_FRESH, SETTINGS_CACHE]); } catch (_) {} }
function adminOverview_(who) {
  const t0 = Date.now(), lap = {};
  if (due_('deals_schema_' + BACKEND_VERSION)) withLock_(() => { const s0 = sheet_(); ensureHeaders_(s0); ensureStatusValidation_(s0); protectDealIds_(s0); bustOverview_(); });
  try { const hit = cacheGetBig_(OVERVIEW_CACHE); if (hit) { const o = JSON.parse(hit); o.me = who; o.cached = true; return o; } } catch (_) {}
  const sh = sheet_();
  if (due_('deals_schema')) withLock_(() => { ensureHeaders_(sh); ensureStatusValidation_(sh); });
  memoOn_();
  const S = settings_();
  const ups = {}; records_(uploadsSheet_()).forEach(u => { (ups[u['Deal ID']] = ups[u['Deal ID']] || []).push({t: iso_(u['Time']), need: u['Need'] || '', file: u['File']}); });
  lap.setup = Date.now() - t0;
  const reps = records_(repsSheet_()), names = {}; reps.forEach(r => { names[r['Rep ID']] = r['Name']; });
  const now = Date.now();
  const deals = records_(sh).filter(r => r['Deal ID']).map(r => {
    const upd = new Date(r['Status updated'] || r['Received']);
    const open = !/^(Closed|Dead|Withdrawn)$/.test(String(r['Status']));
    return {value_flag: valueFlag_(r), id: r['Deal ID'], received: iso_(r['Received']), status: String(r['Status'] || 'New'), partner_status: repStatus_(r),
      status_updated: iso_(r['Status updated'] || r['Received']), stale: open && !isNaN(upd) && now - upd > 5 * 864e5,
      next_step: r['Next step'] || '', needs: String(r['Needs'] || ''), rep_update: r['Rep update'] || '', lender: r['Lender'] || '',
      product: r['Product'] || '', purpose: r['Purpose'] || '', asset: r['Asset'] || '', address: r['Address'] || '', city: r['City'] || '', state: r['State'] || '',
      amount: num_(r['Loan amount']), value: num_(r['Value']), borrower: r['Borrower'] || '', credit: r['Credit'] || '', occupancy: r['Occupancy'] || '',
      iso: r['ISO'] || '', iso_company: r['ISO company'] || '', iso_email: r['ISO email'] || '', iso_phone: r['ISO phone'] || '',
      rep_id: r['Rep ID'] || '', rep_name: names[r['Rep ID']] || '', submitted_via: r['Submitted via'] || '', source: r['Source'] || '', src: r['Source tag'] || '',
      attribution: r['Attribution'] || '', attr_status: r['Attribution status'] || '', attr_note: r['Attribution note'] || '',
      hold_reason: r['Hold reason'] || '', withdraw_reason: r['Withdraw reason'] || '', dup_of: r['Possible duplicate'] || '', tier: r['Tier'] || '', rate_pct: num_(r['Rate %']) || '',
      bp_verified: yes_(r['Business purpose']), docs_complete: yes_(r['Docs complete']),
      fee_client: num_(r['Fee collected (client)']), fee_lender: num_(r['Fee from lender']),
      fee_date: iso_(r['Fee collected date']), refund_date: iso_(r['Client refund date']),
      notes: String(r['Notes'] || '').slice(0, 1500), docs_link: r['Docs link'] || '', docs_folder: r['Docs folder'] || '',
      uploads: ups[r['Deal ID']] || [], pay_gate: gate_(r), routed: String(r['Routed to'] || ''), test: yes_(r['Test']),
      waiting_on: waitingOn_(r), waiting_since: iso_(waitingSince_(r)), waiting_biz_hours: open && waitingOn_(r) === 'DOL' ? Math.round(bizHours_(waitingSince_(r), new Date(now), S) * 10) / 10 : null,
      chase_to: r['Chase to'] || '', last_chase: iso_(r['Last chase']), ops_flag: String(r['Ops flag'] || ''),
      title_name: r['Title / contract name'] || '', triage: String(r['Triage flags'] || '')};
  }).sort((x, y) => String(y.received).localeCompare(String(x.received)));
  const repOut = reps.map(r => ({rep_id: r['Rep ID'], name: r['Name'] || '', company: r['Company'] || '', email: r['Email'] || '', phone: r['Phone'] || '',
    status: r['Status'] || '', parent: r['Parent rep ID'] || '', parent_name: names[r['Parent rep ID']] || '', created: iso_(r['Created']),
    agreement: iso_(r['Agreement accepted']), w9: yes_(r['W-9 verified']), id: yes_(r['ID verified']), bank: yes_(r['Bank verified']), ready: repReady_(r),
    says_referred_by: r['Says referred by'] || '', says_forwarded_to: r['Says forwarded to'] || '', notes: r['Notes'] || '', rate: repRate_(r) || '',
    deals: deals.filter(d => d.rep_id === r['Rep ID']).length}));
  const claims = records_(claimsSheet_()).map(c => ({id: c['Claim ID'], time: iso_(c['Time']), rep_id: c['Rep ID'], partner: c['Partner'], type: c['Type'],
    deal_id: c['Deal ID'], detail: c['Detail'] || '', evidence: c['Evidence'] || '', status: c['Status'] || '', note: c['DOL note'] || '', applied: iso_(c['Applied'])}))
    .sort((x, y) => (x.status === 'Pending' ? 0 : 1) - (y.status === 'Pending' ? 0 : 1) || String(y.time).localeCompare(String(x.time)));
  lap.deals = Date.now() - t0;
  // Payouts are read as last calculated. They recalculate on fee, rate and partner edits, and when the Payouts tab is opened (admin_payouts).
  const payouts = records_(payoutsSheet_()).filter(o => o['Payout ID']).map(publicPayout_);
  lap.payouts = Date.now() - t0;
  const msgs = records_(messagesSheet_()).filter(m => m['Msg ID']).slice(-1500).map(m => ({id: m['Msg ID'], t: iso_(m['Time']), rep_id: m['Rep ID'] || '',
    partner: m['Partner'] || names[m['Rep ID']] || '', deal_id: m['Deal ID'] || '', from: m['From'] === 'DOL' ? 'DOL' : 'Partner',
    author: m['From'] === 'DOL' ? String(m['Author'] || '') : '', text: String(m['Text'] || ''), read: m['From'] === 'DOL' || yes_(m['Read by DOL'])}));
  const real = deals.filter(d => !d.test); // totals leave test rows out; the rows still list with a Test tag
  const open = real.filter(d => !/^(Closed|Dead|Withdrawn)$/.test(d.status));
  const sum = list => list.reduce((s, d) => s + (d.amount || 0), 0);
  const out = {ok: true, me: who, ccm_url: ccmUrl_(), statuses: STATUSES, partner_statuses: REP_STATUS, deals: deals, reps: repOut, claims: claims, payouts: payouts, messages: msgs,
    flat_pct: S.flat_pct, totals: {open: open.length, open_volume: sum(open), stale: open.filter(d => d.stale).length, needs: open.filter(d => d.needs.trim()).length,
      holds: open.filter(d => d.hold_reason).length, dups: real.filter(d => d.dup_of && !/^(Dead|Withdrawn)$/.test(d.status)).length,
      claims: claims.filter(c => c.status === 'Pending').length, payable: payouts.filter(x => x.status === 'Payable').reduce((s, x) => s + x.amount, 0),
      pending_reps: repOut.filter(r => r.status === 'Pending').length, unread: msgs.filter(m => !m.read).length,
      withdrawn: real.filter(d => d.status === 'Withdrawn').length, tests: deals.length - real.length,
      dol_overdue: open.filter(d => d.waiting_on === 'DOL' && d.waiting_biz_hours > S.dol_sla_hours).length, no_owner: open.filter(d => !d.waiting_on && !d.routed).length}};
  lap.total = Date.now() - t0;
  if (DEBUG_TIMING) { console.log('adminOverview_ ms ' + JSON.stringify(lap)); out._timing = lap; }
  cachePutBig_(OVERVIEW_CACHE, JSON.stringify(out), OVERVIEW_TTL);
  return out;
}

function adminUpdateDeal_(who, p) {
  bustOverview_(); // any admin write shows on the next load
  const sh = sheet_(); ensureHeaders_(sh);
  const id = String(p.deal_id || '').trim().toUpperCase();
  const row = records_(sh).filter(r => String(r['Deal ID']).toUpperCase() === id)[0];
  if (!row) return {ok: false, error: 'not_found'};
  const f = p.fields || {}, upd = {}, changed = [];
  for (const k in f) {
    if (!ADMIN_DEAL_FIELDS[k]) continue;
    let v = f[k] == null ? '' : String(f[k]).trim().slice(0, 2000);
    if (k === 'status' && STATUSES.indexOf(v) < 0) return {ok: false, error: 'bad_status'};
    if (k === 'rep_id' && v && !records_(repsSheet_()).some(r => r['Rep ID'] === v)) return {ok: false, error: 'bad_rep'};
    if (k === 'tier' && v && !/^[123]$/.test(v)) return {ok: false, error: 'bad_tier'};
    if (k === 'waiting_on' && v) { v = WAITING_ON.filter(w => w.toLowerCase() === v.toLowerCase())[0]; if (!v) return {ok: false, error: 'bad_waiting_on'}; }
    if (k === 'chase_to' && v && !chaseList_(v).length) return {ok: false, error: 'bad_email'};
    if (k === 'rate_pct' && v) { const n = num_(v); if (n == null || n <= 0 || n > 50) return {ok: false, error: 'bad_rate'}; v = n; }
    if ((k === 'fee_client' || k === 'fee_lender') && v) { const n = num_(v); if (n == null || n < 0) return {ok: false, error: 'bad_amount'}; v = n; }
    if (ADMIN_DATE_FIELDS[k] && v) { const d = new Date(v + (/^\d{4}-\d{2}-\d{2}$/.test(v) ? 'T12:00:00' : '')); if (isNaN(d)) return {ok: false, error: 'bad_date'}; v = d; }
    if (ADMIN_YES_FIELDS[k]) v = yes_(v) ? 'Yes' : '';
    const col = ADMIN_DEAL_FIELDS[k], before = row[col];
    if (String(iso_(before)) === String(iso_(v))) continue;
    upd[col] = v; changed.push(col + ': ' + iso_(before) + ' -> ' + iso_(v));
  }
  if (!changed.length) return {ok: true, unchanged: true};
  const beforePartner = repStatus_(row);
  if (upd['Status'] !== undefined || upd['Needs'] !== undefined || upd['Rep update'] !== undefined) upd['Status updated'] = new Date();
  if (upd['Waiting on'] !== undefined) { upd['Waiting since'] = new Date(); upd['Last chase'] = ''; upd['Ops flag'] = ''; }
  if (upd['Rep ID'] && upd['Attribution status'] === undefined) upd['Attribution status'] = 'Verified (DOL assigned)';
  if (upd['Status'] === 'Withdrawn') statusRule_(sh);
  setCells_(sh, row._row, upd);
  const after = records_(sh).filter(r => r._row === row._row)[0], nowPartner = repStatus_(after);
  if (nowPartner !== beforePartner) { logEvent_(after['Deal ID'], nowPartner, ''); notifyPartner_(after, nowPartner); }
  else if (upd['Needs'] && needsList_(upd['Needs']).length) notifyPartner_(after, 'Action needed');
  if (['Fee collected (client)', 'Fee from lender', 'Fee collected date', 'Client refund date', 'Tier', 'Rate %', 'Business purpose', 'Docs complete', 'Hold reason', 'Rep ID', 'Attribution status'].some(c => c in upd)) {
    try { recalcPayouts_(); } catch (err) { console.error(err); }
  }
  if ('Title / contract name' in upd) retriageRow_(sh, row._row);
  adminLog_(who, 'Deal edit', id, changed.join('\n'));
  return {ok: true, changed: changed.length};
}

function adminClaim_(who, p) {
  bustOverview_(); // any admin write shows on the next load
  const decision = String(p.decision || '');
  if (decision !== 'Approved' && decision !== 'Rejected') return {ok: false, error: 'bad_decision'};
  const cs = claimsSheet_(), c = records_(cs).filter(x => x['Claim ID'] === String(p.claim_id || ''))[0];
  if (!c) return {ok: false, error: 'not_found'};
  if (c['Status'] !== 'Pending') return {ok: false, error: 'already_decided'};
  const upd = {'Status': decision}; if (p.note) upd['DOL note'] = String(p.note).slice(0, 300);
  setCells_(cs, c._row, upd);
  applyClaims_();
  adminLog_(who, 'Claim ' + decision, c['Claim ID'], (c['Type'] || '') + ' ' + (c['Deal ID'] || '') + ' by ' + (c['Partner'] || '') + (p.note ? '\n' + p.note : ''));
  return {ok: true};
}

function adminRep_(who, p) {
  bustOverview_(); // any admin write shows on the next load
  const rs = repsSheet_(), rep = records_(rs).filter(r => r['Rep ID'] === String(p.rep_id || ''))[0];
  if (!rep) return {ok: false, error: 'not_found'};
  const f = p.fields || {}, upd = {};
  if ('status' in f) { if (REP_STATUSES.indexOf(String(f.status)) < 0) return {ok: false, error: 'bad_status'}; upd['Status'] = String(f.status); }
  if ('w9' in f) upd['W-9 verified'] = yes_(f.w9) ? 'Yes' : '';
  if ('id' in f) upd['ID verified'] = yes_(f.id) ? 'Yes' : '';
  if ('bank' in f) upd['Bank verified'] = yes_(f.bank) ? 'Yes' : '';
  if ('parent' in f) {
    const pid = String(f.parent || '').trim();
    if (pid && (pid === rep['Rep ID'] || !records_(rs).some(r => r['Rep ID'] === pid))) return {ok: false, error: 'bad_parent'};
    upd['Parent rep ID'] = pid;
  }
  if ('notes' in f) upd['Notes'] = String(f.notes || '').slice(0, 1000);
  if ('rate' in f) { const t = String(f.rate == null ? '' : f.rate).trim(), n = num_(t); if (t && (n == null || n <= 0 || n > 50)) return {ok: false, error: 'bad_rate'}; upd['Rate %'] = t ? n : ''; }
  if (!Object.keys(upd).length) return {ok: true, unchanged: true};
  setCells_(rs, rep._row, upd);
  if ('W-9 verified' in upd || 'ID verified' in upd || 'Bank verified' in upd || 'Parent rep ID' in upd || 'Rate %' in upd) { try { recalcPayouts_(); } catch (err) { console.error(err); } }
  adminLog_(who, 'Partner edit', rep['Rep ID'], Object.keys(upd).map(k => k + ': ' + upd[k]).join('\n'));
  return {ok: true};
}

function adminPayout_(who, p) {
  bustOverview_(); // any admin write shows on the next load
  const ref = String(p.paid_ref || '').trim().slice(0, 120);
  if (!ref) return {ok: false, error: 'ref_required'};
  const line = recalcPayouts_().filter(o => o['Payout ID'] === String(p.payout_id || ''))[0];
  if (!line) return {ok: false, error: 'not_found'};
  if (line['Status'] !== 'Payable') return {ok: false, error: 'not_payable'};
  const ps = payoutsSheet_(), row = records_(ps).filter(o => o['Payout ID'] === line['Payout ID'])[0];
  setCells_(ps, row._row, {'Paid date': new Date(), 'Paid ref': ref});
  recalcPayouts_();
  adminLog_(who, 'Marked paid', line['Payout ID'], '$' + (num_(line['Amount']) || 0).toFixed(2) + ' to ' + line['Partner'] + ', ref ' + ref);
  return {ok: true};
}


/* =====================================================================
 * Messages: partners write to DOL from the portal (general or about one deal).
 * Buzzy and Mani read and reply in the master portal. Everything is a row in the
 * Messages tab, so nothing lives outside the CRM.
 * ===================================================================== */

const MESSAGES_SHEET = 'Messages';
const MESSAGE_COLUMNS = ['Time', 'Msg ID', 'Rep ID', 'Partner', 'Deal ID', 'From', 'Author', 'Text', 'Read by DOL'];
const MSG_MAX = 2000;
function messagesSheet_() { return tab_(MESSAGES_SHEET, MESSAGE_COLUMNS); }
function cleanText_(v) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, MSG_MAX); }
function ownDeal_(rep, dealId) {
  const id = String(dealId || '').trim().toUpperCase();
  if (!id) return null;
  return records_(sheet_()).filter(r => String(r['Deal ID']).toUpperCase() === id && r['Rep ID'] === rep['Rep ID'])[0] || null;
}
function newMsgId_() { return 'M' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(); }
function publicMsg_(m) {
  return {id: m['Msg ID'], t: iso_(m['Time']), deal_id: m['Deal ID'] || '', from: m['From'] === 'DOL' ? 'DOL' : 'Partner', text: String(m['Text'] || '')};
}

/** The partner's own messages only, oldest first. DOL authors are shown as "DOL". */
function messages_(rep) {
  const list = records_(messagesSheet_()).filter(m => m['Msg ID'] && m['Rep ID'] === rep['Rep ID']).slice(-400).map(publicMsg_);
  return {ok: true, messages: list};
}

function sendMessage_(rep, p) {
  bustOverview_();
  const text = cleanText_(p.text);
  if (!text) return {ok: false, error: 'empty'};
  let dealId = '';
  if (p.deal_id) { const d = ownDeal_(rep, p.deal_id); if (!d) return {ok: false, error: 'not_found'}; dealId = d['Deal ID']; }
  const cache = CacheService.getScriptCache(), k = 'msgn_' + rep['Rep ID'], n = Number(cache.get(k) || 0);
  if (n >= 30) return {ok: false, error: 'slow_down'}; // 30 messages an hour per partner
  cache.put(k, String(n + 1), 3600);
  const row = [new Date(), newMsgId_(), rep['Rep ID'], rep['Name'] || '', dealId, 'Partner', rep['Email'] || '', text, ''];
  messagesSheet_().appendRow(safeRow_(row));
  // One alert per partner every 5 minutes, so a burst of messages is one email.
  if (onceFor_('msga_' + rep['Rep ID'], 300) && budget_('msg', 40)) {
    try {
      mail_({to: notifyTo_(), replyTo: rep['Email'] || undefined,
        subject: 'Message from ' + (rep['Name'] || rep['Rep ID']) + (dealId ? ' about ' + dealId : ''),
        body: (rep['Name'] || '') + (rep['Company'] ? ' (' + rep['Company'] + ')' : '') + (dealId ? ' about ' + dealId : '') + ':\n\n' + text +
          '\n\nReply in the master portal: https://intake.dolcapsolutions.com/admin#inbox'});
    } catch (err) { console.error(err); }
  }
  return {ok: true, message: publicMsg_({'Msg ID': row[1], 'Time': row[0], 'Deal ID': dealId, 'From': 'Partner', 'Text': text})};
}

const WITHDRAW_REASONS = ['Borrower went elsewhere', 'Borrower backed out', 'Deal fell through', 'Sent by mistake', 'Duplicate', 'Other'];
/** Partner pulls their own deal. The row stays in the CRM as Withdrawn; DOL is told. */
function withdraw_(rep, p) {
  bustOverview_();
  const d = ownDeal_(rep, p.deal_id);
  if (!d) return {ok: false, error: 'not_found'};
  if (/^(Closed|Dead|Withdrawn)$/.test(String(d['Status']))) return {ok: false, error: 'closed'};
  let reason = String(p.reason || '').trim();
  if (WITHDRAW_REASONS.indexOf(reason) < 0) reason = 'Other';
  const note = cleanText_(p.note).slice(0, 300);
  const full = reason + (note ? ': ' + note : '');
  const sh = sheet_(); ensureHeaders_(sh); statusRule_(sh);
  setCells_(sh, d._row, {'Status': 'Withdrawn', 'Withdraw reason': full, 'Status updated': new Date()});
  logEvent_(d['Deal ID'], 'Withdrawn', 'Withdrawn by partner: ' + full);
  try { recalcPayouts_(); } catch (err) { console.error(err); }
  if (budget_('msg', 40)) {
    try {
      mail_({to: notifyTo_(), replyTo: rep['Email'] || undefined, subject: 'Withdrawn: ' + d['Deal ID'] + ' by ' + (rep['Name'] || rep['Rep ID']),
        body: (rep['Name'] || '') + ' withdrew ' + d['Deal ID'] + ' (' + (d['Product'] || 'deal') + (d['City'] ? ', ' + d['City'] : '') + ').\nWas: ' + (d['Status'] || 'New') +
          '\nReason: ' + full + '\n\nThe row stays in the CRM as Withdrawn. To reopen it, change the status in the master portal.\nhttps://intake.dolcapsolutions.com/admin'});
    } catch (err) { console.error(err); }
  }
  return {ok: true, deal_id: d['Deal ID'], status: 'Withdrawn'};
}
/** Status dropdown on the Deals tab = exactly STATUSES. Cheap check first: one cell's rule is read, and the column is rewritten only when the list differs. */
function ensureStatusValidation_(sh, force) {
  try {
    const c = headers_(sh).indexOf('Status') + 1;
    if (!c || sh.getMaxRows() < 2) return false;
    if (!force) {
      const rule = sh.getRange(2, c).getDataValidation();
      const list = rule && rule.getCriteriaType && rule.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? (rule.getCriteriaValues()[0] || []) : null;
      if (list && list.length === STATUSES.length && STATUSES.every(x => list.indexOf(x) >= 0)) return false;
    }
    sh.getRange(2, c, sh.getMaxRows() - 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());
    return true;
  } catch (err) { console.error(err); return false; }
}
function statusRule_(sh) { return ensureStatusValidation_(sh); }

function adminReply_(who, p) {
  bustOverview_(); // any admin write shows on the next load
  const text = cleanText_(p.text);
  if (!text) return {ok: false, error: 'empty'};
  const rep = records_(repsSheet_()).filter(r => r['Rep ID'] === String(p.rep_id || ''))[0];
  if (!rep) return {ok: false, error: 'not_found'};
  let dealId = '';
  if (p.deal_id) { const d = ownDeal_(rep, p.deal_id); if (!d) return {ok: false, error: 'bad_deal'}; dealId = d['Deal ID']; }
  const ms = messagesSheet_();
  ms.appendRow(safeRow_([new Date(), newMsgId_(), rep['Rep ID'], rep['Name'] || '', dealId, 'DOL', who, text, 'Yes']));
  markRead_(ms, rep['Rep ID'], dealId);
  if (yes_(settings_().notify_partners) && rep['Email'] && budget_('reply', 60)) {
    try {
      mail_({to: rep['Email'], replyTo: 'contact@dolcapsolutions.com', name: 'DOL Capital Solutions',
        subject: 'New message from DOL' + (dealId ? ' about ' + dealId : ''),
        body: 'Hi ' + String(rep['Name'] || '').split(' ')[0] + ',\n\n' + text + '\n\nReply in your portal: ' + PORTAL_URL + '#messages\n\nDOL Capital Solutions'});
    } catch (err) { console.error(err); }
  }
  adminLog_(who, 'Message', rep['Rep ID'] + (dealId ? ' ' + dealId : ''), text);
  return {ok: true};
}
function markRead_(ms, repId, dealId) {
  const h = headers_(ms), c = h.indexOf('Read by DOL') + 1;
  if (!c) return 0;
  let n = 0;
  records_(ms).forEach(m => {
    if (m['Rep ID'] === repId && String(m['Deal ID'] || '').toUpperCase() === String(dealId || '').toUpperCase() && m['From'] !== 'DOL' && !yes_(m['Read by DOL'])) { ms.getRange(m._row, c).setValue('Yes'); n++; }
  });
  return n;
}
function adminMarkRead_(who, p) {
  bustOverview_(); // any admin write shows on the next load
  const repId = String(p.rep_id || '');
  if (!repId) return {ok: false, error: 'not_found'};
  return {ok: true, marked: markRead_(messagesSheet_(), repId, String(p.deal_id || '').trim().toUpperCase())};
}

/* =====================================================================
 * Source tags. Every intake, portal and home-loan link can carry ?src=<tag>
 * (and optional &type=<kind>, or ?src=connector,type=partner). The page keeps the
 * tag for 60 days and sends it with each deal and signup. It lands in the
 * "Source tag" column (Deals and Reps), and the Sources tab scores each tag.
 * ===================================================================== */

/** Lowercase tag of letters, digits and . _ - / plus ":type". "Connector, type=Partner" -> "connector:partner". */
function cleanSrc_(src, type) {
  const clean = v => String(v == null ? '' : v).toLowerCase().trim().replace(/[^a-z0-9._\/-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const parts = String(src == null ? '' : src).split(/[,;&]/);
  let tag = clean(parts[0].replace(/^src=/i, '')), kind = type;
  parts.slice(1).forEach(x => { const m = /^\s*type\s*=\s*(.*)$/i.exec(x); if (m) kind = kind || m[1]; });
  if (tag.indexOf(':') < 0 && /:/.test(parts[0])) { const q = parts[0].split(':'); tag = clean(q[0]); kind = kind || q[1]; }
  kind = clean(kind);
  return tag ? (kind ? tag + ':' + kind : tag) : '';
}
const SOURCES_SHEET = 'Sources';
const SOURCE_COLUMNS = ['Source tag', 'Deals', 'Open', 'Reached lenders', 'Terms issued', 'Closed', 'Dead or withdrawn', 'Fees collected', 'Loan volume',
  'Partners signed up', 'Partners active', 'Deals from those partners', 'First seen', 'Last seen', 'Scored'];
const REACHED_LENDERS = {'Out to lenders': 1, 'Term sheet': 1, 'Closing': 1, 'Closed': 1};
const TERMS_ISSUED = {'Term sheet': 1, 'Closing': 1, 'Closed': 1};
/** Rewrites the Sources tab (a derived tab: safe to clear). Deals without a tag group by their Source column, e.g. "(none) Intake form". Test rows are left out. */
function scoreSources_() {
  const deals = records_(sheet_()).filter(r => r['Deal ID'] && !yes_(r['Test']));
  const reps = records_(repsSheet_()).filter(r => r['Rep ID']);
  const out = {}, tagOfRep = {};
  const row = tag => out[tag] || (out[tag] = {tag: tag, deals: 0, open: 0, lenders: 0, terms: 0, closed: 0, dead: 0, fees: 0, volume: 0, signups: 0, active: 0, partnerDeals: 0, first: null, last: null});
  const seen = (o, t) => { t = new Date(t); if (isNaN(t)) return; if (!o.first || t < o.first) o.first = t; if (!o.last || t > o.last) o.last = t; };
  reps.forEach(r => {
    const tag = String(r['Source tag'] || '').trim(); if (!tag) return;
    tagOfRep[r['Rep ID']] = tag;
    const o = row(tag); o.signups++; if (r['Status'] === 'Active') o.active++; seen(o, r['Created']);
  });
  deals.forEach(r => {
    const st = String(r['Status'] || 'New'), tag = String(r['Source tag'] || '').trim() || '(none) ' + (String(r['Source'] || '').trim() || 'unknown');
    const o = row(tag);
    o.deals++; if (!/^(Closed|Dead|Withdrawn)$/.test(st)) o.open++;
    if (REACHED_LENDERS[st]) o.lenders++; if (TERMS_ISSUED[st]) o.terms++; if (st === 'Closed') o.closed++; if (/^(Dead|Withdrawn)$/.test(st)) o.dead++;
    o.fees += (num_(r['Fee collected (client)']) || 0) + (num_(r['Fee from lender']) || 0);
    o.volume += num_(r['Loan amount']) || 0;
    seen(o, r['Received']);
    const via = tagOfRep[r['Rep ID']]; if (via && via !== tag) row(via).partnerDeals++; // a source that recruits partners gets credit for their deals too
  });
  const now = new Date();
  const rows = Object.keys(out).map(k => out[k]).sort((a, b) => b.closed - a.closed || b.terms - a.terms || (b.deals + b.partnerDeals) - (a.deals + a.partnerDeals) || a.tag.localeCompare(b.tag))
    .map(o => [o.tag, o.deals, o.open, o.lenders, o.terms, o.closed, o.dead, o.fees, o.volume, o.signups, o.active, o.partnerDeals, o.first || '', o.last || '', now]);
  const sh = tab_(SOURCES_SHEET, SOURCE_COLUMNS);
  const last = Math.max(sh.getLastRow(), 1), width = Math.max(sh.getLastColumn(), SOURCE_COLUMNS.length);
  sh.getRange(1, 1, last, width).clearContent();
  sh.getRange(1, 1, 1, SOURCE_COLUMNS.length).setValues([SOURCE_COLUMNS]).setFontWeight('bold').setFontColor('#E8C97A').setBackground('#121215');
  if (rows.length) sh.getRange(2, 1, rows.length, SOURCE_COLUMNS.length).setValues(rows.map(r => safeRow_(r)));
  return rows.length;
}
function menuScoreSources() {
  const n = scoreSources_();
  SpreadsheetApp.getUi().alert(n + ' source(s) scored on the Sources tab. Add ?src=<tag> to any link you hand out (for example ?src=leo-meta) so its deals and signups land here.');
}

/* =====================================================================
 * Deal ops: "Waiting on" and the hourly sweep.
 * Rule from the DOL board: a deal never waits on DOL more than 4 business hours,
 * and the Client, Lender or ISO is chased every 48 hours. The sweep only flags and
 * DRAFTS: every chase sits in Gmail Drafts until a principal sends it. It never
 * sends to an outside party and never deletes a row.
 * ===================================================================== */
const WAITING_ON = ['Client', 'Lender', 'DOL', 'ISO'];
const CHASES_SHEET = 'Chases';
const CHASE_COLUMNS = ['Time', 'Deal ID', 'Waiting on', 'To', 'Subject', 'Draft ID', 'Status'];
const OPS_DONE = /^(Closed|Dead|Withdrawn)$/;
function chasesSheet_() { return tab_(CHASES_SHEET, CHASE_COLUMNS); }
function chaseList_(v) { return String(v || '').split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)); }
/** Who the deal waits on. A New deal nobody has picked up waits on DOL. */
function waitingOn_(r) {
  const w = String(r['Waiting on'] || '').trim(), hit = WAITING_ON.filter(x => x.toLowerCase() === w.toLowerCase())[0];
  if (hit) return hit;
  return !w && String(r['Status'] || 'New') === 'New' && !String(r['Routed to'] || '').trim() ? 'DOL' : '';
}
function waitingSince_(r) {
  for (const k of ['Waiting since', 'Status updated', 'Received']) { const d = new Date(r[k]); if (r[k] && !isNaN(d)) return d; }
  return new Date();
}
/** New York wall-clock time as a plain UTC date, so day math ignores the server's zone. */
function nyWall_(d) { return new Date(Utilities.formatDate(d, 'America/New_York', "yyyy-MM-dd'T'HH:mm:ss") + 'Z'); }
/** Business hours between two times: Monday to Friday inside Settings business_hours, minus Settings holidays. Looks back 60 days at most. */
function bizHours_(from, to, S) {
  S = S || settings_();
  const m = /^(\d{1,2})(?::(\d\d))?\s*-\s*(\d{1,2})(?::(\d\d))?$/.exec(String(S.business_hours || '9-18').trim()) || [0, 9, 0, 18, 0];
  const open = +m[1] + (+m[2] || 0) / 60, close = +m[3] + (+m[4] || 0) / 60;
  const off = {}; String(S.holidays || '').split(/[,;\s]+/).forEach(x => { if (/^\d{4}-\d\d-\d\d$/.test(x)) off[x] = 1; });
  let a = nyWall_(new Date(from)).getTime(); const b = nyWall_(new Date(to)).getTime();
  if (isNaN(a) || isNaN(b) || b <= a) return 0;
  a = Math.max(a, b - 60 * 864e5);
  let ms = 0;
  for (let day = Math.floor(a / 864e5) * 864e5; day < b; day += 864e5) {
    const dt = new Date(day), dow = dt.getUTCDay();
    if (dow === 0 || dow === 6 || off[dt.toISOString().slice(0, 10)]) continue;
    const s0 = Math.max(a, day + open * 36e5), e0 = Math.min(b, day + close * 36e5);
    if (e0 > s0) ms += e0 - s0;
  }
  return ms / 36e5;
}
function ensureWaitingValidation_(sh) {
  try {
    const c = headers_(sh).indexOf('Waiting on') + 1;
    if (!c || sh.getMaxRows() < 2) return;
    sh.getRange(2, c, sh.getMaxRows() - 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(WAITING_ON, true).setAllowInvalid(false).build());
  } catch (err) { console.error(err); }
}
/** Hourly opsSweep and the weekday 8am approvalDigest. Safe to call again: it never doubles a trigger. */
function ensureOpsTriggers_(force) {
  const have = {}; ScriptApp.getProjectTriggers().forEach(t => { have[t.getHandlerFunction()] = (have[t.getHandlerFunction()] || 0) + 1; });
  if (force || have.opsSweep !== 1) {
    ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'opsSweep').forEach(t => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger('opsSweep').timeBased().everyHours(1).create();
  }
  if (typeof approvalDigest === 'function' && (force || have.approvalDigest !== 1)) {
    ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'approvalDigest').forEach(t => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger('approvalDigest').timeBased().everyDays(1).atHour(8).inTimezone('America/New_York').create();
  }
}
function firstName_(s) { const f = String(s || '').trim().split(/\s+/)[0]; return /^[a-z][a-z'-]*$/i.test(f) ? f : ''; }
/** The chase email for one deal. Follows the DOL email rules: no sign-off (Gmail adds it), no dashes, "our lending partners", Meet only if easier. */
function chaseEmail_(r, waiting) {
  const id = r['Deal ID'], what = [r['Product'], r['Address'] || r['City']].filter(Boolean).join(' at ');
  const explicit = chaseList_(r['Chase to']);
  if (waiting === 'Lender') {
    if (!explicit.length) return null;
    return {to: explicit.join(','), subject: 'Checking in: ' + (r['Borrower'] || r['Address'] || id),
      body: 'Hi,\n\nChecking in on ' + [r['Borrower'], what, short$_(r['Loan amount'])].filter(Boolean).join(', ') + '.\n\n' +
        'Where does it stand on your side, and is there anything you need from us to move it forward?\n'};
  }
  const to = explicit.length ? explicit : chaseList_(r['ISO email']);
  if (!to.length) return null;
  const viaIso = !explicit.length && waiting === 'Client';
  const name = explicit.length ? '' : firstName_(r['ISO']);
  const items = needsList_(r['Needs']);
  const ask = items.length ? ':\n- ' + items.join('\n- ') : String(r['Next step'] || '').trim() ? ': ' + String(r['Next step']).trim() : ' an update on where things stand.';
  return {to: to.join(','), subject: id + ': following up',
    body: 'Hi' + (name ? ' ' + name : '') + ',\n\nFollowing up on ' + (what || 'your deal') + ' (' + id + '). To keep it moving with our lending partners, ' +
      (viaIso ? 'we are still waiting on the borrower for' : 'we still need') + ask + '\n\n' +
      'Reply here with what you have' + (r['Rep ID'] ? ', or upload it in your partner portal' : '') + '. ' +
      'If a quick Google Meet is easier we can set one up, but having some of the information first helps us move faster.\n'};
}
/** The sweep. Hourly trigger and the menu. Returns what it did, for the menu and tests. */
function opsSweep() {
  resetRequest_();
  return withLock_(() => opsSweep_());
}
function opsSweep_() {
  const S = settings_(), now = new Date(), sh = sheet_();
  if (due_('ops_schema_' + BACKEND_VERSION)) { ensureHeaders_(sh); ensureWaitingValidation_(sh); }
  const h = headers_(sh), col = name => h.indexOf(name) + 1;
  const rows = records_(sh);
  // Chase drafts still sitting in Gmail Drafts. A draft that is gone was sent or deleted by a principal.
  const cs = chasesSheet_(), chases = records_(cs);
  let live = null;
  try { live = {}; GmailApp.getDrafts().forEach(d => { live[d.getId()] = 1; }); } catch (err) { console.error(err); live = null; }
  const pending = {};
  chases.forEach(c => {
    if (c['Status'] !== 'Drafted') return;
    if (live && !live[c['Draft ID']]) { cs.getRange(c._row, CHASE_COLUMNS.indexOf('Status') + 1).setValue('Sent or deleted'); return; }
    pending[c['Deal ID']] = c;
  });
  const out = {overdue: [], newlyOverdue: [], drafted: [], noOwner: [], needEmail: []};
  const sla = S.dol_sla_hours || 4, chaseMs = (S.chase_hours || 48) * 36e5;
  rows.forEach(r => {
    if (!r['Deal ID']) return;
    const prev = String(r['Ops flag'] || '');
    let flag = '';
    if (!yes_(r['Test']) && !OPS_DONE.test(String(r['Status'] || '')) && !String(r['Routed to'] || '').trim()) {
      const w = waitingOn_(r), since = waitingSince_(r);
      if (!w) { flag = 'Set Waiting on'; out.noOwner.push(r); }
      else if (w === 'DOL') {
        const bh = bizHours_(since, now, S);
        if (bh > sla) {
          flag = 'DOL overdue: ' + (Math.round(bh * 10) / 10) + ' business hours';
          out.overdue.push({r: r, hours: bh});
          if (prev.indexOf('DOL overdue') !== 0) out.newlyOverdue.push({r: r, hours: bh});
        }
      } else {
        const last = r['Last chase'] && !isNaN(new Date(r['Last chase'])) ? new Date(r['Last chase']) : null;
        const clockFrom = last && last > since ? last : since;
        const p = pending[r['Deal ID']];
        if (p) flag = 'Chase waiting for approval in Gmail Drafts';
        else if (now - clockFrom >= chaseMs) {
          const m = chaseEmail_(r, w);
          if (!m) { flag = 'Chase due: add a Chase to email'; out.needEmail.push(r); }
          else if (!yes_(S.chase_drafts)) flag = 'Chase due (' + w + ')';
          else {
            try {
              const id = draft_(m);
              cs.appendRow(safeRow_([now, r['Deal ID'], w, m.to, m.subject, id, 'Drafted']));
              sh.getRange(r._row, col('Last chase')).setValue(now);
              flag = 'Chase waiting for approval in Gmail Drafts';
              out.drafted.push({r: r, to: m.to, subject: m.subject, waiting: w});
            } catch (err) { console.error(err); flag = 'Chase due: draft failed'; }
          }
        }
      }
    }
    if (flag !== prev && col('Ops flag')) sh.getRange(r._row, col('Ops flag')).setValue(flag);
  });
  if (out.newlyOverdue.length && yes_(S.ops_alerts)) {
    try {
      mail_({to: principals_(), subject: 'Waiting on DOL: ' + out.newlyOverdue.length + ' deal' + (out.newlyOverdue.length > 1 ? 's' : '') + ' over ' + sla + ' business hours',
        body: out.newlyOverdue.map(o => '- ' + o.r['Deal ID'] + ' ' + [o.r['Product'], o.r['City'], short$_(o.r['Loan amount'])].filter(Boolean).join(', ') +
          ': ' + (Math.round(o.hours * 10) / 10) + ' business hours.' + (o.r['Next step'] ? ' Next step: ' + o.r['Next step'] : '')).join('\n') +
          '\n\nSet Waiting on to Client, Lender or ISO once the ball is in their court.\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
    } catch (err) { console.error(err); }
  }
  if (out.drafted.length || out.newlyOverdue.length) bustOverview_();
  try { if (onceFor_('src_score_daily', 72000)) scoreSources_(); } catch (err) { console.error(err); }
  return out;
}
/** The two principals: Settings admin_emails (plus Script property ADMIN_EXTRA). Never partners. */
function principals_() { const a = adminEmails_(); return (a.length ? a : ['contact@dolcapsolutions.com']).join(','); }
function menuOpsSweep() {
  const o = opsSweep();
  SpreadsheetApp.getUi().alert('Sweep done.\n\nOver the DOL limit: ' + o.overdue.length + '\nChase drafts made (in Gmail Drafts, not sent): ' + o.drafted.length +
    '\nNo Waiting on set: ' + o.noOwner.length + '\nLender chases missing a Chase to email: ' + o.needEmail.length);
}

/* =====================================================================
 * Approval queue digest: one email a business morning to the principals,
 * sorted by the board's approval tiers so routine items clear in one pass:
 *   Routine (batch): chase drafts in Gmail Drafts
 *   Judgment (one by one): claims, partner messages, deals with no owner
 *   Commitment (principal only): partner payouts
 * Internal only. Never goes to partners, clients or lenders.
 * ===================================================================== */
function approvalDigest() {
  resetRequest_();
  const S = settings_(), now = new Date(), day = Utilities.formatDate(now, 'America/New_York', 'yyyy-MM-dd'), dow = +Utilities.formatDate(now, 'America/New_York', 'u');
  if (!yes_(S.approval_digest) || dow > 5 || String(S.holidays || '').indexOf(day) >= 0) return null;
  if (!onceFor_('digest_' + day, 72000)) return null; // one a day, even if the trigger fires twice
  return withLock_(() => sendDigest_(false));
}
function menuApprovalDigest() {
  resetRequest_();
  const d = withLock_(() => sendDigest_(true));
  SpreadsheetApp.getUi().alert(d.sent ? 'Digest sent to ' + d.to + ' (' + d.count + ' item' + (d.count === 1 ? '' : 's') + ').' : 'Nothing waiting. No email sent.');
}
/** Builds the digest. Returns {subject, body, count}. Pure read of the tabs plus a fresh sweep. */
function digest_() {
  const S = settings_(), now = new Date();
  const sweep = opsSweep_(); memo_ = null; // sweep may have written flags and drafts: read fresh
  const deals = records_(sheet_()).filter(r => r['Deal ID'] && !yes_(r['Test']));
  const line = r => r['Deal ID'] + ' ' + [r['Product'], r['City'] || r['State'], short$_(r['Loan amount'])].filter(Boolean).join(', ');
  const drafts = records_(chasesSheet_()).filter(c => c['Status'] === 'Drafted');
  const claims = records_(claimsSheet_()).filter(c => c['Status'] === 'Pending');
  const msgs = records_(messagesSheet_()).filter(m => m['Msg ID'] && m['From'] !== 'DOL' && !yes_(m['Read by DOL']));
  const pays = records_(payoutsSheet_()).filter(o => o['Payout ID'] && o['Status'] === 'Payable');
  const fresh = deals.filter(r => now - new Date(r['Received']) < 864e5);
  const sec = [];
  const add = (title, items) => { if (items.length) sec.push(title + ' (' + items.length + ')\n' + items.map(x => '- ' + x).join('\n')); };
  add('OVER THE DOL LIMIT: act first', sweep.overdue.sort((a, b) => b.hours - a.hours).map(o => line(o.r) + ': ' + Math.round(o.hours * 10) / 10 + ' business hours' + (o.r['Next step'] ? '. Next: ' + o.r['Next step'] : '')));
  add('ROUTINE, approve in one pass: chase drafts in Gmail Drafts', drafts.map(c => c['Deal ID'] + ' to ' + c['To'] + ' (waiting on ' + c['Waiting on'] + '): "' + c['Subject'] + '"'));
  add('JUDGMENT, one by one: attribution claims', claims.map(c => (c['Partner'] || c['Rep ID']) + ': ' + c['Type'] + (c['Deal ID'] ? ' ' + c['Deal ID'] : '') + (c['Detail'] ? ', ' + String(c['Detail']).slice(0, 80) : '')));
  const byRep = {}; msgs.forEach(m => { const k = (m['Partner'] || m['Rep ID']) + (m['Deal ID'] ? ' on ' + m['Deal ID'] : ''); byRep[k] = (byRep[k] || 0) + 1; });
  add('JUDGMENT, one by one: unread partner messages', Object.keys(byRep).map(k => k + ': ' + byRep[k]));
  add('JUDGMENT, one by one: open deals with no Waiting on', sweep.noOwner.map(line));
  add('JUDGMENT, one by one: lender chases due, add a Chase to email', sweep.needEmail.map(line));
  const flagged = fresh.filter(r => String(r['Triage flags'] || '').trim());
  add('JUDGMENT, one by one: triage flags on new deals', flagged.map(r => line(r) + ': ' + String(r['Triage flags']).split('\n').map(x => x.replace(/: https?:\/\/\S+$/, '')).join('; ')));
  add('COMMITMENT, principals only: partner payouts payable', pays.map(o => (o['Partner'] || o['Rep ID']) + ' $' + Math.round(num_(o['Amount']) || 0).toLocaleString('en-US') + ' on ' + o['Deal ID'] + (/^Payout requested/.test(String(o['Admin note'] || '')) ? ' (requested)' : '')));
  const count = sweep.overdue.length + drafts.length + claims.length + Object.keys(byRep).length + sweep.noOwner.length + sweep.needEmail.length + flagged.length + pays.length;
  const open = deals.filter(r => !OPS_DONE.test(String(r['Status'] || '')));
  const tags = {}; fresh.forEach(r => { const t = String(r['Source tag'] || '').trim() || 'untagged'; tags[t] = (tags[t] || 0) + 1; });
  const stats = 'Pipeline: ' + open.length + ' open, ' + fresh.length + ' new in the last 24 hours' +
    (fresh.length ? ' (' + Object.keys(tags).map(t => t + ' ' + tags[t]).join(', ') + ')' : '') + '.';
  const date = Utilities.formatDate(now, 'America/New_York', 'EEE MMM d');
  return {count: count, subject: 'DOL approval queue, ' + date + ': ' + (count ? count + ' item' + (count === 1 ? '' : 's') : 'nothing waiting'),
    body: (count ? sec.join('\n\n') : 'Nothing waiting on you.') + '\n\n' + stats +
      '\n\nChase drafts are in Gmail Drafts of the account that runs the Deal Desk script. Nothing was sent to anyone outside DOL.' +
      '\nMaster portal: ' + ADMIN_URL + '\nCRM: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()};
}
function sendDigest_(force) {
  const S = settings_(), d = digest_();
  if (!d.count && !force && !yes_(S.digest_when_empty)) return {sent: false, count: 0};
  if (!d.count && force) return {sent: false, count: 0};
  const to = principals_();
  mail_({to: to, subject: d.subject, body: d.body});
  return {sent: true, to: to, count: d.count};
}

/* =====================================================================
 * Triage checks (board: "basic checks", flagged, never blocked).
 *   1. Entity borrower: good standing. With Script property OPENCORPORATES_API_TOKEN set,
 *      the entity's status is looked up on OpenCorporates; otherwise a search link is left to check.
 *   2. Borrower matches the title (refinance) or the purchase contract (purchase), using
 *      the "Title / contract name" column once someone fills it.
 *   3. Repeat address: the same property seen on any earlier row, any status, any date.
 * Results go to "Triage flags", the new-deal alert email and the morning digest.
 * ===================================================================== */
const ENTITY_RX = /\b(l\.?l\.?c|inc|incorporated|corp|corporation|l\.?p|l\.?l\.?p|ltd|limited|trust|company|holdings|partners|pllc)\b\.?/i;
const RE_PRODUCTS = /^(Bridge|DSCR|Construction|Fix|Commercial|Multifamily|Const-to-Perm|Other)/;
/** A form payload as a header-keyed record, the shape triage and the sweep read. */
function recordOf_(d, hdrs) { const row = toRow_(d, hdrs), o = {}; hdrs.forEach((h, i) => { o[h] = row[i]; }); return o; }
/** Entity name for a borrower like "Jane Doe (Oak Holdings LLC)" -> "Oak Holdings LLC". */
function entityName_(b) {
  b = String(b || '').trim(); if (!ENTITY_RX.test(b)) return '';
  const paren = /\(([^)]+)\)/.exec(b); if (paren && ENTITY_RX.test(paren[1])) return paren[1].trim();
  return b.replace(/^.*?\b(?:of|for|via)\s+/i, '').trim();
}
function sameName_(a, b) { a = norm_(a); b = norm_(b); return !!a && !!b && (a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0); }
/** OpenCorporates lookup, only when the token is set. Returns a flag line or '' (no answer: fall back to the link). */
function entityLookup_(name, state) {
  const token = PropertiesService.getScriptProperties().getProperty('OPENCORPORATES_API_TOKEN');
  if (!token || !budget_('oc_lookup', 200)) return '';
  try {
    const url = 'https://api.opencorporates.com/v0.4/companies/search?q=' + encodeURIComponent(name) + '&country_code=us&per_page=10&api_token=' + encodeURIComponent(token);
    const res = UrlFetchApp.fetch(url, {muteHttpExceptions: true});
    if (res.getResponseCode() !== 200) return '';
    const hits = ((JSON.parse(res.getContentText()).results || {}).companies || []).map(x => x.company || {}).filter(c => norm_(c.name) === norm_(name));
    if (!hits.length) return 'Entity: ' + name + ' not found on OpenCorporates. Check the state register before term sheet.';
    const st = String(state || '').toLowerCase(), pick = hits.filter(c => String(c.jurisdiction_code) === 'us_' + st)[0] || hits[0];
    const where = String(pick.jurisdiction_code || '').replace(/^us_/, '').toUpperCase();
    if (pick.inactive || /dissolv|inactive|revoked|forfeit|cancel|delinquent|withdrawn/i.test(String(pick.current_status || '')))
      return 'Entity: ' + name + ' shows ' + (pick.current_status || 'inactive') + ' in ' + where + '. Not in good standing until the state says so.';
    return 'Entity: ' + name + ' shows ' + (pick.current_status || 'active') + ' in ' + where + ' (OpenCorporates). Confirm with the state before closing.';
  } catch (err) { console.error(err); return ''; }
}
/** The triage flags for one deal record. rows = the other deals (for repeat address). */
function triageOf_(r, rows, lookup) {
  const out = [], prod = String(r['Product'] || ''), purpose = String(r['Purpose'] || ''), borrower = String(r['Borrower'] || '').trim();
  if (!RE_PRODUCTS.test(prod)) return out; // business capital, MCA and home loans are outside these checks
  // 1. Good standing
  const entity = entityName_(borrower);
  if (entity) {
    const prev = String(r['Triage flags'] || '').split('\n').filter(x => x.indexOf('Entity: ' + entity) === 0 && x.indexOf('opencorporates.com/companies?') < 0)[0];
    out.push((lookup && entityLookup_(entity, r['State'])) || prev ||
      'Entity: check ' + entity + ' is in good standing: https://opencorporates.com/companies?q=' + encodeURIComponent(entity) + '&jurisdiction_code=us_' + String(r['State'] || '').toLowerCase().slice(0, 2));
  }
  // 2. Borrower on title (refi) or contract (purchase)
  const title = String(r['Title / contract name'] || '').trim(), refi = /refi/i.test(purpose), buy = /purchase/i.test(purpose);
  if (title && borrower) { if (!sameName_(title, borrower) && !(entity && sameName_(title, entity))) out.push('Title mismatch: borrower "' + borrower + '" vs title or contract "' + title + '".'); }
  else if (borrower && refi) out.push('Refi: confirm ' + borrower + ' is on title (vesting deed), then fill Title / contract name.');
  else if (borrower && buy) out.push('Purchase: confirm ' + borrower + ' is the buyer on the contract, then fill Title / contract name.');
  // 3. Repeat address (any status, any date)
  const k = addrKey_(r['Address'], r['City']), c = norm_(r['City']);
  if (k) {
    const seen = rows.filter(x => x['Deal ID'] && x['Deal ID'] !== r['Deal ID'] && !yes_(x['Test']) && addrKey_(x['Address'], x['City']) === k && (!c || !norm_(x['City']) || norm_(x['City']) === c))
      .sort((a, b) => new Date(a['Received']) - new Date(b['Received'])).slice(0, 3);
    if (seen.length) out.push('Repeat address: seen on ' + seen.map(x => x['Deal ID'] + ' (' + (x['Status'] || 'New') + ', ' + month_(x['Received']) + (sameName_(x['Borrower'], borrower) ? '' : ', different borrower') + ')').join(', ') + '.');
  }
  return out;
}
/** Recompute one row's flags after a hand or portal edit (no outside lookup). */
function retriageRow_(sh, row) {
  memo_ = null;
  const rows = records_(sh), r = rows.filter(x => x._row === row)[0];
  if (!r || !r['Deal ID'] || yes_(r['Test'])) return;
  const c = headers_(sh).indexOf('Triage flags') + 1, v = triageOf_(r, rows, false).join('\n');
  if (c && v !== String(r['Triage flags'] || '')) sh.getRange(row, c).setValue(safe_(v));
}
/** Menu: flags for every open deal (fills older rows too). Never changes Status. */
function menuTriage() {
  resetRequest_();
  const n = withLock_(() => {
    const sh = sheet_(); ensureHeaders_(sh);
    const rows = records_(sh), c = headers_(sh).indexOf('Triage flags') + 1; let k = 0;
    rows.forEach(r => {
      if (!r['Deal ID'] || yes_(r['Test']) || OPS_DONE.test(String(r['Status'] || ''))) return;
      const v = triageOf_(r, rows, true).join('\n');
      if (v !== String(r['Triage flags'] || '')) { sh.getRange(r._row, c).setValue(safe_(v)); k++; }
    });
    bustOverview_(); return k;
  });
  SpreadsheetApp.getUi().alert('Triage checked every open deal. ' + n + ' row(s) updated in "Triage flags". Flags only: no status was changed.');
}
