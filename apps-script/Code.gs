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

const NOTIFY_TO = 'contact@dolcapsolutions.com,ryan@aurelianlabs.ai';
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
  ['Rep update', 'rep_update', 260], ['Status updated', 'status_updated', 110]
];
const REP_COLUMNS = ['Rep ID', 'Name', 'Company', 'Email', 'Phone', 'Ref code', 'Parent rep ID', 'Status', 'Key hash', 'Key issued', 'Created', 'Notes'];
const REP_STATUSES = ['Pending', 'Active', 'Paused'];
// What a rep sees for each internal status. Lenders and internal notes are never sent to reps.
const REP_STATUS = {'New': 'Received', 'Reviewing': 'In review', 'Need docs': 'Action needed', 'Need info': 'Action needed',
  'Out to lenders': 'With lenders', 'Term sheet': 'Offer in', 'Closing': 'Closing', 'Closed': 'Funded', 'Dead': 'Declined'};
const STATUSES = ['New', 'Reviewing', 'Need docs', 'Need info', 'Out to lenders', 'Term sheet', 'Closing', 'Closed', 'Dead'];
const MONEY = ['loan_amount', 'value', 'rehab_budget', 'arv', 'existing_debt', 'borrower_equity', 'monthly_rent', 'noi', 'annual_revenue'];
const PCT = ['ltv', 'ltc', 'arv_ltv'];
const LABELS = {
  loan_type: {bridge: 'Bridge', dscr: 'DSCR / Rental', construction: 'Construction', fix_flip: 'Fix & Flip', commercial: 'Commercial RE', business_capital: 'Business Capital', mca: 'MCA', multifamily: 'Multifamily', const_to_perm: 'Const-to-Perm', other: 'Other'},
  purpose: {purchase: 'Purchase', refinance: 'Refinance', cash_out_refi: 'Cash-out refi', construction_draw: 'New build', working_capital: 'Working capital', equipment: 'Equipment', abl: 'Asset-based line', acquisition: 'Acquisition', refinance_debt: 'Refi debt'},
  property_type: {sfr: 'SFR', '2_4_unit': '2-4 Unit', multifamily_5plus: '5+ Units', mixed_use: 'Mixed-Use', retail: 'Retail', office: 'Office', industrial: 'Industrial', land: 'Land'},
  close_timeline: {asap: 'ASAP', '30_days': '30 days', '60_days': '60 days', '90_plus_days': '90+ days'},
  exit_strategy: {sell: 'Sell', refi_dscr: 'Refi to DSCR', refi_conventional: 'Refi to bank/perm', hold: 'Hold'},
  fico: {lt_620: '< 620', '620_679': '620-679', '680_719': '680-719', '720_759': '720-759', '760_plus': '760+'},
  experience: {'0': 'First deal', '1_2': '1-2 deals', '3_9': '3-9 deals', '10_plus': '10+ deals'}
};

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0].setName(SHEET_NAME);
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
  if (key === 'received' || key === 'close_date' || key === 'status_updated') { const dt = new Date(String(v).length === 10 ? v + 'T12:00:00' : v); return isNaN(dt) ? v : dt; }
  return v;
}
function toRow_(d, hdrs) { return hdrs.map(h => KEY_BY_HEADER[h] ? cell_(KEY_BY_HEADER[h], d) : ''); }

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
  ['received', 'close_date', 'status_updated'].forEach(k => sh.getRange(2, col(k), rows).setNumberFormat('mmm d, yyyy'));
  ['notes', 'next_step', 'rep_update'].forEach(k => sh.getRange(2, col(k), rows).setWrap(true));
  sh.getRange(2, 1, rows, n).setVerticalAlignment('top');

  const status = sh.getRange(2, col('status'), rows);
  status.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());
  const colors = {'New': '#FFF4CC', 'Reviewing': '#E3ECFF', 'Need docs': '#FFE3D6', 'Need info': '#FFE3D6', 'Out to lenders': '#E6DDFB', 'Term sheet': '#D9F2E4', 'Closing': '#C8EBD5', 'Closed': '#B5E1C5', 'Dead': '#E5E5E5'};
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
  let sh = ss.getSheetByName(REPS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(REPS_SHEET);
    sh.getRange(1, 1, 1, REP_COLUMNS.length).setValues([REP_COLUMNS])
      .setFontWeight('bold').setFontColor('#E8C97A').setBackground('#121215');
    sh.setFrozenRows(1);
    sh.getRange(2, REP_COLUMNS.indexOf('Status') + 1, sh.getMaxRows() - 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(REP_STATUSES, true).build());
    sh.hideColumns(REP_COLUMNS.indexOf('Key hash') + 1);
  }
  return sh;
}
/** All rows of a sheet as objects keyed by header, plus _row (1-based sheet row). */
function records_(sh) {
  const lr = sh.getLastRow(), lc = sh.getLastColumn();
  if (lr < 2) return [];
  const vals = sh.getRange(1, 1, lr, lc).getValues();
  const h = vals[0].map(x => String(x).trim());
  return vals.slice(1).map((r, i) => { const o = {_row: i + 2}; h.forEach((k, j) => { o[k] = r[j]; }); return o; });
}
function setCells_(sh, row, obj) {
  const h = headers_(sh);
  Object.keys(obj).forEach(k => { const j = h.indexOf(k); if (j >= 0) sh.getRange(row, j + 1).setValue(obj[k]); });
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
  // A rep can be signed in on a few devices: Key hash holds up to 5 hashes separated by spaces.
  return records_(repsSheet_()).filter(r => r['Status'] === 'Active' && String(r['Key hash']).split(/\s+/).indexOf(h) >= 0)[0] || null;
}
function repByCode_(code) {
  if (!code) return null;
  const c = String(code).trim().toLowerCase();
  return records_(repsSheet_()).filter(r => String(r['Ref code']).toLowerCase() === c && r['Status'] === 'Active')[0] || null;
}
function publicRep_(r) {
  return {rep_id: r['Rep ID'], name: r['Name'], company: r['Company'], email: r['Email'], phone: r['Phone'], ref_code: r['Ref code']};
}

