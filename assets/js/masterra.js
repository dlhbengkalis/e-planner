/* e-planner — Master Rencana Aksi.
   Daftar rencana aksi per sub kegiatan (disalin dari Cascading, tabel ep_master_ra).
   Setiap perubahan di sini diterapkan ke semua rencana aksi di Cascading (ep_nodes level rencana_aksi)
   pada sub kegiatan berkode sama, sehingga semua menu (Cascading, Renja, Rencana Aksi, PK, cetak) ikut berubah. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const V = { q: '', prog: '', rows: null, busy: false };
  // menu yang memakai rencana aksi (checklist per tahun)
  const MENUS = [['cascading', 'Cascading'], ['renstra', 'Renstra'], ['renja', 'Renja'], ['renaksi', 'Rencana Aksi (cetak)']];
  EP.RA_MENUS = MENUS;
  const G = (EP.state.mra = EP.state.mra || { rows: [], set: new Map(), pj: new Map(), ok: false });
  async function loadAll() {
    try {
      const all = async (t, sel) => { const out = []; for (let f = 0; ; f += 1000) { const { data, error } = await EP.sb.from(t).select(sel || '*').range(f, f + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out; };
      const [rows, st, pj] = await Promise.all([all('ep_master_ra'), all('ep_ra_tahun'), all('ep_ra_pj')]);
      G.rows = rows; G.set = new Map(st.map((r) => [r.tahun + '|' + r.master_id, r.menus || {}])); G.pj = new Map(pj.map((r) => [r.tahun + '|' + r.sub_kode, r])); G.ok = true;
      if (V.rows) V.rows = rows.slice();
    } catch (e) { G.ok = false; console.warn('Master rencana aksi gagal dimuat', e); }
    G.loading = null;
  }
  if (EP.load && !EP.load._mra) { const base = EP.load; EP.load = async function () { const r = await base.apply(this, arguments); if (EP.sb) await loadAll(); return r; }; EP.load._mra = true; }
  const mKey = (kode, ura) => kode + '\u0001' + String(ura || '').replace(/\s+/g, ' ').trim();
  const masterOf = (ra) => { const sb = ra.parent; if (!sb || !sb.kode) return null; const k = mKey(sb.kode, ra.kinerja); return G.rows.find((m) => mKey(m.sub_kode, m.uraian) === k) || null; };
  // apakah rencana aksi diterapkan pada menu tertentu di tahun berkenaan (bawaan: ya)
  EP.raOn = (ra, menu, y) => { if (!G.ok && !G.loading && EP.sb) { G.loading = loadAll().then(() => { if (G.ok && EP.route) EP.route(); }); } if (!G.ok || !ra || ra.level !== 'rencana_aksi') return true; const m = masterOf(ra); if (!m) return true; const st = G.set.get(String(y || EP.state.year) + '|' + m.id); return !st || (!st.off && st[menu] !== false); };
  // penanggung jawab rencana aksi per sub kegiatan di tahun berkenaan
  EP.raPJ = (sub, y) => {
    if (!sub || !sub.kode) return ''; const r = G.pj.get(String(y || EP.state.year) + '|' + sub.kode); if (!r) return '';
    const p = (EP.state.pegawai || []).find((x) => String(x.id) === String(r.pegawai_id));
    return p ? (p.jabatan || p.nama || '') : (r.pj_text || '');
  };
  EP.raPJPeg = (sub, y) => { const r = sub && sub.kode && G.pj.get(String(y || EP.state.year) + '|' + sub.kode); return r && (EP.state.pegawai || []).find((x) => String(x.id) === String(r.pegawai_id)) || null; };
  const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true });
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const subs = () => EP.flat((n) => n.level === 'subkegiatan' && n.kode);
  const subsOfKode = (k) => subs().filter((s) => s.kode === k);
  const raOf = (s) => s.children.filter((c) => c.level === 'rencana_aksi');
  // node rencana aksi di Cascading yang terhubung dengan baris master (kode sub kegiatan + uraian sama)
  const linked = (m) => [].concat(...subsOfKode(m.sub_kode).map((s) => raOf(s).filter((r) => norm(r.kinerja) === norm(m.uraian))));

  async function load() {
    const out = [];
    for (let f = 0; ; f += 1000) { const { data, error } = await EP.sb.from('ep_master_ra').select('*').order('sub_kode').order('urutan').order('id').range(f, f + 999); if (error) throw new Error(error.message); out.push(...data); if (data.length < 1000) break; }
    V.rows = out;
  }
  const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

  async function rename(m, val) {
    val = norm(val); if (!val || val === norm(m.uraian)) return false;
    if (V.rows.some((x) => x.id !== m.id && x.sub_kode === m.sub_kode && norm(x.uraian) === val)) throw new Error('Uraian tersebut sudah ada pada sub kegiatan ini.');
    const ids = linked(m).map((r) => r.id);
    await q(EP.sb.from('ep_master_ra').update({ uraian: val, updated_at: new Date().toISOString() }).eq('id', m.id));
    if (ids.length) await q(EP.sb.from('ep_nodes').update({ kinerja: val }).in('id', ids));
    m.uraian = val; return ids.length;
  }
  async function addRow(kode, val) {
    val = norm(val); if (!val) return;
    if (V.rows.some((x) => x.sub_kode === kode && norm(x.uraian) === val)) throw new Error('Uraian tersebut sudah ada pada sub kegiatan ini.');
    const urut = Math.max(0, ...V.rows.filter((x) => x.sub_kode === kode).map((x) => x.urutan || 0)) + 1;
    const row = (await q(EP.sb.from('ep_master_ra').insert({ sub_kode: kode, uraian: val, urutan: urut }).select('*').single()));
    V.rows.push(row);
    const ins = subsOfKode(kode).map((s) => ({ parent_id: s.id, level: 'rencana_aksi', kinerja: val, urutan: Math.max(0, ...raOf(s).map((r) => r.urutan || 0)) + 1, pagu: {} }));
    if (ins.length) await q(EP.sb.from('ep_nodes').insert(ins));
    return ins.length;
  }
  async function delRow(m) {
    const ids = linked(m).map((r) => r.id);
    if (ids.length) await q(EP.sb.from('ep_nodes').delete().in('id', ids));
    await q(EP.sb.from('ep_master_ra').delete().eq('id', m.id));
    V.rows = V.rows.filter((x) => x.id !== m.id);
  }
  // volume & satuan: simpan di master dan terapkan ke rencana aksi Cascading yang terhubung
  async function setVS(m, f, val) {
    const v = f === 'volume' ? (String(val).trim() === '' ? null : +String(val).replace(/\./g, '').replace(',', '.')) : (String(val).trim() || null);
    if (f === 'volume' && v != null && !isFinite(v)) throw new Error('Volume harus angka.');
    await q(EP.sb.from('ep_master_ra').update({ [f]: v, updated_at: new Date().toISOString() }).eq('id', m.id));
    const ids = linked(m).map((r) => r.id); if (ids.length) await q(EP.sb.from('ep_nodes').update({ [f]: v }).in('id', ids));
    m[f] = v;
  }
  async function reorder(kode, ids) {
    for (let k = 0; k < ids.length; k++) {
      const x = V.rows.find((r) => r.id === ids[k]); if (!x || x.urutan === k + 1) continue; x.urutan = k + 1;
      await q(EP.sb.from('ep_master_ra').update({ urutan: k + 1 }).eq('id', x.id));
      const nids = linked(x).map((r) => r.id); if (nids.length) await q(EP.sb.from('ep_nodes').update({ urutan: k + 1 }).in('id', nids));
    }
  }

  const CSS = `<style>
    .mra-top{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
    .mra-wrap{max-height:calc(100vh - 220px);overflow:auto;border:1px solid #E5E7EB;border-radius:10px}
    table.mra-t{border-collapse:collapse;width:100%;font-size:13px}
    .mra-t th{position:sticky;top:0;z-index:2;background:#F9FAFB;color:#475569;font-weight:600;font-size:12.5px;text-align:left;padding:5px 8px;border:1px solid #E5E7EB}
    .mra-t td{border:1px solid #E5E7EB;padding:0;vertical-align:top;background:#fff}
    .mra-t tr.mra-sub td{background:#F3F7EC;padding:4px 10px;font-weight:600;color:#365314;vertical-align:middle}
    .mra-t td.n{width:52px;text-align:right;color:#6B7280;padding:3px 8px;white-space:nowrap;cursor:grab;user-select:none}.mra-t td.n .h{color:#B8C0CC;margin-right:6px;letter-spacing:-2px}
    .mra-t td.c{width:74px;text-align:center;vertical-align:middle}.mra-t td.c input{width:17px;height:17px;accent-color:var(--primary)}
    .mra-t td.x{width:40px;text-align:center;vertical-align:middle}.mra-t td.x button{border:0;background:none;cursor:pointer;color:#94A3B8;width:24px;height:22px;border-radius:6px}.mra-t td.x button:hover{background:#FEE2E2;color:#B91C1C}
    .mra-c{display:block;width:100%;border:0;background:transparent;padding:3px 8px;font:inherit;font-size:13px;color:#0F172A;resize:none;overflow:hidden;min-height:24px;line-height:1.35}
    .mra-c:focus{outline:2px solid color-mix(in srgb,var(--primary) 45%,transparent);outline-offset:-2px;background:#F8FBFF}
    input.mra-c.r{text-align:right}.mra-c::placeholder{color:#CBD5E1}
    .mra-t tr.drag td{opacity:.45}.mra-t tr.ov-t td{box-shadow:inset 0 2px 0 var(--primary)}.mra-t tr.ov-b td{box-shadow:inset 0 -2px 0 var(--primary)}
    .mra-pj{max-width:440px;height:30px;border:1px solid #C9D3E2;border-radius:6px;padding:0 6px;font:inherit;font-size:12.5px;background:#fff;font-weight:400}
    .mra-t tr.mra-add td{background:#FCFDFE}.mra-sn{cursor:pointer}.mra-sn:hover{text-decoration:underline}.mra-pjt{font-weight:400;color:#4D7C0F;font-size:12px;margin-left:8px}.mra-pjt.no{color:#B45309}.mra-t tr.mra-add .mra-c::placeholder{color:#94A3B8}
  </style>`;

  EP.views.masterra = async function (view) {
    const ed = EP.canEdit(), y = String(EP.state.year);
    if (!G.ok) await loadAll();
    if (!V.rows) { view.innerHTML = '<div class="card card-b">Memuat master rencana aksi…</div>'; try { await load(); } catch (e) { view.innerHTML = `<div class="card card-b">Master rencana aksi belum dapat dimuat: ${esc(e.message)}</div>`; return; } }
    const subList = subs().filter((s, i, a) => a.findIndex((x) => x.kode === s.kode) === i).sort(byK);
    const sf = V.sf || '', rq = (V.q || '').trim().toLowerCase(), peg = (EP.state.pegawai || []).filter((p) => p.aktif !== false);
    const vfmt = (v) => (v == null || v === '' ? '' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 4 }));
    const on = (m) => { const st = G.set.get(y + '|' + m.id) || {}; return !st.off && !Object.keys(st).some((k) => st[k] === false); };
    let body = '';
    subList.forEach((s) => {
      if (sf && s.kode !== sf) return;
      const L = V.rows.filter((m) => m.sub_kode === s.kode).sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id);
      const L2 = rq ? L.filter((m) => String(m.uraian).toLowerCase().includes(rq)) : L;
      if (rq && !L2.length) return;
      const pjP = EP.raPJPeg(s, y), pjT = pjP ? (pjP.jabatan || '') + (pjP.nama ? ' — ' + pjP.nama : '') : '';
      body += `<tr class="mra-sub"><td colspan="6"><span class="${ed ? 'mra-sn' : ''}" ${ed ? `data-pjs="${esc(s.kode)}" title="Klik untuk memilih penanggung jawab tahun ${esc(y)}"` : ''}>${esc(EP.title(s))}</span><span class="mra-pjt${pjT ? '' : ' no'}">${pjT ? '· PJ: ' + esc(pjT) : (ed ? '· belum ada penanggung jawab' : '')}</span></td></tr>`;
      L2.forEach((m) => {
        body += `<tr data-id="${m.id}" data-sub="${esc(s.kode)}"${ed && !rq ? ' draggable="true"' : ''}><td class="n" title="${ed ? 'Seret untuk mengubah urutan' : ''}">${ed && !rq ? '<span class="h">⋮⋮</span>' : ''}${L.indexOf(m) + 1}.</td>
          <td>${ed ? `<textarea class="mra-c" rows="1" data-ed="${m.id}">${esc(m.uraian)}</textarea>` : `<div class="mra-c">${esc(m.uraian)}</div>`}</td>
          <td style="width:110px">${ed ? `<input class="mra-c r" data-vs="volume" data-mid="${m.id}" value="${esc(vfmt(m.volume))}" placeholder="0">` : `<div class="mra-c" style="text-align:right">${esc(vfmt(m.volume))}</div>`}</td>
          <td style="width:130px">${ed ? `<input class="mra-c" data-vs="satuan" data-mid="${m.id}" value="${esc(m.satuan || '')}" placeholder="satuan">` : `<div class="mra-c">${esc(m.satuan || '')}</div>`}</td>
          <td class="c"><input type="checkbox" data-on="${m.id}"${on(m) ? ' checked' : ''}${ed ? '' : ' disabled'} title="Centang = rencana aksi dipakai di semua menu tahun ${esc(y)}"></td>
          <td class="x">${ed ? `<button data-del="${m.id}" title="Hapus">✕</button>` : ''}</td></tr>`;
      });
      if (ed && !rq) body += `<tr class="mra-add"><td class="n"></td><td colspan="5"><input class="mra-c" data-add="${esc(s.kode)}" placeholder="+ Tambah rencana aksi, lalu tekan Enter"></td></tr>`;
    });
    view.innerHTML = CSS + `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Master Rencana Aksi <span class="muted" style="font-weight:400;font-size:13px">· Tahun ${esc(y)}</span></h3></div>
      <div class="card-b"><div class="mra-top"><select class="input" id="mra-s" style="width:360px;max-width:100%;height:34px"><option value="">Semua sub kegiatan</option>${subList.map((s) => `<option value="${esc(s.kode)}"${s.kode === sf ? ' selected' : ''}>${esc(EP.title(s).length > 60 ? EP.title(s).slice(0, 58) + '…' : EP.title(s))}</option>`).join('')}</select>
        <input class="input" id="mra-q" style="width:220px;max-width:100%;height:34px" placeholder="Cari rencana aksi" value="${esc(V.q || '')}"></div>
      <div class="mra-wrap"><table class="mra-t"><thead><tr><th style="width:52px;text-align:right">No</th><th>Uraian Rencana Aksi</th><th style="width:110px;text-align:right">Volume</th><th style="width:130px">Satuan</th><th style="width:74px;text-align:center">Dipakai</th><th style="width:40px"></th></tr></thead>
        <tbody>${body || '<tr><td colspan="6" class="muted" style="padding:14px;text-align:center">Tidak ada data.</td></tr>'}</tbody></table></div></div></div>`;
    const re = () => EP.views.masterra(view);
    const after = async (msg) => { await EP.load(); EP.toast(msg); re(); };
    const srch = (id, f) => { let tq; view.querySelector(id).oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { V[f] = e.target.value; re(); setTimeout(() => { const i = view.querySelector(id); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 250); }; };
    view.querySelector('#mra-s').onchange = (e) => { V.sf = e.target.value; re(); }; srch('#mra-q', 'q');
    if (!ed) return;
    const tb = view.querySelector('.mra-t');
    const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
    tb.querySelectorAll('textarea.mra-c').forEach(grow);
    tb.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA') grow(e.target); });
    tb.addEventListener('change', async (e) => {
      const t = e.target, mOf = (id) => V.rows.find((x) => x.id === +id);
      try {
        if (t.dataset.ed) { const m = mOf(t.dataset.ed); const n = await rename(m, t.value); if (n === false) { t.value = m.uraian; return; } await after('Tersimpan'); }
        else if (t.dataset.vs) { const m = mOf(t.dataset.mid); await setVS(m, t.dataset.vs, t.value); if (t.dataset.vs === 'volume') t.value = vfmt(m.volume); EP.toast('Tersimpan'); }
        else if (t.dataset.on) {
          const id = +t.dataset.on, cur = {}; if (!t.checked) cur.off = true; G.set.set(y + '|' + id, cur);
          const { error } = await EP.sb.from('ep_ra_tahun').upsert({ tahun: +y, master_id: id, menus: cur, updated_at: new Date().toISOString() }); if (error) throw new Error(error.message); EP.toast(t.checked ? 'Dipakai' : 'Tidak dipakai');
        } else if (t.dataset.pj) {
          const row = { tahun: +y, sub_kode: t.dataset.pj, pegawai_id: t.value ? +t.value : null, pj_text: null, updated_at: new Date().toISOString() };
          const { error } = await EP.sb.from('ep_ra_pj').upsert(row); if (error) throw new Error(error.message); G.pj.set(y + '|' + row.sub_kode, row); EP.toast('Penanggung jawab disimpan');
        }
      } catch (er) { EP.toast(er.message, true); }
    });
    tb.addEventListener('keydown', async (e) => {
      const a = e.target.closest('[data-add]'); if (!a || e.key !== 'Enter') return; e.preventDefault();
      try { const n = await addRow(a.dataset.add, a.value); if (n == null) return; await after('Rencana aksi ditambahkan'); } catch (er) { EP.toast(er.message, true); }
    });
    tb.addEventListener('click', async (e) => {
      const sn = e.target.closest('[data-pjs]');
      if (sn) {
        const kode = sn.dataset.pjs, cur = G.pj.get(y + '|' + kode) || {}, sbN = subList.find((x) => x.kode === kode);
        const m = EP.modal({ title: 'Penanggung Jawab Rencana Aksi', size: 'sm',
          body: `<p class="muted" style="margin:0 0 10px;font-size:13px">${esc(EP.title(sbN))} · Tahun ${esc(y)}</p><select class="input" id="mpj" style="width:100%"><option value="">— belum ditentukan —</option>${peg.map((p) => `<option value="${p.id}"${String(p.id) === String(cur.pegawai_id) ? ' selected' : ''}>${esc((p.jabatan || '-') + ' — ' + (p.nama || ''))}</option>`).join('')}</select>`,
          foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="mpj-sv">Simpan</button>' });
        m.el.querySelector('#mpj-sv').onclick = async () => {
          const v = m.el.querySelector('#mpj').value, row = { tahun: +y, sub_kode: kode, pegawai_id: v ? +v : null, pj_text: null, updated_at: new Date().toISOString() };
          const { error } = await EP.sb.from('ep_ra_pj').upsert(row); if (error) return EP.toast(error.message, true);
          G.pj.set(y + '|' + kode, row); m.close(); EP.toast('Penanggung jawab disimpan'); re();
        };
        return;
      }
      const b = e.target.closest('[data-del]'); if (!b || V.busy) return; const m = V.rows.find((x) => x.id === +b.dataset.del); if (!m) return;
      const n = linked(m).length; if (!confirm(`Hapus rencana aksi "${m.uraian}"${n ? ` beserta ${n} rencana aksi di Cascading` : ''}? Tidak dapat dibatalkan.`)) return;
      V.busy = true; try { await delRow(m); await after('Dihapus'); } catch (er) { EP.toast(er.message, true); } finally { V.busy = false; }
    });
    // seret baris untuk mengubah urutan (dalam sub kegiatan yang sama)
    let drag = null; const clr = () => tb.querySelectorAll('.ov-t,.ov-b').forEach((r) => r.classList.remove('ov-t', 'ov-b'));
    tb.addEventListener('dragstart', (e) => { const r = e.target.closest('tr[draggable]'); if (!r || /TEXTAREA|INPUT|SELECT/.test(e.target.tagName)) { if (r) e.preventDefault(); return; } drag = r; r.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', r.dataset.id); } catch (_) {} });
    tb.addEventListener('dragend', () => { if (drag) drag.classList.remove('drag'); drag = null; clr(); });
    tb.addEventListener('dragover', (e) => { const r = e.target.closest('tr[draggable]'); if (!drag || !r || r === drag || r.dataset.sub !== drag.dataset.sub) return; e.preventDefault(); clr(); const bx = r.getBoundingClientRect(); r.classList.add(e.clientY < bx.top + bx.height / 2 ? 'ov-t' : 'ov-b'); });
    tb.addEventListener('drop', async (e) => {
      const r = e.target.closest('tr[draggable]'); if (!drag || !r || r === drag || r.dataset.sub !== drag.dataset.sub) return; e.preventDefault();
      const aft = r.classList.contains('ov-b'); clr(); r.parentNode.insertBefore(drag, aft ? r.nextSibling : r);
      const rowsS = [...tb.querySelectorAll(`tr[data-sub="${CSS_ESC(drag.dataset.sub)}"]`)];
      rowsS.forEach((x, i) => { const n = x.querySelector('td.n'); if (n) n.innerHTML = '<span class="h">⋮⋮</span>' + (i + 1) + '.'; });
      const ids = rowsS.map((x) => +x.dataset.id);
      const sub0 = drag.dataset.sub; try { await reorder(sub0, ids); ids.forEach((id, i) => { const x = V.rows.find((r) => r.id === id); if (x) x.urutan = i + 1; }); EP.toast('Urutan diperbarui'); EP.load().catch(() => {}); } catch (er) { EP.toast(er.message, true); re(); }
    });
  };
  const CSS_ESC = (v) => (window.CSS && window.CSS.escape ? window.CSS.escape(v) : String(v).replace(/"/g, '\\"'));
})();
