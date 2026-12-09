/**
 * DOL Deal Desk CRM — backend for intake.dolcapsolutions.com
 * Bound to the "DOL Deal Desk CRM" Google Sheet.
 *
 * Setup (once): run setup(), then
 * Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone.
 * Put the web app URL in CONFIG.endpoint in index.html.
 */

const NOTIFY_TO = 'contact@dolcapsolutions.com,ryan@aurelianlabs.ai';
const SHEET_NAME = 'Deals';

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
  ['Units', 'units', 55], ['Revenue', 'annual_revenue', 100], ['Yrs in biz', 'time_in_business', 70], ['Industry', 'industry', 110]
];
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

function toRow_(d) {
  const c = d.calculated || {};
  return COLUMNS.map(([, key]) => {
    let v = key in c ? c[key] : d[key];
    if (v === undefined || v === null) return '';
    if (Array.isArray(v)) return v.join(', ');
    if (LABELS[key] && LABELS[key][v]) return LABELS[key][v];
    if (key === 'received' || key === 'close_date') { const dt = new Date(String(v).length === 10 ? v + 'T12:00:00' : v); return isNaN(dt) ? v : dt; }
    return v;
  });
}

/** Run once: headers, formats, status dropdown, colors, filter. */
function setup() {
  const sh = sheet_();
  sh.clear();
  const n = COLUMNS.length;
  sh.getRange(1, 1, 1, n).setValues([COLUMNS.map(c => c[0])])
    .setFontWeight('bold').setFontColor('#E8CD86').setBackground('#121215').setVerticalAlignment('middle');
  sh.setFrozenRows(1); sh.setFrozenColumns(3); sh.setRowHeight(1, 34);
  COLUMNS.forEach(([, , w], i) => sh.setColumnWidth(i + 1, w));
  const col = key => COLUMNS.findIndex(c => c[1] === key) + 1;
  const rows = sh.getMaxRows() - 1;
  MONEY.forEach(k => sh.getRange(2, col(k), rows).setNumberFormat('$#,##0'));
  PCT.forEach(k => sh.getRange(2, col(k), rows).setNumberFormat('0.0%'));
  sh.getRange(2, col('dscr'), rows).setNumberFormat('0.00"x"');
  ['received', 'close_date'].forEach(k => sh.getRange(2, col(k), rows).setNumberFormat('mmm d, yyyy'));
  sh.getRange(2, col('notes'), rows).setWrap(true);
  sh.getRange(2, col('next_step'), rows).setWrap(true);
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

/** Intake form posts here. */
function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const p = JSON.parse(e.postData.contents || '{}');
    if (p.website) return json_({ok: true}); // honeypot: bots fill it, people never see it
    const d = p.deal;
    if (!d || !d.loan_type || !d.loan_amount || !d.iso_email) return json_({ok: false, error: 'missing required fields'});
    d.received = d.submitted_at || new Date().toISOString();
    d.status = 'New'; d.source = 'Intake form';
    const sh = sheet_();
    sh.appendRow(toRow_(d));
    const row = sh.getLastRow();
    try {
      MailApp.sendEmail({to: NOTIFY_TO, replyTo: d.iso_email, subject: p.subject || ('New deal ' + d.deal_id),
        body: (p.deal_sheet || JSON.stringify(d, null, 2)) + '\n\nCRM row ' + row + ': ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()});
    } catch (mailErr) { console.error(mailErr); }
    return json_({ok: true, deal_id: d.deal_id, row: row});
  } catch (err) {
    console.error(err);
    return json_({ok: false, error: String(err)});
  } finally { lock.releaseLock(); }
}

function doGet() { return json_({ok: true, service: 'DOL Deal Desk CRM'}); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/**
 * The live script also had a one-time seedCrewDeals() that loaded deals received by
 * email before the form existed. It is left out of this public repo because it holds
 * borrower details. Deal data lives only in the private CRM Sheet.
 */
