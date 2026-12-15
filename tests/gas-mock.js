// In-memory stand-ins for the Google Apps Script services Code.gs uses, so the backend can run in Node.
// Usage: const {load} = require('./gas-mock'); const g = load({now: '2026-12-15T14:00:00Z'}); g.ctx.submit_({...});
// g.ss.tab('Deals') is the 2D array behind a tab; g.mail / g.drafts / g.triggers / g.fetches record side effects.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

function load(opts) {
  opts = opts || {};
  const mail = [], drafts = [], triggers = [], fetches = [];
  let clock = opts.now ? new Date(opts.now).getTime() : Date.now();
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(clock); }
    static now() { return clock; }
  }
  const tabs = {};
  const chain = new Proxy({}, {get: (t, k) => k === 'build' ? () => ({}) : () => chain});
  function makeSheet(name) {
    const data = tabs[name] = tabs[name] || [];
    const width = () => data.reduce((m, r) => Math.max(m, r.length), 0);
    const pad = (r, c) => { while (data.length < r) data.push([]); data.forEach(row => { while (row.length < c) row.push(''); }); };
    const range = (r, c, nr, nc) => {
      nr = nr || 1; nc = nc || 1;
      const rg = {
        getValues: () => Array.from({length: nr}, (_, i) => Array.from({length: nc}, (_, j) => { const row = data[r - 1 + i] || []; const x = row[c - 1 + j]; return x === undefined ? '' : x; })),
        getValue: () => rg.getValues()[0][0],
        setValues: v => { pad(r + nr - 1, c + nc - 1); v.forEach((row, i) => row.forEach((x, j) => { data[r - 1 + i][c - 1 + j] = x; })); return rg; },
        setValue: v => { pad(r + nr - 1, c + nc - 1); for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) data[r - 1 + i][c - 1 + j] = v; return rg; },
        clearContent: () => rg.setValue(''),
        getRow: () => r, getColumn: () => c, getNumRows: () => nr, getNumColumns: () => nc,
        getSheet: () => sh, protect: () => chain, setDataValidation: () => rg, getDataValidation: () => null
      };
      ['setFontWeight', 'setFontColor', 'setBackground', 'setNumberFormat', 'setWrap'].forEach(k => { rg[k] = () => rg; });
      return rg;
    };
    const sh = {
      getName: () => name,
      getLastRow: () => { let n = data.length; while (n && data[n - 1].every(x => x === '' || x == null)) n--; return n; },
      getLastColumn: () => width(),
      getMaxRows: () => Math.max(1000, data.length), getMaxColumns: () => Math.max(26, width()),
      getRange: (r, c, nr, nc) => range(r, c, nr, nc),
      getDataRange: () => range(1, 1, Math.max(data.length, 1), Math.max(width(), 1)),
      appendRow: row => { const n = sh.getLastRow(); data.splice(n, data.length - n); data.push(row.slice()); return sh; },
      setFrozenRows: () => sh, hideColumns: () => sh, setColumnWidth: () => sh, clear: () => { data.length = 0; return sh; },
      getProtections: () => [], activate: () => sh
    };
    return sh;
  }
  const sheetObjs = {};
  const ss = {
    getSheetByName: n => tabs[n] ? (sheetObjs[n] = sheetObjs[n] || makeSheet(n)) : null,
    insertSheet: n => { tabs[n] = tabs[n] || []; return (sheetObjs[n] = makeSheet(n)); },
    getSheets: () => Object.keys(tabs).map(n => ss.getSheetByName(n)),
    getUrl: () => 'https://docs.google.com/spreadsheets/d/TEST',
    tab: n => tabs[n],
    rows: n => { const t = tabs[n] || []; if (!t.length) return []; const h = t[0]; return t.slice(1).map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; }); }
  };
  ss.insertSheet('Deals');
  const store = {};
  const cache = {
    get: k => (k in store ? store[k] : null), put: (k, v) => { store[k] = String(v); },
    putAll: o => Object.assign(store, o), getAll: ks => { const o = {}; ks.forEach(k => { if (k in store) o[k] = store[k]; }); return o; },
    remove: k => { delete store[k]; }, removeAll: ks => ks.forEach(k => delete store[k])
  };
  const props = Object.assign({}, opts.props || {});
  const tzParts = (d, tz) => {
    const f = new Intl.DateTimeFormat('en-US', {timeZone: tz || 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23'});
    const o = {}; f.formatToParts(new RealDate(d.getTime())).forEach(p => { o[p.type] = p.value; }); return o;
  };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW = {Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7};
  const Utilities = {
    formatDate: (d, tz, pat) => {
      const p = tzParts(d, tz);
      const tok = {yyyy: p.year, yy: p.year.slice(2), MMM: MON[+p.month - 1], MM: p.month, dd: p.day, d: String(+p.day), HH: p.hour, H: String(+p.hour), mm: p.minute, ss: p.second, u: String(DOW[p.weekday]), EEE: p.weekday};
      return pat.replace(/'([^']*)'|yyyy|yy|MMM|MM|dd|d|HH|H|mm|ss|u|EEE/g, (m, lit) => lit !== undefined ? lit : tok[m]);
    },
    computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(String(s)).digest()).map(b => b > 127 ? b - 256 : b),
    getUuid: () => crypto.randomUUID(), DigestAlgorithm: {SHA_256: 'sha256'}, Charset: {UTF_8: 'utf8'}, sleep: () => {}
  };
  const lock = {tryLock: () => true, releaseLock: () => {}, hasLock: () => false};
  const ctx = {
    console: opts.quiet ? {log() {}, error() {}, warn() {}} : console, Date: FakeDate, JSON, Math, String, Number, Object, Array, isNaN, parseInt, parseFloat, RegExp, encodeURIComponent, Error,
    SpreadsheetApp: {getActiveSpreadsheet: () => ss, newDataValidation: () => chain, ProtectionType: {RANGE: 'RANGE'}, getUi: () => ({alert: () => {}, ButtonSet: {}, Button: {}})},
    CacheService: {getScriptCache: () => cache},
    LockService: {getScriptLock: () => lock},
    PropertiesService: {getScriptProperties: () => ({getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props)})},
    Utilities, Session: {getScriptTimeZone: () => 'America/New_York'},
    MailApp: {sendEmail: m => mail.push(m)},
    GmailApp: {
      getAliases: () => opts.aliases || [], sendEmail: (to, subject, body, o) => mail.push(Object.assign({to, subject, body}, o)),
      createDraft: (to, subject, body, o) => { const id = 'r' + (drafts.length + 1); drafts.push(Object.assign({id, to, subject, body}, o)); return {getId: () => id}; },
      getDrafts: () => drafts.filter(x => !x.gone).map(x => ({getId: () => x.id}))
    },
    UrlFetchApp: {fetch: (url, o) => { fetches.push({url, o}); const r = opts.fetch ? opts.fetch(url, o) : {code: 404, body: '{}'}; return {getResponseCode: () => r.code, getContentText: () => r.body}; }},
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); },
      newTrigger: fn => { const t = {fn, getHandlerFunction: () => fn}; const b = new Proxy({}, {get: (o, k) => k === 'create' ? () => { triggers.push(t); return t; } : (...a) => { t[k] = a; return b; }}); return b; }
    },
    ContentService: {createTextOutput: s => ({s, setMimeType() { return this; }}), MimeType: {JSON: 'json'}},
    HtmlService: {createHtmlOutput: () => chain}
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), ctx);
  return {ctx, ss, mail, drafts, triggers, fetches, props, cache: store,
    setNow: t => { clock = new RealDate(t).getTime(); }, fresh: () => vm.runInContext('resetRequest_()', ctx)};
}
module.exports = {load};
