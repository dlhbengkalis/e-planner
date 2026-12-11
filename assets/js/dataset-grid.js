/* e-planner — Menu Data: isian tabel ditampilkan sebagai tabel baris (cari, halaman) seperti daftar transaksi,
   bukan kartu per kolom. Klik baris = ubah data lewat jendela form (memakai form isian bawaan dataset.js),
   Tambah data = jendela form kosong. Berkas ini hanya menata tampilan; penyimpanan tetap oleh dataset.js. */
(function () {
  'use strict';
  const EP = window.EP, esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ico = (k) => (EP.icon ? EP.icon(k) : '');
  const PS = 20, ST = new Map();
  const css = document.createElement('style');
  css.textContent = `
  .dqx-on > .dtf-row, .dqx-on > .dtg-empty, .dqx-on > .dtf-grid:not(.dqx-open), .dqx-on .dtf-sh .dtf-add{display:none!important}
  .dqx{margin:4px 0 6px}.dqx-tb{display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap}
  .dqx-cnt{font-size:12.5px;color:#6B7280}
  .dqx-s{position:relative;flex:0 1 300px;margin-left:auto}.dqx-s svg{position:absolute;left:11px;top:50%;transform:translateY(-50%);width:15px;height:15px;color:#8A94A7}
  .dqx-s input{width:100%;height:36px;border:1px solid #E3E7EE;background:#F5F6F8;border-radius:9px;padding:0 12px 0 34px;font:inherit;font-size:13px;outline:none}
  .dqx-s input:focus{background:#fff;border-color:var(--primary);box-shadow:0 0 0 3px rgba(0,115,234,.12)}
  .dqx-add{height:36px;border:0;border-radius:9px;background:#111827;color:#fff;font:inherit;font-size:13px;font-weight:600;padding:0 16px;display:inline-flex;align-items:center;gap:6px;cursor:pointer}
  .dqx-add:hover{background:#000}.dqx-add svg{width:15px;height:15px}
  .dqx-w{border:1px solid #EAECF0;border-radius:10px;overflow:auto;background:#fff}
  .dqx-t{width:100%;border-collapse:collapse;font-size:13px;color:#1F2937}
  .dqx-t th{background:#F9FAFB;color:#6B7280;font-weight:500;text-align:left;padding:10px 12px;border-bottom:1px solid #EAECF0;white-space:nowrap}
  .dqx-t td{padding:8px 12px;border-bottom:1px solid #F0F1F4;vertical-align:middle;line-height:1.4}
  .dqx-t tbody tr:nth-child(even) td{background:#FBFBFC}.dqx-t tbody tr:last-child td{border-bottom:0}
  .dqx-t tbody tr.ck{cursor:pointer}.dqx-t tbody tr.ck:hover td{background:#F1F6FE}
  .dqx-t td.r,.dqx-t th.r{text-align:right;white-space:nowrap}.dqx-t td.mt{color:#C0C5CF}
  .dqx-t td.lg div{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:440px}
  .dqx-t td.no,.dqx-t th.no{width:44px;text-align:center;color:#6B7280}
  .dqx-t td.ac{width:72px;text-align:right;white-space:nowrap}.dqx-t td.ac button{border:0;background:transparent;color:#9CA3AF;width:28px;height:28px;border-radius:7px;cursor:pointer;display:inline-grid;place-items:center}
  .dqx-t td.ac button:hover{background:#EEF2F7;color:var(--primary)}.dqx-t td.ac button.del:hover{color:#D83A52}.dqx-t td.ac svg{width:15px;height:15px}
  .dqx-em{text-align:center;color:#8A94A7;padding:26px!important}
  .dqx-ft{display:flex;align-items:center;gap:10px;margin-top:12px;font-size:12.5px;color:#6B7280}.dqx-pg{margin-left:auto;display:flex;gap:6px}
  .dqx-pg button{min-width:34px;height:34px;border:1px solid #E3E7EE;background:#fff;border-radius:9px;font:inherit;font-size:13px;color:#374151;cursor:pointer;padding:0 8px}
  .dqx-pg button.on{border:1.5px solid #374151;font-weight:600}.dqx-pg button:disabled{opacity:.4;cursor:default}
  /* form isian tampil sebagai jendela */
  .dqx-on > .dtf-edit, .dqx-on > .dtf-grid.dqx-open{position:fixed;z-index:120;left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,calc(100vw - 32px));max-height:calc(100vh - 48px);overflow:auto;margin:0;background:#fff;border-radius:16px;padding:20px 22px 16px;box-shadow:0 0 0 100vmax rgba(15,23,42,.45),0 24px 60px rgba(15,23,42,.3)}
  .dqx-mh{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;margin:-2px 0 6px;font-weight:700;font-size:15px;color:#0F172A}
  .dqx-mf{grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px;margin-top:8px}
  .dqx-mf button{height:36px;border-radius:9px;padding:0 18px;font:inherit;font-weight:600;cursor:pointer;border:1px solid #E3E7EE;background:#fff}.dqx-mf button.pri{background:var(--primary);border-color:var(--primary);color:#fff}
  body.dqx-lock{overflow:hidden}`;
  document.head.appendChild(css);

  const txt = (el) => String(el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const isNum = (v) => /^-?[\d.,]+%?$/.test(v) && /\d/.test(v);
  const keyOf = (box) => (box.closest('[data-sec]') ? 'g' + box.closest('[data-sec]').dataset.sec : 'i' + (document.querySelector('.dti-h em') ? txt(document.querySelector('.dti-h em')) : ''));

  function enhance(box) {
    if (box.dataset.dqx === '1') return;
    box.dataset.dqx = '1'; box.classList.add('dqx-on');
    const rows = [...box.children].filter((x) => x.classList.contains('dtf-row'));
    const single = rows.length ? null : [...box.children].find((x) => x.classList.contains('dtf-grid'));
    const addBtn = box.querySelector('.dtf-sh [data-fadd], .dtf-sh [data-gadd]');
    let labels = [], data = [];
    if (rows.length) {
      labels = [...rows[0].querySelectorAll('.dtf-sum > div > small')].map(txt);
      data = rows.map((r) => ({ v: [...r.querySelectorAll('.dtf-sum > div > b')].map(txt), ed: r.querySelector('[data-fedit],[data-gedit]'), del: r.querySelector('[data-dr],[data-gdel]') }));
    } else if (single) {
      const fs = [...single.querySelectorAll('label.dtf-f')];
      labels = fs.map((f) => txt(f.querySelector('span')));
      const vals = fs.map((f) => { const i = f.querySelector('input,textarea'); return String(i ? i.value : '').trim(); });
      data = vals.some(Boolean) ? [{ v: vals, single: true }] : [];
    } else return; // bukan daftar isian
    const ed = !!(EP.canEdit && EP.canEdit()) && !(single && single.querySelector('[readonly]'));
    const noCol = /^no\.?$/i.test(labels[0] || '') && labels.length > 1 ? 0 : -1;
    const st = ST.get(keyOf(box)) || { q: '', p: 0 }; ST.set(keyOf(box), st);
    const cols = labels.map((l, k) => ({ l, k, n: data.length && data.filter((d) => isNum(d.v[k] || '')).length >= Math.max(1, data.filter((d) => (d.v[k] || '').replace(/^—$/, '')).length * 0.6) })).filter((c) => c.k !== noCol);
    const canAdd = ed && (addBtn || (single && !data.length));
    const wrap = document.createElement('div'); wrap.className = 'dqx';
    wrap.innerHTML = `<div class="dqx-tb"><span class="dqx-cnt"></span><div class="dqx-s"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" placeholder="Cari data…" value="${esc(st.q)}"></div>${canAdd ? `<button type="button" class="dqx-add">${ico('plus')} Tambah data</button>` : ''}</div>
      <div class="dqx-w"><table class="dqx-t"><thead><tr>${noCol >= 0 ? '<th class="no">No</th>' : ''}${cols.map((c) => `<th${c.n ? ' class="r"' : ''}>${esc(c.l)}</th>`).join('')}${ed ? '<th class="ac"></th>' : ''}</tr></thead><tbody></tbody></table></div>
      <div class="dqx-ft"><span class="dqx-inf"></span><div class="dqx-pg"></div></div>`;
    const sh = box.querySelector(':scope > .dtf-sh');
    if (sh && sh.nextSibling) box.insertBefore(wrap, sh.nextSibling); else box.insertBefore(wrap, box.firstChild);
    const draw = () => {
      const q = st.q.toLowerCase(), idx = data.map((d, i) => i).filter((i) => !q || data[i].v.join(' ').toLowerCase().includes(q));
      const pages = Math.max(1, Math.ceil(idx.length / PS)); st.p = Math.min(Math.max(0, st.p), pages - 1);
      const sl = idx.slice(st.p * PS, st.p * PS + PS);
      wrap.querySelector('tbody').innerHTML = sl.map((i, n) => { const d = data[i];
        return `<tr data-i="${i}"${ed ? ' class="ck" title="Klik untuk mengubah data ini"' : ''}>${noCol >= 0 ? `<td class="no">${st.p * PS + n + 1}</td>` : ''}${cols.map((c) => { const v = (d.v[c.k] || '').replace(/^—$/, ''); return `<td class="${v ? (isNum(v) ? 'r' : v.length > 70 ? 'lg' : '') : 'mt'}"><div>${v ? esc(v) : '—'}</div></td>`; }).join('')}${ed ? `<td class="ac"><button type="button" data-e title="Ubah">${ico('edit')}</button>${d.del ? `<button type="button" class="del" data-d title="Hapus">${ico('trash')}</button>` : ''}</td>` : ''}</tr>`; }).join('')
        || `<tr><td class="dqx-em" colspan="${cols.length + (noCol >= 0 ? 1 : 0) + (ed ? 1 : 0)}">${q ? 'Tidak ada data yang cocok dengan pencarian.' : 'Belum ada data' + (canAdd ? ' — klik <b>Tambah data</b>.' : '.')}</td></tr>`;
      wrap.querySelector('.dqx-cnt').textContent = data.length + ' data';
      wrap.querySelector('.dqx-inf').textContent = idx.length ? `Menampilkan ${st.p * PS + 1}–${st.p * PS + sl.length} dari ${idx.length} data` : '';
      const P = []; for (let i = 0; i < pages; i++) if (pages <= 7 || i < 2 || i > pages - 3 || Math.abs(i - st.p) <= 1) P.push(i); else if (P[P.length - 1] !== '…') P.push('…');
      wrap.querySelector('.dqx-pg').innerHTML = pages > 1 ? `<button data-g="${st.p - 1}"${st.p ? '' : ' disabled'}>‹</button>${P.map((i) => (i === '…' ? '<button disabled>…</button>' : `<button data-g="${i}"${i === st.p ? ' class="on"' : ''}>${i + 1}</button>`)).join('')}<button data-g="${st.p + 1}"${st.p < pages - 1 ? '' : ' disabled'}>›</button>` : '';
    };
    draw();
    wrap.querySelector('input[type=search]').addEventListener('input', (e) => { st.q = e.target.value; st.p = 0; draw(); });
    // satu rekaman: form bawaan dibuka sebagai jendela
    const openSingle = () => {
      if (!single) return; single.classList.add('dqx-open'); document.body.classList.add('dqx-lock');
      if (!single.querySelector('.dqx-mh')) {
        single.insertAdjacentHTML('afterbegin', `<div class="dqx-mh">${data.length ? 'Ubah data' : 'Tambah data'}</div>`);
        single.insertAdjacentHTML('beforeend', '<div class="dqx-mf"><button type="button" class="pri" data-dqx-done>Selesai</button></div>');
      }
      const f = single.querySelector('input,textarea'); if (f) setTimeout(() => f.focus(), 30);
    };
    if (single) single.addEventListener('click', (e) => { if (!e.target.closest('[data-dqx-done]')) return; single.classList.remove('dqx-open'); document.body.classList.remove('dqx-lock'); single.querySelectorAll('.dqx-mh,.dqx-mf').forEach((x) => x.remove()); box.dataset.dqx = ''; wrap.remove(); enhance(box); });
    wrap.addEventListener('click', (e) => {
      const g = e.target.closest('[data-g]'); if (g && !g.disabled) { st.p = +g.dataset.g; draw(); return; }
      if (e.target.closest('.dqx-add')) { if (single && !data.length) openSingle(); else if (addBtn) addBtn.click(); else openSingle(); return; }
      const tr = e.target.closest('tr[data-i]'); if (!tr || !ed) return; const d = data[+tr.dataset.i];
      if (e.target.closest('[data-d]')) { if (d.del) d.del.click(); return; }
      if (d.single) openSingle(); else if (d.ed) d.ed.click();
    });
  }
  // form ubah/tambah (kotak isian bawaan) → judul jendela, kunci gulir
  function dress(edit) {
    if (edit.dataset.dqx) return; edit.dataset.dqx = '1'; document.body.classList.add('dqx-lock');
    const isNew = ![...edit.querySelectorAll('input,textarea')].some((x) => String(x.value || '').trim());
    edit.insertAdjacentHTML('afterbegin', `<div class="dqx-mh">${isNew ? 'Tambah data' : 'Ubah data'}</div>`);
    const f = edit.querySelector('input,textarea'); if (f) setTimeout(() => f.focus(), 30);
  }
  let raf = 0;
  const scan = () => {
    raf = 0;
    document.querySelectorAll('#dt-pb .dtf1, #dt-pb .dtg-sec').forEach((b) => { if (b.dataset.dqx !== '1') enhance(b); });
    const eds = document.querySelectorAll('#dt-pb .dqx-on > .dtf-edit');
    eds.forEach(dress);
    if (!eds.length && !document.querySelector('.dqx-open')) document.body.classList.remove('dqx-lock');
  };
  new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(scan); }).observe(document.body, { childList: true, subtree: true });
  // Esc / klik latar = Batal
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const ed = document.querySelector('.dqx-on > .dtf-edit'); if (ed) { const c = ed.querySelector('[data-fcancel],[data-gcancel]'); if (c) c.click(); } const s = document.querySelector('.dqx-open [data-dqx-done]'); if (s) s.click(); });
})();
