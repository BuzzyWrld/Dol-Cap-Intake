// Deal ops tests (source tags, waiting-on sweep, approval digest, triage). Run: node tests/ops.test.js
// Uses tests/gas-mock.js: an in-memory Sheet, cache, Gmail and triggers. No Google account needed.
const assert = require('assert'), {load} = require('./gas-mock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const deal = (extra) => Object.assign({loan_type: 'bridge', loan_amount: 500000, value: 800000, iso_name: 'Pat Partner', iso_email: 'pat@example.com',
  borrower_name: 'Oak Holdings LLC', property_address: '12 Example St', property_city: 'Troy', property_state: 'NY', occupancy: 'investment'}, extra || {});

/* ---------- source tags ---------- */
t('cleanSrc_ normalizes tags and kinds', () => {
  const {ctx} = load({quiet: true});
  assert.strictEqual(ctx.cleanSrc_('Leo-Meta'), 'leo-meta');
  assert.strictEqual(ctx.cleanSrc_('connector,type=partner'), 'connector:partner');
  assert.strictEqual(ctx.cleanSrc_('src=Connector, type=Deal'), 'connector:deal');
  assert.strictEqual(ctx.cleanSrc_('connector', 'lender'), 'connector:lender');
  assert.strictEqual(ctx.cleanSrc_('connector:capital'), 'connector:capital');
  assert.strictEqual(ctx.cleanSrc_('=HYPERLINK("x")'), 'hyperlink-x');
  assert.strictEqual(ctx.cleanSrc_(''), '');
  assert.strictEqual(ctx.cleanSrc_('seo_fix_flip'), 'seo_fix_flip'); // marketing pages (PR 21) send deal.src like this
  assert.strictEqual(ctx.cleanSrc_(null), '');
  assert.ok(ctx.cleanSrc_('a'.repeat(200)).length <= 40);
});
t('submit saves the source tag; untagged deals stay blank', () => {
  const g = load({quiet: true});
  g.ctx.submit_({src: 'lender-decline', deal: deal()}); g.fresh();
  g.ctx.submit_({deal: deal({src: 'connector', src_type: 'deal', property_address: '9 Other Rd'})}); g.fresh();
  g.ctx.submit_({deal: deal({property_address: '1 Third Ave'})}); g.fresh();
  const rows = g.ss.rows('Deals');
  assert.deepStrictEqual(rows.map(r => r['Source tag']), ['lender-decline', 'connector:deal', '']);
  assert.strictEqual(rows[0]['Source'], 'Intake form'); // the channel column is unchanged
});
t('home-loan and signup carry the tag', () => {
  const g = load({quiet: true});
  g.ctx.submit_({form: 'home_loan', src: 'ccm-flyer', deal: deal({loan_type: 'residential', iso_email: 'b@example.com'})}); g.fresh();
  assert.strictEqual(g.ss.rows('Deals')[0]['Source tag'], 'ccm-flyer');
  g.ctx.signup_({name: 'New Partner', email: 'np@example.com', src: 'boardy', src_type: 'partner'});
  assert.strictEqual(g.ss.rows('Reps')[0]['Source tag'], 'boardy:partner');
});
t('Sources tab scores deals, stages, fees and recruited partners', () => {
  const g = load({quiet: true});
  g.ctx.submit_({src: 'leo-meta', deal: deal()}); g.fresh();
  g.ctx.submit_({src: 'leo-meta', deal: deal({property_address: '2 B St'})}); g.fresh();
  g.ctx.submit_({deal: deal({property_address: '3 C St'})}); g.fresh();
  g.ctx.submit_({src: 'x', deal: deal({iso_email: 'me+doltest@example.com', property_address: '4 D St'})}); g.fresh(); // test row: left out
  const d = g.ss.tab('Deals'), h = d[0];
  d[1][h.indexOf('Status')] = 'Term sheet'; d[2][h.indexOf('Status')] = 'Dead'; d[1][h.indexOf('Fee collected (client)')] = 7500;
  g.ctx.signup_({name: 'Recruit One', email: 'r1@example.com', src: 'boardy:partner'}); g.fresh();
  const reps = g.ss.tab('Reps'), rh = reps[0]; reps[1][rh.indexOf('Status')] = 'Active';
  d[3][h.indexOf('Rep ID')] = reps[1][rh.indexOf('Rep ID')]; // the untagged deal came from the recruited partner
  g.fresh(); g.ctx.scoreSources_();
  const s = {}; g.ss.rows('Sources').forEach(r => { s[r['Source tag']] = r; });
  assert.strictEqual(s['leo-meta']['Deals'], 2); assert.strictEqual(s['leo-meta']['Terms issued'], 1);
  assert.strictEqual(s['leo-meta']['Dead or withdrawn'], 1); assert.strictEqual(s['leo-meta']['Fees collected'], 7500);
  assert.strictEqual(s['(none) Intake form']['Deals'], 1);
  assert.strictEqual(s['boardy:partner']['Partners signed up'], 1); assert.strictEqual(s['boardy:partner']['Partners active'], 1);
  assert.strictEqual(s['boardy:partner']['Deals from those partners'], 1);
  assert.ok(!s['x'], 'test rows are not scored');
  g.fresh(); g.ctx.scoreSources_(); // re-run rewrites, never appends
  assert.strictEqual(g.ss.rows('Sources').filter(r => r['Source tag']).length, Object.keys(s).length);
});