/* ---------- web app ---------- */

/** Intake form and portal post here (text/plain JSON). A post with no action is a deal submission. */
function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (p.website) return json_({ok: true}); // honeypot: bots fill it, people never see it
    const a = p.action || 'submit';
    if (a === 'submit') return json_(submit_(p));
    if (a === 'join') return json_(join_(p));
    if (a === 'login') return json_(login_(p));
    const rep = repByKey_(p.key);
    if (!rep) return json_({ok: false, error: 'invalid_key'});
    if (a === 'me') return json_({ok: true, rep: publicRep_(rep), portal_url: PORTAL_URL, form_url: FORM_URL});
    if (a === 'pipeline') return json_(pipeline_(rep));
    if (a === 'referrals') return json_(referrals_(rep));
    return json_({ok: false, error: 'unknown_action'});
  } catch (err) {
    console.error(err);
    return json_({ok: false, error: String(err)});
  } finally { lock.releaseLock(); }
}

function submit_(p) {
  const d = p.deal;
  if (!d || !d.loan_type || !d.loan_amount) return {ok: false, error: 'missing required fields'};
  // Never trust rep fields sent by the browser: they come only from the Reps tab below.
  ['rep_id', 'parent_rep_id', 'referred_by', 'submitted_via', 'rep_update', 'status_updated', 'lender', 'next_step'].forEach(k => { delete d[k]; });
  d.received = d.submitted_at || new Date().toISOString();
  d.status = 'New'; d.source = 'Intake form'; d.submitted_via = 'Public form';
  d.status_updated = new Date().toISOString();
  if (p.key) {
    const rep = repByKey_(p.key);
    if (!rep) return {ok: false, error: 'invalid_key'};
    d.rep_id = rep['Rep ID']; d.parent_rep_id = rep['Parent rep ID'] || '';
    d.iso_name = rep['Name']; d.iso_email = rep['Email'] || d.iso_email;
    if (rep['Company']) d.iso_company = rep['Company'];
    if (rep['Phone']) d.iso_phone = rep['Phone'];
    d.submitted_via = 'Portal'; d.source = 'Portal';
  } else if (p.ref) {
    const ref = repByCode_(p.ref);
    if (ref) { d.referred_by = ref['Rep ID']; d.submitted_via = 'Referral link'; }
  }
  if (!d.iso_email) return {ok: false, error: 'missing required fields'};
  const sh = sheet_();
  const hdrs = ensureHeaders_(sh);
  sh.appendRow(toRow_(d, hdrs));
  const row = sh.getLastRow();
  let who = '';
  if (d.rep_id) who = '\nPortal rep: ' + d.rep_id + (d.parent_rep_id ? ' (brought on by ' + d.parent_rep_id + ')' : '');
  else if (d.referred_by) who = '\nReferred by: ' + d.referred_by;
  try {
    MailApp.sendEmail({to: NOTIFY_TO, replyTo: d.iso_email, subject: p.subject || ('New deal ' + d.deal_id),
      body: (p.deal_sheet || JSON.stringify(d, null, 2)) + who + '\n\nCRM row ' + row + ': ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
  } catch (mailErr) { console.error(mailErr); }
  return {ok: true, deal_id: d.deal_id, row: row};
}

function iso_(v) { return v instanceof Date ? v.toISOString() : (v ? String(v) : ''); }
function num_(v) { const n = parseFloat(String(v).replace(/[^0-9.]/g, '')); return isNaN(n) ? null : n; }

function pipeline_(rep) {
  const id = rep['Rep ID'];
  const deals = records_(sheet_());
  const names = {}; records_(repsSheet_()).forEach(r => { names[r['Rep ID']] = r['Name']; });
  const base = r => ({deal_id: r['Deal ID'], received: iso_(r['Received']), product: r['Product'], amount: num_(r['Loan amount']),
    state: r['State'], status: REP_STATUS[r['Status']] || 'Received', status_updated: iso_(r['Status updated'] || r['Received'])});
  const mine = deals.filter(r => r['Rep ID'] === id).map(r => Object.assign(base(r), {
    purpose: r['Purpose'], city: r['City'], borrower: r['Borrower'], rep_update: r['Rep update'] || ''}));
  // Downline: status only. No borrower, address, financials, lender or notes.
  const downline = deals.filter(r => r['Rep ID'] !== id && (r['Parent rep ID'] === id || r['Referred by'] === id)).map(r => Object.assign(base(r), {
    from: r['Rep ID'] ? (names[r['Rep ID']] || r['Rep ID']) : (r['ISO'] || 'Referral link')}));
  const byDate = (a, b) => String(b.received).localeCompare(String(a.received));
  return {ok: true, mine: mine.sort(byDate), downline: downline.sort(byDate)};
}

function referrals_(rep) {
  const id = rep['Rep ID'];
  const deals = records_(sheet_());
  const subs = records_(repsSheet_()).filter(r => r['Parent rep ID'] === id).map(r => {
    const theirs = deals.filter(d => d['Rep ID'] === r['Rep ID']);
    return {name: r['Name'], company: r['Company'], status: r['Status'], joined: iso_(r['Created']),
      deals: theirs.length, funded: theirs.filter(d => d['Status'] === 'Closed').length};
  });
  const oneOff = deals.filter(d => d['Referred by'] === id && !d['Rep ID']).length;
  return {ok: true, ref_code: rep['Ref code'], join_url: PORTAL_URL + '#join=' + rep['Ref code'],
    deal_url: FORM_URL + '?ref=' + rep['Ref code'], subs: subs, referral_link_deals: oneOff};
}

/** ISO Login: emails a sign-in link to an active rep. Same answer whether or not the email is on file. */
function login_(p) {
  const email = String(p.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {ok: false, error: 'email_required'};
  const cache = CacheService.getScriptCache();
  if (cache.get('login:' + email)) return {ok: true, sent: true}; // one link per minute per email
  cache.put('login:' + email, '1', 60);
  const sh = repsSheet_();
  const rep = records_(sh).filter(r => String(r['Email']).toLowerCase() === email && r['Status'] === 'Active')[0];
  if (rep) {
    const key = newKey_();
    const hashes = [hash_(key)].concat(String(rep['Key hash'] || '').split(/\s+/).filter(Boolean)).slice(0, 5);
    setCells_(sh, rep._row, {'Key hash': hashes.join(' '), 'Key issued': new Date()});
    try {
      MailApp.sendEmail({to: rep['Email'], replyTo: 'contact@dolcapsolutions.com', name: 'DOL Capital Solutions',
        subject: 'Your DOL Capital Solutions sign-in link',
        body: 'Hi ' + String(rep['Name']).split(' ')[0] + ',\n\nTap to open your ISO portal:\n\n' + PORTAL_URL + '#k=' + key +
          '\n\nThis link signs you in on the device you open it on. Do not forward it.\nIf you did not ask for this, ignore this email.\n\nDOL Capital Solutions'});
    } catch (e) { console.error(e); }
  }
  return {ok: true, sent: true};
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
    'Status': 'Pending', 'Created': new Date(), 'Notes': 'Joined via ' + parent['Name'] + "'s link"};
  sh.appendRow(headers_(sh).map(h => row[h] !== undefined ? row[h] : ''));
  try {
    MailApp.sendEmail({to: NOTIFY_TO, subject: 'New ISO signup: ' + name + ' (via ' + parent['Name'] + ')',
      body: name + (row['Company'] ? ' · ' + row['Company'] : '') + '\n' + email + (row['Phone'] ? ' · ' + row['Phone'] : '') +
        '\nBrought on by: ' + parent['Name'] + ' (' + parent['Rep ID'] + ')' +
        '\n\nTo approve: open the Reps tab, click their row, then DOL Portal > Approve selected rep and send link.\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
  } catch (mailErr) { console.error(mailErr); }
  return {ok: true, pending: true};
}

function doGet() { return json_({ok: true, service: 'DOL Deal Desk CRM'}); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- admin menu in the Sheet ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('DOL Portal')
    .addItem('Add a rep…', 'menuAddRep')
    .addItem('Approve selected rep and send link', 'menuApproveSelected')
    .addItem('Issue new link for selected rep', 'menuReissueSelected')
    .addSeparator()
    .addItem('Turn on status-change tracking', 'installStatusTrigger')
    .addToUi();
}

function issueLink_(sh, rep, sendEmail) {
  const key = newKey_();
  setCells_(sh, rep._row, {'Key hash': hash_(key), 'Key issued': new Date(), 'Status': 'Active'});
  const link = PORTAL_URL + '#k=' + key;
  let mailed = false;
  if (sendEmail && rep['Email']) {
    try {
      MailApp.sendEmail({to: rep['Email'], replyTo: 'contact@dolcapsolutions.com', name: 'DOL Capital Solutions',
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
  sh.appendRow(headers_(sh).map(h => row[h] !== undefined ? row[h] : ''));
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

function installStatusTrigger() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'onDealEdit').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onDealEdit').forSpreadsheet(ss).onEdit().create();
  ensureHeaders_(sheet_()); repsSheet_();
  SpreadsheetApp.getUi().alert('Done. When you change a deal\'s Status or Rep update, the rep\'s portal shows it with a fresh date.');
}
/** Stamps "Status updated" when Status or Rep update changes. Reps see the mapped status and your Rep update text. */
function onDealEdit(e) {
  const sh = e.range.getSheet();
  if (sh.getName() !== SHEET_NAME || e.range.getRow() < 2) return;
  const h = headers_(sh);
  const watch = [h.indexOf('Status') + 1, h.indexOf('Rep update') + 1];
  const c1 = e.range.getColumn(), c2 = c1 + e.range.getNumColumns() - 1;
  if (!watch.some(c => c >= c1 && c <= c2)) return;
  const su = h.indexOf('Status updated') + 1; if (!su) return;
  sh.getRange(e.range.getRow(), su, e.range.getNumRows(), 1).setValue(new Date());
}

/**
 * The live script also had a one-time seedCrewDeals() that loaded deals received by
 * email before the form existed. It is left out of this public repo because it holds
 * borrower details. Deal data lives only in the private CRM Sheet.
 */
