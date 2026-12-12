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
    } catch (_) { G.ok = false; }
  }
  if (EP.load && !EP.load._mra) { const base = EP.load; EP.load = async function () { const r = await base.apply(this, arguments); if (EP.sb) await loadAll(); return r; }; EP.load._mra = true; }
  const mKey = (kode, ura) => kode + '\u0001' + String(ura || '').replace(/\s+/g, ' ').trim();
  const masterOf = (ra) => { const sb = ra.parent; if (!sb || !sb.kode) return null; const k = mKey(sb.kode, ra.kinerja); return G.rows.find((m) => mKey(m.sub_kode, m.uraian) === k) || null; };
  // apakah rencana aksi diterapkan pada menu tertentu di tahun berkenaan (bawaan: ya)
  EP.raOn = (ra, menu, y) => { if (!G.ok || !ra || ra.level !== 'rencana_aksi') return true; const m = masterOf(ra); if (!m) return true; const st = G.set.get(String(y || EP.state.year) + '|' + m.id); return !st || st[menu] !== false; };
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

  // salin dari Cascading: tambahkan pasangan (kode sub kegiatan, uraian) yang belum ada di master
  async function syncFromCascading() {
    const have = new Set(V.rows.map((m) => m.sub_kode + '\u0001' + norm(m.uraian))), add = [];
    subs().forEach((s) => raOf(s).forEach((r) => { const k = s.kode + '\u0001' + norm(r.kinerja); if (norm(r.kinerja) && !have.has(k)) { have.add(k); add.push({ sub_kode: s.kode, uraian: norm(r.kinerja), urutan: r.urutan || 0 }); } }));
    if (add.length) await q(EP.sb.from('ep_master_ra').insert(add));
    return add.length;
  }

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
  async function move(m, dir) {
    const L = V.rows.filter((x) => x.sub_kode === m.sub_kode).sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id), i = L.indexOf(m), j = i + dir;
    if (j < 0 || j >= L.length) return;
    [L[i], L[j]] = [L[j], L[i]];
    for (let k = 0; k < L.length; k++) {
      const x = L[k]; if (x.urutan === k + 1) continue; x.urutan = k + 1;
      await q(EP.sb.from('ep_master_ra').update({ urutan: k + 1 }).eq('id', x.id));
      const ids = linked(x).map((r) => r.id); if (ids.length) await q(EP.sb.from('ep_nodes').update({ urutan: k + 1 }).in('id', ids));
    }
  }

  const CSS = `<style>
    .mra-top{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
    .mra-sub td{background:#F3F7EC;font-weight:600;color:#365314}.mra-sub .k{font-family:var(--mono,monospace);font-size:12px;color:#4D7C0F;margin-right:6px}
    .mra-t td{vertical-align:top;padding:6px 8px;border-bottom:1px solid #EEF0F3;font-size:13px}.mra-t th{position:sticky;top:0;background:#F9FAFB;z-index:1}
    .mra-in{width:100%;border:1px solid transparent;border-radius:6px;padding:5px 8px;font:inherit;background:transparent;resize:vertical;min-height:30px}
    .mra-in:hover{border-color:#D6DCE5}.mra-in:focus{outline:none;border-color:var(--primary);background:#fff;box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 18%,transparent)}
    .mra-n{width:36px;color:#6B7280;text-align:right}.mra-u{width:70px;color:#6B7280;font-size:11.5px;white-space:nowrap}
    .mra-a{width:96px;white-space:nowrap;text-align:right}.mra-a button{border:0;background:none;cursor:pointer;color:#64748B;width:26px;height:26px;border-radius:6px}.mra-a button:hover{background:#EEF2F7;color:#1D4ED8}.mra-a button.del:hover{color:#DC2626;background:#FEF2F2}
    .mra-add td{padding:4px 8px 10px}.mra-add input{width:100%;border:1px dashed #C7D2E0;border-radius:6px;padding:6px 8px;font:inherit;font-size:13px;background:#FCFDFE}
    .mra-c{width:74px;text-align:center;font-size:11.5px;font-weight:500;line-height:1.25}.mra-c input{width:16px;height:16px;accent-color:var(--primary)}
    .mra-pj{max-width:420px;height:30px;border:1px solid #C9D3E2;border-radius:6px;padding:0 6px;font:inherit;font-size:12.5px;background:#fff}
    .mra-wrap{max-height:calc(100vh - 230px);overflow:auto;border:1px solid #E5E7EB;border-radius:10px}
  </style>`;

  EP.views.masterra = async function (view) {
    const ed = EP.canEdit(), y = String(EP.state.year);
    if (!G.ok) await loadAll();
    if (!V.rows) { view.innerHTML = '<div class="card card-b">Memuat master rencana aksi…</div>'; try { await load(); } catch (e) { view.innerHTML = `<div class="card card-b">Master rencana aksi belum dapat dimuat: ${esc(e.message)}</div>`; return; } }
    const progs = EP.flat((n) => n.level === 'program').sort(byK);
    const subList = subs().filter((s, i, a) => a.findIndex((x) => x.kode === s.kode) === i).sort(byK);
    const progOf = (s) => EP.path(s).find((x) => x.level === 'program');
    const s0 = V.q.trim().toLowerCase();
    let body = '', no = 0, shown = 0;
    subList.forEach((s) => {
      if (V.prog && String((progOf(s) || {}).id) !== V.prog) return;
      const L = V.rows.filter((m) => m.sub_kode === s.kode).sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id);
      const hitSub = !s0 || [s.kode, EP.title(s)].some((x) => String(x || '').toLowerCase().includes(s0));
      const L2 = hitSub ? L : L.filter((m) => m.uraian.toLowerCase().includes(s0));
      if (!L2.length && !hitSub) return;
      shown++;
      const pjR = G.pj.get(y + '|' + s.kode) || {}, peg = EP.state.pegawai || [];
      const pjSel = ed ? `<select class="mra-pj" data-pj="${esc(s.kode)}"><option value="">— pilih penanggung jawab —</option>${peg.filter((p) => p.aktif !== false).map((p) => `<option value="${p.id}"${String(p.id) === String(pjR.pegawai_id) ? ' selected' : ''}>${esc((p.jabatan || '-') + ' — ' + (p.nama || ''))}</option>`).join('')}</select>` : esc(EP.raPJ(s, y) || '—');
      body += `<tr class="mra-sub"><td colspan="2"><span class="k">${esc(s.kode)}</span>${esc(EP.title(s))} <span class="muted" style="font-weight:400">· ${L.length} rencana aksi</span></td><td colspan="${MENUS.length + 2}" style="text-align:right;font-weight:400"><span class="muted" style="font-size:12px">PJ ${y}:</span> ${pjSel}</td></tr>`;
      L2.forEach((m, i) => {
        no++; const nl = linked(m).length;
        body += `<tr data-id="${m.id}"><td class="mra-n">${L.indexOf(m) + 1}.</td><td>${ed ? `<textarea class="mra-in" rows="1" data-ed="${m.id}">${esc(m.uraian)}</textarea>` : esc(m.uraian)}</td>
          ${MENUS.map(([k]) => { const st = G.set.get(y + '|' + m.id) || {}; const on = st[k] !== false; return `<td class="mra-c"><input type="checkbox" data-mc="${m.id}" data-k="${k}"${on ? ' checked' : ''}${ed ? '' : ' disabled'}></td>`; }).join('')}
          <td class="mra-u" title="Jumlah rencana aksi di Cascading yang terhubung">${nl ? nl + '× dipakai' : '<span style="color:#B45309">belum dipakai</span>'}</td>
          <td class="mra-a">${ed ? `<button data-up="${m.id}" title="Naik">▲</button><button data-dn="${m.id}" title="Turun">▼</button><button class="del" data-del="${m.id}" title="Hapus">✕</button>` : ''}</td></tr>`;
      });
      if (ed && hitSub) body += `<tr class="mra-add"><td></td><td colspan="${MENUS.length + 3}"><input data-add="${esc(s.kode)}" placeholder="+ Tambah rencana aksi untuk sub kegiatan ini, lalu tekan Enter"></td></tr>`;
    });
    view.innerHTML = CSS + `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Master Rencana Aksi <span class="muted" style="font-weight:400;font-size:13px">· Tahun ${esc(y)}</span></h3><span class="muted" style="font-size:13px">${V.rows.length} rencana aksi · ${subList.length} sub kegiatan</span><div class="spacer"></div>
        ${ed ? '<button class="btn sm" id="mra-sync" title="Tambahkan rencana aksi di Cascading yang belum ada di master">⟳ Salin dari Cascading</button>' : ''}</div>
      <div class="card-b"><div class="mra-top"><select class="input" id="mra-p" style="width:320px;height:34px"><option value="">Semua program</option>${progs.map((p) => `<option value="${p.id}"${String(p.id) === V.prog ? ' selected' : ''}>${esc((p.kode || '') + ' ' + EP.title(p))}</option>`).join('')}</select>
        <input class="input" id="mra-q" style="width:300px;height:34px" placeholder="Cari sub kegiatan / rencana aksi" value="${esc(V.q)}">
        <span class="muted" style="font-size:12.5px">Perubahan di sini langsung diterapkan ke semua rencana aksi di Cascading dan semua menu.</span></div>
      <div class="mra-wrap"><table class="tbl mra-t"><thead><tr><th style="width:36px">No</th><th>Uraian Rencana Aksi</th>${MENUS.map(([k, t]) => `<th class="mra-c" title="Centang = diterapkan di menu ${esc(t)} tahun ${y}">${esc(t)}<br><input type="checkbox" data-mall="${k}" title="Centang/hapus semua yang tampil"${ed ? '' : ' disabled'}></th>`).join('')}<th style="width:80px">Dipakai</th><th style="width:96px"></th></tr></thead><tbody>${body || '<tr><td colspan="4" class="muted" style="text-align:center;padding:20px">Tidak ada data.</td></tr>'}</tbody></table></div></div></div>`;
    view.querySelectorAll('[data-mall]').forEach((a) => { const xs = [...view.querySelectorAll(`[data-mc][data-k="${a.dataset.mall}"]`)]; a.checked = xs.length > 0 && xs.every((x) => x.checked); });
    const re = () => EP.views.masterra(view);
    const after = async (msg) => { await EP.load(); EP.toast(msg); re(); };
    view.querySelector('#mra-p').onchange = (e) => { V.prog = e.target.value; re(); };
    let tq; view.querySelector('#mra-q').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { V.q = e.target.value; re(); setTimeout(() => { const i = view.querySelector('#mra-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 250); };
    if (!ed) return;
    const saveMenus = async (ids, k, on) => {
      const rows = ids.map((id) => { const cur = Object.assign({}, G.set.get(y + '|' + id) || {}); if (on) delete cur[k]; else cur[k] = false; G.set.set(y + '|' + id, cur); return { tahun: +y, master_id: id, menus: cur, updated_at: new Date().toISOString() }; });
      for (let i = 0; i < rows.length; i += 500) { const { error } = await EP.sb.from('ep_ra_tahun').upsert(rows.slice(i, i + 500)); if (error) throw new Error(error.message); }
    };
    view.querySelector('.mra-t').addEventListener('change', async (e) => {
      const c = e.target.closest('[data-mc]'), a = e.target.closest('[data-mall]'), p = e.target.closest('[data-pj]');
      try {
        if (c) { await saveMenus([+c.dataset.mc], c.dataset.k, c.checked); EP.toast('Tersimpan'); }
        else if (a) { const ids = [...view.querySelectorAll(`[data-mc][data-k="${a.dataset.mall}"]`)].map((x) => { x.checked = a.checked; return +x.dataset.mc; }); await saveMenus(ids, a.dataset.mall, a.checked); EP.toast(`${ids.length} rencana aksi diperbarui`); }
        else if (p) {
          const row = { tahun: +y, sub_kode: p.dataset.pj, pegawai_id: p.value ? +p.value : null, pj_text: null, updated_at: new Date().toISOString() };
          const { error } = await EP.sb.from('ep_ra_pj').upsert(row); if (error) throw new Error(error.message); G.pj.set(y + '|' + row.sub_kode, row); EP.toast('Penanggung jawab disimpan');
        }
      } catch (er) { EP.toast(er.message, true); }
    });
    const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
    view.querySelectorAll('.mra-in').forEach(grow);
    view.querySelector('.mra-t').addEventListener('input', (e) => { if (e.target.classList.contains('mra-in')) grow(e.target); });
    view.querySelector('.mra-t').addEventListener('change', async (e) => {
      const t = e.target.closest('[data-ed]'); if (!t) return; const m = V.rows.find((x) => x.id === +t.dataset.ed); if (!m) return;
      try { const n = await rename(m, t.value); if (n === false) { t.value = m.uraian; return; } await after(`Tersimpan · ${n} rencana aksi di Cascading ikut diubah`); } catch (er) { EP.toast(er.message, true); t.value = m.uraian; }
    });
    view.querySelector('.mra-t').addEventListener('keydown', async (e) => {
      const a = e.target.closest('[data-add]'); if (!a || e.key !== 'Enter') return; e.preventDefault();
      try { const n = await addRow(a.dataset.add, a.value); if (n == null) return; await after(`Ditambahkan ke master dan ${n} sub kegiatan di Cascading`); } catch (er) { EP.toast(er.message, true); }
    });
    view.querySelector('.mra-t').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-up],[data-dn],[data-del]'); if (!b || V.busy) return;
      const m = V.rows.find((x) => x.id === +(b.dataset.up || b.dataset.dn || b.dataset.del)); if (!m) return;
      V.busy = true;
      try {
        if (b.dataset.del) { const n = linked(m).length; if (!confirm(`Hapus rencana aksi "${m.uraian}" dari master${n ? ` beserta ${n} rencana aksi di Cascading` : ''}? Tidak dapat dibatalkan.`)) return; await delRow(m); await after('Dihapus'); }
        else { await move(m, b.dataset.up ? -1 : 1); await after('Urutan diperbarui'); }
      } catch (er) { EP.toast(er.message, true); } finally { V.busy = false; }
    });
    const sy = view.querySelector('#mra-sync');
    if (sy) sy.onclick = async () => { try { const n = await syncFromCascading(); await load(); EP.toast(n ? `${n} rencana aksi baru disalin dari Cascading` : 'Master sudah lengkap'); re(); } catch (er) { EP.toast(er.message, true); } };
  };
})();