/* ---------- waiting on + sweep ---------- */
const ET = s => new Date(s + '-05:00'); // December: New York is UTC-5
t('bizHours_ counts weekdays inside 9 to 18 New York time, skips weekends and holidays', () => {
  const {ctx} = load({quiet: true}); const S = {business_hours: '9-18', holidays: '2026-12-25'};
  assert.strictEqual(ctx.bizHours_(ET('2026-12-14T17:00:00'), ET('2026-12-15T11:00:00'), S), 3); // Mon 5pm to Tue 11am
  assert.strictEqual(ctx.bizHours_(ET('2026-12-18T17:00:00'), ET('2026-12-21T10:00:00'), S), 2); // Fri 5pm to Mon 10am
  assert.strictEqual(ctx.bizHours_(ET('2026-12-24T17:00:00'), ET('2026-12-28T10:00:00'), S), 2); // Christmas Friday skipped
  assert.strictEqual(ctx.bizHours_(ET('2026-12-15T20:00:00'), ET('2026-12-16T08:00:00'), S), 0); // overnight
});
const sweepSetup = () => {
  const g = load({quiet: true, now: ET('2026-12-14T10:00:00').toISOString()});
  g.ctx.submit_({deal: deal()}); g.fresh();                                        // row 2: new, waits on DOL
  g.ctx.submit_({deal: deal({property_address: '2 B St', iso_name: 'Leo King', iso_email: 'leo@example.com'})}); g.fresh(); // row 3
  g.ctx.submit_({deal: deal({property_address: '3 C St'})}); g.fresh();            // row 4
  g.ctx.submit_({deal: deal({property_address: '4 D St'})}); g.fresh();            // row 5
  g.ctx.submit_({deal: deal({property_address: '5 E St', occupancy: 'owner_occupied'})}); g.fresh(); // row 6: CCM, never swept
  const d = g.ss.tab('Deals'), h = d[0], set = (row, k, v) => { d[row - 1][h.indexOf(k)] = v; };
  set(3, 'Status', 'Need docs'); set(3, 'Waiting on', 'Client'); set(3, 'Needs', 'Bank statements; Purchase contract');
  set(4, 'Status', 'Out to lenders'); set(4, 'Waiting on', 'Lender');
  set(5, 'Status', 'Reviewing'); set(5, 'Waiting on', '');
  g.mail.length = 0; // deal alerts and receipts from the setup submits
  return {g, d, h, set};
};
t('sweep flags DOL over 4 business hours once, drafts 48h chases, never sends to outside parties', () => {
  const {g, d, h} = sweepSetup();
  const flag = row => d[row - 1][h.indexOf('Ops flag')];
  assert.strictEqual(d[1][h.indexOf('Waiting on')], 'DOL'); assert.ok(d[1][h.indexOf('Waiting since')] instanceof Date);
  assert.strictEqual(d[5][h.indexOf('Waiting on')], '', 'CCM rows are not put on the DOL clock');
  g.setNow(ET('2026-12-14T13:00:00')); g.fresh(); let o = g.ctx.opsSweep();
  assert.strictEqual(o.overdue.length, 0); assert.strictEqual(flag(5), 'Set Waiting on'); assert.strictEqual(g.mail.length, 0);
  g.setNow(ET('2026-12-14T15:00:00')); g.fresh(); o = g.ctx.opsSweep();
  assert.strictEqual(o.newlyOverdue.length, 1); assert.ok(/^DOL overdue: 5 business hours/.test(flag(2)));
  assert.strictEqual(g.mail.length, 1); assert.ok(/Waiting on DOL: 1 deal over 4/.test(g.mail[0].subject));
  assert.ok(!/@example\.com/.test(g.mail[0].to), 'overdue alert goes to principals only');
  g.setNow(ET('2026-12-14T16:00:00')); g.fresh(); g.ctx.opsSweep();
  assert.strictEqual(g.mail.length, 1, 'one alert per wait, not every hour');
  assert.strictEqual(g.drafts.length, 0, 'no chase before 48 hours');
  g.setNow(ET('2026-12-16T10:30:00')); g.fresh(); o = g.ctx.opsSweep();
  assert.strictEqual(g.drafts.length, 1); assert.strictEqual(g.drafts[0].to, 'leo@example.com');
  assert.ok(/still waiting on the borrower for:\n- Bank statements\n- Purchase contract/.test(g.drafts[0].body));
  assert.ok(/Hi Leo,/.test(g.drafts[0].body) && /Google Meet/.test(g.drafts[0].body) && /our lending partners/.test(g.drafts[0].body));
  assert.ok(!/[–—]/.test(g.drafts[0].body + g.drafts[0].subject), 'no em or en dashes');
  assert.ok(!/Lender|lender name/.test(g.drafts[0].body.replace('our lending partners', '')));
  assert.strictEqual(flag(4), 'Chase due: add a Chase to email');
  assert.strictEqual(g.mail.length, 1, 'chases are drafts, never sent');
  assert.strictEqual(g.ss.rows('Chases')[0]['Status'], 'Drafted');
  g.setNow(ET('2026-12-16T11:30:00')); g.fresh(); g.ctx.opsSweep();
  assert.strictEqual(g.drafts.length, 1, 'no second draft while one waits for approval');
  g.drafts[0].gone = true; g.setNow(ET('2026-12-16T12:30:00')); g.fresh(); g.ctx.opsSweep();
  assert.strictEqual(g.ss.rows('Chases')[0]['Status'], 'Sent or deleted'); assert.strictEqual(g.drafts.length, 1, 'next chase waits 48h from the last one');
  g.setNow(ET('2026-12-18T11:00:00')); g.fresh(); g.ctx.opsSweep();
  assert.strictEqual(g.drafts.length, 2);
});
t('lender chase uses Chase to and keeps borrower contact out', () => {
  const {g, d, h, set} = sweepSetup();
  set(4, 'Chase to', 'desk@lender.example');
  g.setNow(ET('2026-12-16T11:00:00')); g.fresh(); g.ctx.opsSweep();
  const m = g.drafts.filter(x => x.to === 'desk@lender.example')[0];
  assert.ok(m && /Where does it stand on your side/.test(m.body));
  assert.ok(!/pat@example\.com/.test(m.body));
});
t('changing Waiting on restarts the clock (Sheet edit and master portal)', () => {
  const {g, d, h} = sweepSetup();
  g.setNow(ET('2026-12-14T15:00:00')); g.fresh(); g.ctx.opsSweep();
  const sh = g.ss.getSheetByName('Deals'), c = h.indexOf('Waiting on') + 1;
  d[1][c - 1] = 'Client';
  g.fresh(); g.ctx.onDealEdit_({range: sh.getRange(2, c), value: 'Client', oldValue: ''}, sh);
  assert.strictEqual(+d[1][h.indexOf('Waiting since')], +ET('2026-12-14T15:00:00')); assert.strictEqual(d[1][h.indexOf('Ops flag')], '');
  g.fresh(); const r = g.ctx.adminUpdateDeal_('ryan@x', {deal_id: d[2][0], fields: {waiting_on: 'dol'}});
  assert.ok(r.ok); assert.strictEqual(d[2][h.indexOf('Waiting on')], 'DOL');
  g.fresh(); assert.strictEqual(g.ctx.adminUpdateDeal_('ryan@x', {deal_id: d[2][0], fields: {waiting_on: 'Bank'}}).error, 'bad_waiting_on');
  g.fresh(); assert.strictEqual(g.ctx.adminUpdateDeal_('ryan@x', {deal_id: d[2][0], fields: {chase_to: 'not an email'}}).error, 'bad_email');
});
t('sweep trigger installs itself once', () => {
  const g = load({quiet: true});
  g.ctx.ensureOpsTriggers_(); g.ctx.ensureOpsTriggers_();
  assert.strictEqual(g.triggers.filter(x => x.fn === 'opsSweep').length, 1);
});

