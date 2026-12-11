/* e-planner — lebar kolom semua tabel bisa digeser (tarik garis di tepi kanan judul kolom).
   Klik ganda garis = kembali ke lebar otomatis. Lebar diingat per menu & tabel di browser ini. */
(function () {
  'use strict';
  const st = document.createElement('style');
  st.textContent = `.cr-h{position:absolute;top:0;right:-4px;width:9px;height:100%;cursor:col-resize;z-index:3;touch-action:none}
  .cr-h::after{content:'';position:absolute;top:22%;bottom:22%;left:4px;width:2px;border-radius:2px;background:transparent;transition:background .12s}
  th:hover>.cr-h::after{background:rgba(0,0,0,.14)}.cr-h:hover::after,.cr-h.on::after{background:var(--primary,#0073EA)!important}
  table.cr-fx{table-layout:fixed}table.cr-fx th,table.cr-fx td{overflow-wrap:anywhere}body.cr-drag,body.cr-drag *{cursor:col-resize!important;user-select:none!important}`;
  document.head.appendChild(st);

  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } } };
  const route = () => (location.hash || '#/').split('?')[0];
  const hRows = (t) => (t.tHead ? [...t.tHead.rows] : [...t.rows].slice(0, 1).filter((r) => r.querySelector('th')));
  // peta kolom judul (memperhitungkan rowspan/colspan) → { th → [kolom awal, rentang] }, jumlah kolom
  const grid = (t) => {
    const map = new Map(), occ = []; let n = 0;
    hRows(t).forEach((r, ri) => {
      occ[ri] = occ[ri] || []; let c = 0;
      [...r.cells].forEach((cell) => {
        while (occ[ri][c]) c++;
        const cs = cell.colSpan || 1, rs = cell.rowSpan || 1;
        for (let i = 0; i < rs; i++) { occ[ri + i] = occ[ri + i] || []; for (let j = 0; j < cs; j++) occ[ri + i][c + j] = 1; }
        map.set(cell, [c, cs]); c += cs; n = Math.max(n, c);
      });
    });
    return { map, n };
  };
  const key = (t) => { const ts = [...document.querySelectorAll('table')].filter((x) => x.dataset.cr); return 'ep-colw:' + route() + ':' + ts.indexOf(t) + ':' + hRows(t).map((r) => r.innerText).join('|').replace(/\s+/g, ' ').slice(0, 120); };
  const colsOf = (t, n) => {
    let cg = t.querySelector(':scope>colgroup.cr-cg');
    if (!cg) { t.querySelectorAll(':scope>colgroup').forEach((x) => x.remove()); cg = document.createElement('colgroup'); cg.className = 'cr-cg'; for (let i = 0; i < n; i++) cg.appendChild(document.createElement('col')); t.insertBefore(cg, t.firstChild); }
    return [...cg.children];
  };
  const apply = (t, w) => { const cols = colsOf(t, w.length); w.forEach((x, i) => { cols[i].style.width = x + 'px'; }); t.classList.add('cr-fx'); t.style.width = w.reduce((a, b) => a + b, 0) + 'px'; t.style.minWidth = '0'; t.style.maxWidth = 'none'; };
  // ukur lebar tiap kolom saat ini dari sel-sel tanpa colspan
  const measure = (t, n) => {
    const w = new Array(n).fill(0), g = grid(t);
    g.map.forEach(([c, cs], cell) => { if (cs === 1) w[c] = Math.max(w[c], cell.getBoundingClientRect().width); });
    for (const r of t.tBodies[0] ? t.tBodies[0].rows : []) { if (w.every((x) => x)) break; let c = 0; for (const cell of r.cells) { const cs = cell.colSpan || 1; if (cs === 1 && !w[c]) w[c] = cell.getBoundingClientRect().width; c += cs; } }
    g.map.forEach(([c, cs], cell) => { if (cs > 1) { const known = w.slice(c, c + cs).reduce((a, b) => a + b, 0), miss = w.slice(c, c + cs).filter((x) => !x).length; if (miss) { const each = Math.max(40, (cell.getBoundingClientRect().width - known) / miss); for (let i = c; i < c + cs; i++) if (!w[i]) w[i] = each; } } });
    return w.map((x) => Math.max(28, Math.round(x || 80)));
  };

  function attach(t) {
    if (t.dataset.cr || t.closest('.dv-body,.pg,.cr-off') || !hRows(t).length) return;
    t.dataset.cr = '1';
    const g = grid(t); if (g.n < 2) return;
    const saved = store.get(key(t)); if (saved && saved.length === g.n) apply(t, saved);
    g.map.forEach(([c, cs], th) => {
      if (th.querySelector(':scope>.cr-h')) return;
      if (getComputedStyle(th).position === 'static') th.style.position = 'relative';
      const h = document.createElement('div'); h.className = 'cr-h'; h.title = 'Geser untuk mengubah lebar kolom · klik ganda untuk lebar otomatis';
      const col = c + cs - 1;
      h.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); });
      h.addEventListener('dblclick', (e) => { e.stopPropagation(); e.preventDefault(); store.set(key(t), null); const cg = t.querySelector(':scope>colgroup.cr-cg'); if (cg) cg.remove(); t.classList.remove('cr-fx'); t.style.width = t.style.minWidth = t.style.maxWidth = ''; });
      h.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return; e.stopPropagation(); e.preventDefault();
        const n = grid(t).n, w = t.classList.contains('cr-fx') ? colsOf(t, n).map((x) => parseFloat(x.style.width) || 80) : measure(t, n);
        apply(t, w);
        const x0 = e.clientX, w0 = w[col];
        h.classList.add('on'); document.body.classList.add('cr-drag'); try { h.setPointerCapture(e.pointerId); } catch (er) { /* abaikan */ }
        const mv = (ev) => { w[col] = Math.max(28, Math.round(w0 + ev.clientX - x0)); apply(t, w); };
        const up = () => { h.classList.remove('on'); document.body.classList.remove('cr-drag'); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); store.set(key(t), w); };
        h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
      });
      th.appendChild(h);
    });
  }
  let raf = 0;
  const scan = () => { raf = 0; document.querySelectorAll('table:not([data-cr])').forEach(attach); };
  new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(scan); }).observe(document.body || document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
})();
