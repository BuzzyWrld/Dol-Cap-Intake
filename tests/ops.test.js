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

console.log(n + ' passed');
