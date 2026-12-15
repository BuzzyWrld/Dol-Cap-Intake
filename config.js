// The ONE place the site stores the backend (Google Apps Script web app) URL.
// index.html (deal form), portal.html (ISO portal) and admin.html (master portal) all read it.
// After moving the backend to a new deployment, change this line only (see docs/MIGRATE-TO-DOL.md).
window.DOL_ENDPOINT = 'https://script.google.com/macros/s/AKfycbzJNh-3RLbzQEVmlVg15etLDqdBzdFNt2Py1hKWqd_SwmpZIS3tNZGjM-UpbXbbYOrY/exec';

// Source tags: add ?src=<tag> to any intake, portal or home-loan link you hand out (for example ?src=leo-meta).
// A kind can ride along: ?src=connector&type=partner or ?src=connector,type=partner. utm_source works too.
// The tag is kept on this device for 60 days and sent with each deal and signup, so the CRM can score every source.
window.DOL_SRC = (() => {
  const clean = v => String(v || '').toLowerCase().trim().replace(/[^a-z0-9._\/-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const read = q => {
    const raw = q.get('src') || q.get('utm_source'); if (!raw) return '';
    const parts = raw.split(','); let type = q.get('type') || '';
    parts.slice(1).forEach(x => { const m = /^\s*type\s*=\s*(.*)$/i.exec(x); if (m) type = type || m[1]; });
    const tag = clean(parts[0]), kind = clean(type);
    return tag ? (kind ? tag + ':' + kind : tag) : '';
  };
  let tag = '';
  try { tag = read(new URLSearchParams(location.search)) || read(new URLSearchParams(location.hash.slice(1))); } catch (_) {}
  try {
    if (tag) localStorage.setItem('dol_src', JSON.stringify({tag: tag, ts: Date.now()}));
    else { const s = JSON.parse(localStorage.getItem('dol_src') || 'null'); if (s && s.tag && Date.now() - s.ts < 60 * 864e5) tag = s.tag; }
  } catch (_) {}
  return tag;
})();