/* ---------- approval digest ---------- */
t('digest groups the queue by approval tier and goes to principals only', () => {
  const {g, d, h} = sweepSetup();
  g.ss.insertSheet('Claims'); g.ss.tab('Claims').push(['Time', 'Claim ID', 'Rep ID', 'Partner', 'Type', 'Deal ID', 'Detail', 'Evidence', 'Status', 'DOL note', 'Applied'],
    [new Date(), 'C1', 'R001', 'Leo King', 'Deal', 'DOL-X', 'my deal', '', 'Pending', '', '']);
  g.ss.insertSheet('Payouts'); g.ss.tab('Payouts').push(['Payout ID', 'Rep ID', 'Partner', 'Deal ID', 'Amount', 'Status', 'Admin note'], ['P1', 'R001', 'Leo King', 'DOL-Y', 1500, 'Payable', 'Payout requested Dec 14']);
  g.setNow(ET('2026-12-16T11:00:00')); g.fresh(); // trigger is set for 8am; a late run still works
  const r = g.ctx.approvalDigest();
  assert.ok(r && r.sent); const m = g.mail[g.mail.length - 1];
  assert.ok(!/@example\.com|lender\.example/.test(m.to), 'principals only');
  assert.ok(/^DOL approval queue, Wed Dec 16: \d+ items$/.test(m.subject), m.subject);
  const order = ['OVER THE DOL LIMIT', 'ROUTINE', 'JUDGMENT, one by one: attribution claims', 'JUDGMENT, one by one: open deals with no Waiting on', 'COMMITMENT'];
  order.forEach((x, i) => { assert.ok(m.body.indexOf(x) >= 0, x); if (i) assert.ok(m.body.indexOf(x) > m.body.indexOf(order[i - 1]), x + ' order'); });
  assert.ok(/Leo King \$1,500 on DOL-Y \(requested\)/.test(m.body));
  assert.ok(/to leo@example\.com \(waiting on Client\)/.test(m.body));
  assert.ok(!/[–—]/.test(m.body + m.subject), 'no em or en dashes');
  g.fresh(); assert.strictEqual(g.ctx.approvalDigest(), null, 'one a day');
});
t('digest skips weekends, holidays and empty mornings', () => {
  const g = load({quiet: true, now: ET('2026-12-19T08:00:00').toISOString()}); // Saturday
  assert.strictEqual(g.ctx.approvalDigest(), null);
  g.setNow(ET('2026-12-25T08:00:00')); g.fresh(); assert.strictEqual(g.ctx.approvalDigest(), null); // Christmas
  g.setNow(ET('2026-12-21T08:00:00')); g.fresh(); const r = g.ctx.approvalDigest();
  assert.ok(r && !r.sent); assert.strictEqual(g.mail.length, 0);
  g.ctx.ensureOpsTriggers_(); assert.strictEqual(g.triggers.filter(x => x.fn === 'approvalDigest').length, 1);
});

