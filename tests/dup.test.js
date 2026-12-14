// Duplicate-check test. Run: node tests/dup.test.js
// Loads apps-script/Code.gs in a sandbox and calls dupMatch_ / dupOf_ directly (no Google services needed).
// The repo is public, so the committed pairs below are look-alikes of the real CRM pairs (same formatting
// differences, made-up streets). To run the real pairs, put them in tests/dup.fixtures.local.json (gitignored):
// [{"a": {"Deal ID": "...", "Address": "...", "City": "...", "Borrower": "...", "Loan amount": 0, "Status": "New"},
//   "b": {...same shape...}, "expect": "<Deal ID of a, or empty for no match>"}]
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ctx = {console, Date, JSON, Math, String, Number, Object, Array, isNaN, parseInt, parseFloat, RegExp};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), ctx);

const row = (id, address, city, borrower, amount, status) => ({'Deal ID': id, 'Address': address, 'City': city, 'Borrower': borrower, 'Loan amount': amount, 'Status': status || 'New'});
let cases = [
  // Same shape as VSLR vs ALB1: borrower written two ways, amounts differ.
  {a: row('DOL-TEST-ALB1', '12 Example Blvd', 'Sampletown', 'Acme Bridge Investments', 250000),
   b: row('DOL-TEST-VSLR', '12 Example Boulevard, Sampletown, NY 12000', 'Sampletown', 'Jane Doe (Acme Bridge Investments)', 260000), expect: 'DOL-TEST-ALB1'},
  // Same shape as GM3U vs ALB2: "St" vs "Street", different amount.
  {a: row('DOL-TEST-ALB2', '8 Sample St', 'Testville', 'Acme Bridge Investments', 120000),
   b: row('DOL-TEST-GM3U', '8 Sample Street', 'Testville', 'Jane Doe', 130000), expect: 'DOL-TEST-ALB2'},
  // Same shape as VQSG vs BUF: "W" vs "West", suite number, punctuation.
  {a: row('DOL-TEST-BUF', '219 W Example Street', 'Mocksburg', 'Some Corp', 150000),
   b: row('DOL-TEST-VQSG', '219 West Example St., Suite 2', 'mocksburg', 'Some Corp', 150000), expect: 'DOL-TEST-BUF'},
  // Same shape as ATL vs SMVL: two different properties must never match.
  {a: row('DOL-TEST-SMVL', '410 Quiet Hill Drive', 'Cityone', 'Person A', 245000),
   b: row('DOL-TEST-ATL', '1785 Maple Dr SW', 'Citytwo', 'Person B', 270000), expect: ''},
  // Same street address in a different city is not a duplicate.
  {a: row('DOL-TEST-C1', '5 Main St', 'Albany', 'X', 1), b: row('DOL-TEST-C2', '5 Main Street', 'Buffalo', 'X', 1), expect: ''},
  // Withdrawn and Dead rows are never matched.
  {a: row('DOL-TEST-W', '7 Oak Ave', 'Troy', 'X', 1, 'Withdrawn'), b: row('DOL-TEST-W2', '7 Oak Avenue', 'Troy', 'X', 1), expect: ''},
  // No street number (portfolio rows) never matches.
  {a: row('DOL-TEST-P1', 'Portfolio: several CA assets', '', 'X', 1), b: row('DOL-TEST-P2', 'Portfolio: several CA assets', '', 'X', 1), expect: ''}
];
const local = path.join(__dirname, 'dup.fixtures.local.json');
let source = 'committed look-alike pairs';
if (fs.existsSync(local)) { cases = cases.concat(JSON.parse(fs.readFileSync(local, 'utf8'))); source += ' + local real pairs'; }

let fail = 0;
cases.forEach(c => {
  const m = ctx.dupMatch_(c.b['Address'], c.b['City'], c.b['Borrower'], c.b['Loan amount'], [c.a]);
  const got = m ? m.id : '';
  const ok = got === c.expect;
  if (!ok) fail++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + c.b['Deal ID'] + ' -> ' + (got || 'no match') + (m ? '  (' + m.why + ')' : '') + (ok ? '' : '  expected ' + (c.expect || 'no match')));
});
// dupOf_ (used when the form submits) writes "<id> (<reason>)".
const viaForm = ctx.dupOf_({property_address: '8 Sample Street', property_city: 'Testville', borrower_name: 'Acme Bridge', loan_amount: 125000}, [cases[1].a]);
assert(/^DOL-TEST-ALB2 \(same address and city/.test(viaForm), viaForm);
console.log('PASS  dupOf_ -> ' + viaForm);
console.log(fail ? fail + ' FAILED (' + source + ')' : 'ALL DUP TESTS PASSED (' + source + ', ' + (cases.length + 1) + ' checks)');
process.exit(fail ? 1 : 0);