/* ---------- triage ---------- */
t('triage flags entity, title and repeat address on submit, and never blocks', () => {
  const g = load({quiet: true, now: ET('2026-12-14T10:00:00').toISOString()});
  g.ctx.submit_({deal: deal({purpose: 'refinance', property_address: '7 Oak Avenue'})}); g.fresh();
  const d = g.ss.tab('Deals'), h = d[0]; d[1][h.indexOf('Status')] = 'Dead';
  g.setNow(ET('2026-12-15T10:00:00'));
  const r = g.ctx.submit_({deal: deal({purpose: 'refinance', property_address: '7 Oak Ave', borrower_name: 'Jane Roe (Maple Street LLC)'})}); g.fresh();
  assert.ok(r.ok);
  const row = g.ss.rows('Deals')[1], flags = String(row['Triage flags']).split('\n');
  assert.strictEqual(row['Status'], 'New', 'flags never block');
  assert.ok(/^Entity: check Maple Street LLC is in good standing: https:\/\/opencorporates\.com\/companies\?q=Maple%20Street%20LLC&jurisdiction_code=us_ny$/.test(flags[0]), flags[0]);
  assert.ok(/^Refi: confirm Jane Roe \(Maple Street LLC\) is on title/.test(flags[1]), flags[1]);
  assert.ok(/^Repeat address: seen on DOL-\d{6}-\w{4} \(Dead, Dec 2026, different borrower\)\.$/.test(flags[2]), flags[2]);
  assert.ok(/Triage \(flags only, not blocked\):\n- Entity: check Maple Street LLC/.test(g.mail.filter(m => /New deal/.test(m.subject))[1].body));
  assert.ok(!row['Possible duplicate'], 'dead rows are not duplicates, but they are repeat addresses');
});
t('title / contract name clears or raises the title flag on edit', () => {
  const g = load({quiet: true});
  g.ctx.submit_({deal: deal({purpose: 'purchase'})}); g.fresh();
  const d = g.ss.tab('Deals'), h = d[0], sh = g.ss.getSheetByName('Deals'), c = h.indexOf('Title / contract name') + 1;
  assert.ok(/Purchase: confirm Oak Holdings LLC is the buyer/.test(d[1][h.indexOf('Triage flags')]));
  d[1][c - 1] = 'OAK HOLDINGS, L.L.C.'; g.fresh(); g.ctx.onDealEdit_({range: sh.getRange(2, c), value: 'x'}, sh);
  assert.ok(!/Purchase:|mismatch/.test(d[1][h.indexOf('Triage flags')]), 'same entity written differently matches');
  g.fresh(); g.ctx.adminUpdateDeal_('ryan@x', {deal_id: d[1][0], fields: {title_name: 'Birch Partners LP'}});
  assert.ok(/Title mismatch: borrower "Oak Holdings LLC" vs title or contract "Birch Partners LP"/.test(d[1][h.indexOf('Triage flags')]));
});
t('OpenCorporates lookup runs only with a token and reads inactive status', () => {
  const g = load({quiet: true, props: {OPENCORPORATES_API_TOKEN: 'tok'}, fetch: () => ({code: 200, body: JSON.stringify({results: {companies: [{company: {name: 'OAK HOLDINGS LLC', jurisdiction_code: 'us_ny', current_status: 'Inactive - Dissolution by Proclamation', inactive: true}}]}})})});
  g.ctx.submit_({deal: deal()}); g.fresh();
  assert.strictEqual(g.fetches.length, 1); assert.ok(/api_token=tok/.test(g.fetches[0].url));
  assert.ok(/^Entity: Oak Holdings LLC shows Inactive - Dissolution by Proclamation in NY\. Not in good standing/.test(g.ss.rows('Deals')[0]['Triage flags']));
  const g2 = load({quiet: true}); g2.ctx.submit_({deal: deal()});
  assert.strictEqual(g2.fetches.length, 0, 'no token, no outside call');
});
t('business capital, MCA and home loans skip triage; digest lists flagged new deals', () => {
  const g = load({quiet: true, now: ET('2026-12-15T10:00:00').toISOString()});
  g.ctx.submit_({deal: deal({loan_type: 'mca'})}); g.fresh();
  assert.strictEqual(g.ss.rows('Deals')[0]['Triage flags'], '');
  g.ctx.submit_({deal: deal({property_address: '9 Elm St', purpose: 'refinance'})}); g.fresh();
  g.setNow(ET('2026-12-15T11:00:00')); g.fresh(); g.ctx.approvalDigest();
  const m = g.mail[g.mail.length - 1];
  assert.ok(/triage flags on new deals \(1\)\n- DOL-\S+ Bridge, Troy, \$500K: Entity: check Oak Holdings LLC is in good standing; Refi: confirm/.test(m.body), m.body);
});

console.log(n + ' passed');
