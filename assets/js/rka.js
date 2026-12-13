/* e-planner — RKA (Rencana Kerja dan Anggaran): per sub kegiatan: Rekening ▸ Rincian Belanja; cetak format DPA, ekspor Excel.
   Sumber data awal: RKA SIPD (dokumen per sub kegiatan). Tabel: ep_rka_sub, ep_rka_rek, ep_rka_item. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const SH = { pt: null };
  const make = (C) => {
  const LB = C.label;
  const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
  const D = { y: null, subs: [], reks: [], items: [], akun: [], ok: false, err: '' };
  const V = { q: '', open: new Set(), sub: null, sel: null, per: null };
  (EP.navReset = EP.navReset || {})[C.route] = () => { V.sel = null; V.q = ''; };
  const f2 = (v) => (+v || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pc = (r, p) => (p ? ((r / p) * 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0,00');
  const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || (a.urutan || 0) - (b.urutan || 0) || a.id - b.id;
  const byU = (a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id;
  const num = (s) => EP.parseNum(s);
  // koefisien "2 Orang x 3 Hari" → 6
  const kVal = (s) => { const m = String(s || '').match(/\d+(?:[.,]\d+)?/g); return m ? m.reduce((a, x) => a * parseFloat(x.replace(/\./g, '').replace(',', '.')), 1) : 0; };

  async function pageAll(build) { const out = []; let from = 0; for (;;) { const rows = await q(build().range(from, from + 999)); out.push(...rows); if (rows.length < 1000) break; from += 1000; } return out; }
  // kunci periode: 'tahun|versi' (versi kosong = RKA murni; mis. 'Pergeseran I', 'Perubahan')
  async function load(key) {
    D.y = key; D.err = '';
    const [t, ...vr] = String(key).split('|');
    try {
      D.subs = await pageAll(() => EP.sb.from(C.sub).select('*').eq('tahun', +t).eq('versi', vr.join('|')).order('id'));
      const ids = D.subs.map((s) => s.id);
      D.reks = ids.length ? await pageAll(() => EP.sb.from(C.rek).select('*').in('sub_id', ids).order('id')) : [];
      const rids = D.reks.map((r) => r.id); D.items = [];
      for (let i = 0; i < rids.length; i += 150) D.items.push(...await pageAll(() => EP.sb.from(C.item).select('*').in('rek_id', rids.slice(i, i + 150)).order('id')));
      D.akun = await pageAll(() => EP.sb.from('ep_rka_akun').select('*').order('kode'));
      D.ok = true;
    } catch (e) { D.ok = false; D.err = e.message; }
  }

  /* ---------- tahun & versi RKA ---------- */
  const perCustom = () => { try { const a = JSON.parse((EP.state.settings || {})[C.key] || '[]'); return Array.isArray(a) ? a.map((p) => ({ t: String(p.t), v: String(p.v || '') })) : []; } catch (_) { return []; } };
  const perList = () => {
    const seen = new Set(), out = [];
    EP.years().map((t) => ({ t, v: '' })).concat(perCustom()).forEach((p) => { const k = p.t + '|' + p.v; if (!seen.has(k)) { seen.add(k); out.push(p); } });
    return out.sort((a, b) => +a.t - +b.t || (a.v === '' ? -1 : b.v === '' ? 1 : 0));
  };
  const perLbl = (p) => p.t + (p.v ? ' ' + p.v : '');
  const curPer = () => { const L = perList(), p = V.per || { t: String(EP.state.year), v: '' }; return L.find((x) => x.t === p.t && x.v === p.v) || L.find((x) => x.t === String(EP.state.year)) || L[0]; };
  const ADD_TITLE = 'Tambah tahun / versi ' + LB + ' (mis. 2027 Pergeseran I)';
  // pilihan tahun di kanan atas: pada menu RKA berisi tahun & versi RKA, tombol + menambah tahun/versi
  document.addEventListener('change', (e) => {
    if (EP.state.route !== C.route || !e.target || e.target.id !== 'year-sel') return;
    e.stopImmediatePropagation();
    const [t, ...vr] = e.target.value.split('|'); V.per = { t, v: vr.join('|') }; V.sub = null; V.sel = null;
    if (EP.years().includes(t)) EP.state.year = t;
    EP.route();
  }, true);
  document.addEventListener('click', (e) => {
    if (EP.state.route !== C.route || !e.target.closest || !e.target.closest('#per-add')) return;
    e.stopImmediatePropagation(); e.preventDefault(); verDialog();
  }, true);
  window.addEventListener('hashchange', () => { const b = document.getElementById('per-add'); if (b && SH.pt != null && !new RegExp(C.route).test(location.hash)) b.title = SH.pt; });
  async function copyPer(src, dst, from) {
    const F = from || C;
    const subs = await pageAll(() => EP.sb.from(F.sub).select('*').eq('tahun', +src.t).eq('versi', src.v).order('id'));
    for (const s of subs) {
      const { id, updated_at, ...row } = s;
      const ns = await q(EP.sb.from(C.sub).insert(Object.assign(row, { tahun: +dst.t, versi: dst.v })).select('id').single());
      const reks = await q(EP.sb.from(F.rek).select('*').eq('sub_id', id).order('id'));
      for (const r of reks) {
        const { id: rid, ...rr } = r;
        const nr = await q(EP.sb.from(C.rek).insert(Object.assign(rr, { sub_id: ns.id })).select('id').single());
        const its = await q(EP.sb.from(F.item).select('*').eq('rek_id', rid).order('id'));
        if (its.length) await q(EP.sb.from(C.item).insert(its.map(({ id: iid, ...it }) => Object.assign(it, { rek_id: nr.id }))));
      }
    }
    return subs.length;
  }
  function verDialog() {
    if (!EP.can('admin')) return EP.toast('Hanya admin yang dapat menambah tahun/versi ' + LB + '.', true);
    const cur = curPer();
    const draw = (m) => {
      const C = perCustom();
      m.el.querySelector('#vp-list').innerHTML = C.length ? C.map((p, i) => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><b style="flex:1;color:#0E7A4F">${esc(perLbl(p))}</b><button class="icon-btn danger" data-rm="${i}" title="Hapus tahun/versi ini beserta datanya">${EP.icon('trash')}</button></div>`).join('') : '<p class="muted" style="margin:0">Belum ada tahun/versi tambahan.</p>';
      m.el.querySelector('#vp-src').innerHTML = '<option value="">— kosong (tanpa salin) —</option>' + perList().map((p) => `<option value="${esc(p.t + '|' + p.v)}"${p.t === cur.t && p.v === cur.v ? ' selected' : ''}>${esc(perLbl(p))}</option>`).join('');
    };
    const saveList = async (list) => { const v = JSON.stringify(list); const { error } = await EP.sb.from('ep_settings').upsert([{ k: C.key, v }]); if (error) throw new Error(error.message); EP.state.settings[C.key] = v; };
    EP.modal({
      title: 'Tahun & Versi ' + LB,
      body: `<p class="muted" style="margin-top:0;font-size:13px;line-height:1.55">Tambahkan tahun anggaran dan keterangan versi, mis. <b>Pergeseran I</b>, <b>Pergeseran II</b>, <b>Perubahan</b> (bebas diketik). Kosongkan keterangan untuk ${LB} murni tahun tersebut.</p>
        <div id="vp-list" style="margin-bottom:12px"></div>
        <div style="display:grid;grid-template-columns:110px 1fr;gap:10px">
          <div class="field" style="margin:0"><label>Tahun</label><input class="input" id="vp-t" inputmode="numeric" value="${esc(cur.t)}"></div>
          <div class="field" style="margin:0"><label>Keterangan setelah tahun</label><input class="input" id="vp-v" list="vp-dl" placeholder="mis. Pergeseran I"><datalist id="vp-dl">${['Pergeseran I', 'Pergeseran II', 'Pergeseran III', 'Perubahan'].map((x) => `<option value="${x}">`).join('')}</datalist></div>
          <div class="field" style="margin:0;grid-column:1/-1"><label>Salin data ${LB} dari</label><select class="input" id="vp-src"></select></div></div>
        <div class="err" id="vp-e" style="margin-top:8px"></div>`,
      foot: `<button class="btn" data-close>Tutup</button><button class="btn primary" id="vp-ok">${EP.icon('plus')} Tambah</button>`,
      onMount: (m) => {
        draw(m);
        const er = m.el.querySelector('#vp-e');
        m.el.querySelector('#vp-ok').onclick = async () => {
          const b = m.el.querySelector('#vp-ok'), t = m.el.querySelector('#vp-t').value.trim(), v = m.el.querySelector('#vp-v').value.replace(/\|/g, ' ').trim(), src = m.el.querySelector('#vp-src').value;
          er.textContent = '';
          if (!/^\d{4}$/.test(t)) { er.textContent = 'Tahun harus 4 digit.'; return; }
          if (perList().some((p) => p.t === t && p.v === v)) { er.textContent = `${perLbl({ t, v })} sudah ada.`; return; }
          b.disabled = true;
          try {
            if (src) {
              const ex = await q(EP.sb.from(C.sub).select('id').eq('tahun', +t).eq('versi', v).limit(1));
              if (ex.length) throw new Error('Data untuk tahun/versi tujuan sudah ada.');
              b.textContent = 'Menyalin…';
              const [st, ...sv] = src.split('|'); const n = await copyPer({ t: st, v: sv.join('|') }, { t, v });
              EP.toast(`${n} sub kegiatan disalin`);
            }
            await saveList(perCustom().concat([{ t, v }]));
            V.per = { t, v }; V.sub = null; m.close(); EP.route();
          } catch (e) { er.textContent = e.message; b.disabled = false; b.innerHTML = `${EP.icon('plus')} Tambah`; }
        };
        m.el.querySelector('#vp-list').addEventListener('click', async (e) => {
          const bt = e.target.closest('[data-rm]'); if (!bt) return;
          const C = perCustom(), p = C[+bt.dataset.rm];
          if (!confirm(`Hapus ${perLbl(p)} beserta seluruh data ${LB}-nya? Tindakan ini tidak dapat dibatalkan.`)) return;
          try {
            if (p.v || !EP.years().includes(p.t)) await q(EP.sb.from(C.sub).delete().eq('tahun', +p.t).eq('versi', p.v));
            await saveList(C.filter((_, i) => i !== +bt.dataset.rm));
            if (V.per && V.per.t === p.t && V.per.v === p.v) V.per = null;
            draw(m); EP.route();
          } catch (err) { er.textContent = err.message; }
        });
      }
    });
  }

  /* ---------- struktur ---------- */
  function build() {
    const itemsOf = new Map(), reksOf = new Map();
    D.items.forEach((it) => { (itemsOf.get(it.rek_id) || itemsOf.set(it.rek_id, []).get(it.rek_id)).push(it); });
    D.reks.forEach((r) => {
      r._items = (itemsOf.get(r.id) || []).sort(byU);
      r._pagu = r._items.reduce((a, i) => a + (+i.total || 0), 0);
      const gm = new Map(); r._items.forEach((i) => { const k = i.grp || ''; if (!gm.has(k)) gm.set(k, { nama: k, ket: i.ket, sumber: i.sumber, items: [] }); gm.get(k).items.push(i); });
      r._groups = [...gm.values()].map((g) => Object.assign(g, { total: g.items.reduce((a, i) => a + (+i.total || 0), 0) }));
      (reksOf.get(r.sub_id) || reksOf.set(r.sub_id, []).get(r.sub_id)).push(r);
    });
    const progs = new Map();
    D.subs.slice().sort(byK).forEach((s) => {
      s._reks = (reksOf.get(s.id) || []).sort((a, b) => byU(a, b));
      s._pagu = s._reks.reduce((a, r) => a + r._pagu, 0); s._rea = s._reks.reduce((a, r) => a + (+r.realisasi || 0), 0);
      const k = s.program_kode || '-';
      if (!progs.has(k)) progs.set(k, { kode: k, nama: s.program_nama || '', subs: [] });
      progs.get(k).subs.push(s);
    });
    const P = [...progs.values()].sort(byK);
    P.forEach((p) => { p._pagu = p.subs.reduce((a, s) => a + s._pagu, 0); p._rea = p.subs.reduce((a, s) => a + s._rea, 0); });
    return P;
  }



  /* ---------- tampilan per sub kegiatan (seperti menu Realisasi, tanpa kolom realisasi) ---------- */
  const CSS = `<style>
  .rk-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
  .rk-q{font-size:12px;height:32px;padding:4px 10px;width:220px;border:1px solid var(--line);border-radius:8px}
  .rk-top .btn{font-size:12.5px}
  .sk-bar{display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap}
  .sk-nav{width:40px;height:40px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;font-size:18px;color:var(--ink-2)}
  .sk-nav:disabled{opacity:.4;cursor:default}
  .sk-pick{flex:1;min-width:260px;height:40px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1D4ED8;font-weight:700;font-size:14px;border-radius:10px;padding:0 12px}
  .sk-pick option,.sk-pick optgroup{color:#0f172a;background:#fff;font-weight:400}.sk-pick optgroup{font-weight:700}
  .sk-wrap{max-height:calc(100vh - 290px);overflow:auto;border:1px solid var(--line);border-radius:10px}
  .sk-tbl{border-collapse:separate;border-spacing:0;width:100%;font-size:12.5px}
  .sk-tbl td,.sk-tbl th{border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:4px 8px;vertical-align:top;background:#fff;line-height:1.3}
  .sk-tbl th{font-size:12px;font-weight:700;text-align:center;white-space:nowrap;position:sticky;z-index:2;background:#F8FAFC;color:#334155;vertical-align:middle}
  .sk-tbl thead tr:first-child th{top:0;height:30px}.sk-tbl thead tr:nth-child(2) th{top:30px;height:28px}
  .sk-tbl th.tg{background:#DBEAFE;color:#1E40AF}.sk-tbl th.tg2{background:#EFF6FF;color:#1E40AF}.sk-tbl th.rl{background:#DCFCE7;color:#166534}.sk-tbl th.rl2{background:#F0FDF4;color:#166534}
  .sk-tbl .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.sk-tbl .c{text-align:center}
  .skr .u b{font-weight:500}.skr .u .k{color:var(--muted);font-size:11.5px}.skr .sat{color:var(--muted);font-size:11.5px}
  .skr .sk-ed{width:28px;height:28px}.skr .sk-ed svg{width:14px;height:14px}.skr tbody tr.rw:hover td{background:#F8FAFF}
  .skr tfoot td{background:#F8FAFC;font-weight:700;position:sticky;bottom:0}
  .sk-ed{width:34px;height:34px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1D4ED8;border-radius:9px;cursor:pointer;display:grid;place-items:center}.sk-ed svg{width:16px;height:16px}
  .skr tr.rk-x>td{background:#FFFBEB;padding:4px 10px 12px 52px}
  .rk-in{width:100%;border-collapse:separate;border-spacing:0;font-size:12px;background:#fff;border:1px solid var(--line);border-radius:10px;overflow:hidden}
  .rk-in th{background:#F6F8FB;font-weight:700;padding:7px 10px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap;position:static;font-size:12px;border-right:0;height:auto}
  .rk-in td{padding:6px 10px;border-bottom:1px solid var(--line-2);border-right:0;vertical-align:top;background:#fff}
  .rk-in th.n,.rk-in td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .rk-in tr.g td{background:#F8FAFC;font-weight:700}.rk-in tr.i td:first-child{padding-left:22px}
  .rk-in .sp{font-size:11px;color:var(--muted);margin-top:1px;font-weight:400}
  .rk-in .sp-ab{width:26px;height:26px;border-radius:7px;margin-left:3px}.rk-in .sp-ab svg{width:12px;height:12px}.rk-in .sp-act{white-space:nowrap;text-align:right;width:1%}
  .rk-f{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}.rk-f label{display:block;font-size:12.5px;font-weight:600;margin-bottom:4px}.rk-f .w{grid-column:1/-1}.rk-f .input{width:100%}
  .rk-f .sec{grid-column:1/-1;font-size:12px;font-weight:700;color:#1E40AF;border-bottom:1px solid var(--line);padding-bottom:4px;margin-top:6px}
  #rk-panel .card-h .btn{height:32px}#rk-panel .btn.green{background:#16a34a;border-color:#16a34a;color:#fff}
  </style>`;
  const ORG = { urusan: '2 URUSAN PEMERINTAHAN WAJIB YANG TIDAK BERKAITAN DENGAN PELAYANAN DASAR', bidang: '2.11 URUSAN PEMERINTAHAN BIDANG LINGKUNGAN HIDUP', org: '2.11.1.03.0.00.14.0000 Dinas Lingkungan Hidup' };
  const META = ['Sumber Pendanaan', 'Lokasi', 'Waktu Pelaksanaan', 'Kelompok Sasaran'];
  const nf = (v) => (+v || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  // volume rekening: jumlah koefisien bila satuan seragam
  const volOf = (r) => { const s = [...new Set(r._items.map((i) => String(i.satuan || '').trim()))]; return r._items.length && s.length === 1 ? { v: r._items.reduce((a, i) => a + kVal(i.koef), 0), sat: s[0] } : { v: null, sat: r._items.length ? r._items.length + ' rincian' : '' }; };

  /* ---------- dokumen cetak (format DPA SIPD) ---------- */
  const rpT = (v) => 'Rp ' + f2(v);
  function docSub(s, y, judul, ver) {
    const akun = new Map(D.akun.map((a) => [a.kode, a.uraian])), m = s.meta || {};
    const tree = new Map(); // prefix → jumlah
    s._reks.forEach((r) => { const seg = r.kode.split('.'); for (let k = 1; k < seg.length; k++) { const p = seg.slice(0, k).join('.'); tree.set(p, (tree.get(p) || 0) + r._pagu); } });
    const done = new Set(); let rows = '', gid = 0;
    s._reks.slice().sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true })).forEach((r) => {
      const seg = r.kode.split('.');
      for (let k = 1; k < seg.length; k++) { const p = seg.slice(0, k).join('.'); if (done.has(p)) continue; done.add(p); rows += `<tr class="h${k}"><td>${p}</td><td colspan="5">${esc(akun.get(p) || '')}</td><td class="r" data-f="SUM({SUM:p:${p}})">${f2(tree.get(p))}</td></tr>`; }
      rows += `<tr class="h6" data-g="rek ${seg.slice(1).map((_, k) => 'p:' + seg.slice(0, k + 1).join('.')).join(' ')}"><td>${esc(r.kode)}</td><td colspan="5">${esc(r.uraian)}</td><td class="r" data-f="SUM({SUM:r:${esc(r.kode)}})">${f2(r._pagu)}</td></tr>`;
      r._groups.forEach((g) => {
        rows += `<tr class="g"><td></td><td colspan="5">[ # ] ${esc(g.nama || '-')}</td><td class="r">${f2(g.total)}</td></tr>`;
        if (g.sumber) rows += `<tr class="g2"><td></td><td colspan="6">Sumber Dana : ${esc(g.sumber)}</td></tr>`;
        gid++;
        rows += `<tr class="g" data-g="r:${esc(r.kode)}"><td></td><td colspan="5">[ - ] ${esc(g.ket || '-')}</td><td class="r" data-f="SUM({SUM:gi:${gid}})">${f2(g.total)}</td></tr>`;
        g.items.forEach((i) => { const kv = kVal(i.koef), h = +i.harga || 0, pp = +i.ppn || 0, tt = +i.total || 0; const fx = Math.abs(kv * h * (1 + pp / 100) - tt) < 1 ? `ROUND(${kv}*{c-2}*(1+{c-1}),2)` : Math.abs(kv * h - tt) < 1 ? `${kv}*{c-2}` : '';
          rows += `<tr data-g="gi:${gid}"><td></td><td class="it">${esc(i.uraian)}<div class="spk">Spesifikasi : ${esc(i.spek || '-')}</div></td><td>${esc(i.koef || '')}</td><td>${esc(i.satuan || '')}</td><td class="r">${f2(i.harga)}</td><td class="c">${nf(i.ppn)}%</td><td class="r"${fx ? ` data-f="${fx}"` : ''}>${f2(i.total)}</td></tr>`; });
      });
    });
    const st = EP.state.settings || {}, y0 = +y;
    const info = [['Urusan Pemerintahan', ORG.urusan], ['Bidang Urusan', ORG.bidang], ['Program', `${s.program_kode || ''} ${String(s.program_nama || '').toUpperCase()}`], ['Kegiatan', `${s.kegiatan_kode || ''} ${s.kegiatan_nama || ''}`], ['Organisasi', ORG.org], ['Unit Organisasi', ORG.org], ['Sub Kegiatan', `${s.kode} ${s.nama}`], ['SPM', '-'], ['Jenis Layanan', '-']]
      .concat(META.map((k) => [k, m[k] || '-'])).concat([y0 - 1, y0, y0 + 1].map((t) => ['Alokasi ' + t, t === y0 ? rpT(s._pagu) : m['Alokasi ' + t] || 'Rp 0,00']));
    const ind = [['Capaian Program', m['Capaian Program'], m['Capaian Program Target']], ['Masukan', 'Dana yang dibutuhkan', rpT(s._pagu)], ['Keluaran', m.Keluaran, m['Keluaran Target']], ['Hasil', m.Hasil, m['Hasil Target']]];
    const dpa = judul === 'DPA';
    return `<section class="pg">
      <table class="hd"><tr><td class="c"><b>${dpa ? 'DOKUMEN PELAKSANAAN ANGGARAN' : 'RENCANA KERJA DAN ANGGARAN'}<br>SATUAN KERJA PERANGKAT DAERAH</b></td><td rowspan="2" class="c" style="width:26%"><b>Formulir<br>${dpa ? 'DPA-BELANJA SKPD' : 'RKA-BELANJA SKPD'}</b></td></tr><tr><td class="c">${esc(st.nama_pemda || 'Pemerintah Kabupaten Bengkalis')} Tahun Anggaran ${esc(y)}${ver ? ' (' + esc(ver) + ')' : ''}</td></tr></table>
      <h5>Rincian ${dpa ? 'Dokumen Pelaksanaan' : ''} Anggaran Belanja Menurut Program dan Kegiatan Satuan Kerja Perangkat Daerah</h5>
      <table class="inf">${info.map(([k, v]) => `<tr><td style="width:24%">${esc(k)}</td><td style="width:2%">:</td><td>${esc(v)}</td></tr>`).join('')}</table>
      <h5>Indikator dan Tolok Ukur Kinerja Kegiatan</h5>
      <table class="bd"><tr><th style="width:16%">Indikator</th><th>Tolok Ukur Kinerja</th><th style="width:18%">Target Kinerja</th></tr>${ind.map(([a, b, c]) => `<tr><td>${esc(a)}</td><td>${esc(b || '-')}</td><td>${esc(c || '-')}</td></tr>`).join('')}</table>
      <h5>Rincian ${dpa ? 'Dokumen Pelaksanaan' : ''} Anggaran Belanja Kegiatan Satuan Kerja Perangkat Daerah</h5>
      <table class="bd rc"><thead><tr><th rowspan="2" style="width:15%">Kode Rekening</th><th rowspan="2">Uraian</th><th colspan="4">Rincian Perhitungan</th><th rowspan="2" style="width:13%">Jumlah (Rp)</th></tr>
        <tr><th style="width:12%">Koefisien</th><th style="width:8%">Satuan</th><th style="width:11%">Harga (Rp)</th><th style="width:5%">PPN</th></tr>
        <tr class="no"><td>1</td><td>2</td><td>3</td><td>4</td><td>5</td><td>6</td><td>7</td></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" class="c">Belum ada rincian belanja.</td></tr>'}<tr class="h1"><td colspan="6" class="r">Jumlah</td><td class="r" data-f="SUM({SUM:rek})">${f2(s._pagu)}</td></tr></tbody></table>
      <div class="ttd">Bengkalis, ............................ ${esc(y)}<br>Kepala ${esc(st.nama_instansi || 'Dinas Lingkungan Hidup')}<br><br><br><br><b><u>${esc(st.kepala_nama || '')}</u></b><br>${st.kepala_nip ? 'NIP. ' + esc(st.kepala_nip) : ''}</div>
    </section>`;
  }
  function docHtml(subs, y, judul, ver) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>${judul} ${y}</title><style>
      @page{size:A4 landscape;margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#000;margin:0}
      .pg{page-break-after:always}.pg:last-child{page-break-after:auto}
      table{border-collapse:collapse;width:100%}h5{text-align:center;font-size:10px;margin:12px 0 6px}
      .hd td{border:1px solid #000;padding:5px;font-size:10px}.inf td{padding:2px 3px;vertical-align:top}
      .bd th,.bd td{border:1px solid #000;padding:3px 4px;vertical-align:top}.bd th{text-align:center;font-weight:700;vertical-align:middle}
      .rc tr.no td{text-align:center;font-size:8px}.c{text-align:center}.r{text-align:right;white-space:nowrap}
      .rc tr.h1 td,.rc tr.h2 td,.rc tr.h3 td,.rc tr.h4 td,.rc tr.h5 td{font-weight:700}.rc tr.h6 td{font-weight:700}
      .rc tr.g td{font-weight:400}.rc tr.g2 td{font-style:normal}.rc td.it{padding-left:14px}.spk{color:#333;margin-top:1px}
      .rc tr{page-break-inside:avoid}.ttd{margin:20px 0 0 66%;text-align:left;line-height:1.15;page-break-inside:avoid}</style></head><body>
      ${subs.map((s) => docSub(s, y, judul, ver)).join('')}
      </body></html>`;
  }
  // langsung ke pratinjau; cakupan & judul dapat diganti dari bilah atas penampil
  function printDoc(subs, y, judul, ver, opt) {
    const o = opt || {}, st = { all: !o.cur, j: judul };
    const pick = () => (st.all ? o.all || subs : [o.cur]);
    const title = () => (st.j === 'DPA' ? 'Dokumen Pelaksanaan Anggaran' : 'Rencana Kerja dan Anggaran') + (!st.all && o.cur ? ' — ' + o.cur.nama : '');
    const ctl = `${o.cur && o.all ? `<label>Cakupan <select id="dp-c"><option value="1">Sub kegiatan ini</option><option value="all">Semua sub kegiatan (${o.all.length})</option></select></label>` : ''}
      <label>Judul <select id="dp-j"><option value="DPA">DPA</option><option value="RKA">RKA</option></select></label>`;
    EP.docViewer({
      title: title(), sub: `TA ${y}${ver ? ' ' + ver : ''} · A4 landscape`, controls: ctl,
      render: () => docHtml(pick(), y, st.j, ver), fileName: () => `${st.j} Tahun ${y}${ver ? ' ' + ver : ''}${pick().length === 1 ? ' ' + pick()[0].kode : ''}`, onXls: (d, raw, name) => (EP.htmlToXlsx ? EP.htmlToXlsx(raw, name) : exportXlsx(pick(), y, st.j, ver)),
      onMount: (v) => {
        const re = () => { v.set(docHtml(pick(), y, st.j, ver)); const t = v.el.querySelector('.dv-tt .t'); if (t) t.textContent = `${st.j} Tahun ${y}${ver ? ' ' + ver : ''}${pick().length === 1 ? ' ' + pick()[0].kode : ''}`; v.sub(`TA ${y}${ver ? ' ' + ver : ''} · ${pick().length} sub kegiatan · A4 landscape`); };
        const c = v.el.querySelector('#dp-c'); if (c) c.onchange = () => { st.all = c.value === 'all'; re(); };
        v.el.querySelector('#dp-j').onchange = (e) => { st.j = e.target.value; re(); };
        v.sub(`TA ${y}${ver ? ' ' + ver : ''} · ${pick().length} sub kegiatan · A4 landscape`);
      }
    });
  }
  function exportXlsx(subs, y, judul, ver) {
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    const wb = XLSX.utils.book_new(), akun = new Map(D.akun.map((a) => [a.kode, a.uraian]));
    subs.forEach((s) => {
      const m = s.meta || {}, aoa = [[(judul === 'DPA' ? 'DOKUMEN PELAKSANAAN ANGGARAN' : 'RENCANA KERJA DAN ANGGARAN') + ' SATUAN KERJA PERANGKAT DAERAH'], ['Tahun Anggaran ' + y + (ver ? ' ' + ver : '')], [],
        ['Program', `${s.program_kode} ${s.program_nama}`], ['Kegiatan', `${s.kegiatan_kode} ${s.kegiatan_nama}`], ['Sub Kegiatan', `${s.kode} ${s.nama}`]].concat(META.map((k) => [k, m[k] || ''])).concat([
        ['Keluaran', m.Keluaran || '', m['Keluaran Target'] || ''], ['Hasil', m.Hasil || '', m['Hasil Target'] || ''], [], ['Kode Rekening', 'Uraian', 'Koefisien', 'Satuan', 'Harga (Rp)', 'PPN (%)', 'Jumlah (Rp)']]);
      const done = new Set(), sum = new Map();
      s._reks.forEach((r) => { const seg = r.kode.split('.'); for (let k = 1; k < seg.length; k++) { const p = seg.slice(0, k).join('.'); sum.set(p, (sum.get(p) || 0) + r._pagu); } });
      s._reks.slice().sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true })).forEach((r) => {
        const seg = r.kode.split('.');
        for (let k = 1; k < seg.length; k++) { const p = seg.slice(0, k).join('.'); if (!done.has(p)) { done.add(p); aoa.push([p, akun.get(p) || '', '', '', '', '', sum.get(p)]); } }
        aoa.push([r.kode, r.uraian, '', '', '', '', r._pagu]);
        r._groups.forEach((g) => { aoa.push(['', '[#] ' + (g.nama || '-') + (g.sumber ? ' (Sumber Dana: ' + g.sumber + ')' : ''), '', '', '', '', g.total]); g.items.forEach((i) => aoa.push(['', i.uraian + (i.spek ? ' — Spesifikasi: ' + i.spek : ''), i.koef || '', i.satuan || '', +i.harga || 0, +i.ppn || 0, +i.total || 0])); });
      });
      aoa.push(['', 'Jumlah', '', '', '', '', s._pagu]);
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [22, 70, 22, 16, 16, 8, 18].map((w) => ({ wch: w }));
      XLSX.utils.book_append_sheet(wb, ws, s.kode.slice(-31));
    });
    XLSX.writeFile(wb, `${judul}_${y}${ver ? '_' + ver.replace(/\W+/g, '') : ''}_${subs.length === 1 ? subs[0].kode + '_' : ''}${EP.stamp()}.xlsx`);
  }

  /* ---------- Rekap RKA: Resume, Rekap Program/Kegiatan, Rekap Rekening (format Rekap RKA SKPD) ---------- */
  const mkSnap = (subs, reks, tot) => {
    const rs = new Map(); reks.forEach((r) => (rs.get(r.sub_id) || rs.set(r.sub_id, []).get(r.sub_id)).push(r));
    const m = new Map();
    subs.forEach((s) => { const rk = new Map(); (rs.get(s.id) || []).forEach((r) => { const o = rk.get(r.kode) || { kode: r.kode, uraian: r.uraian, pagu: 0 }; o.pagu += tot.get(r.id) || 0; rk.set(r.kode, o); }); m.set(s.kode, { s, pagu: [...rk.values()].reduce((a, r) => a + r.pagu, 0), reks: rk }); });
    return m;
  };
  const sumTot = (items) => { const t = new Map(); items.forEach((i) => t.set(i.rek_id, (t.get(i.rek_id) || 0) + (+i.total || 0))); return t; };
  async function fetchSnap(p) {
    const subs = await pageAll(() => EP.sb.from(C.sub).select('*').eq('tahun', +p.t).eq('versi', p.v).order('id'));
    const ids = subs.map((s) => s.id), reks = ids.length ? await pageAll(() => EP.sb.from(C.rek).select('*').in('sub_id', ids).order('id')) : [], rids = reks.map((r) => r.id), items = [];
    for (let i = 0; i < rids.length; i += 150) items.push(...await pageAll(() => EP.sb.from(C.item).select('rek_id,total').in('rek_id', rids.slice(i, i + 150)).order('id')));
    return mkSnap(subs, reks, sumTot(items));
  }
  // klasifikasi Resume berdasarkan kode/nama rekening (perkiraan; periksa terhadap resume resmi)
  const RES = [['pns', 'Belanja Gaji dan Tunjangan PNS'], ['pw', 'Belanja Gaji PPPK Penuh Waktu'], ['pt', 'Belanja Gaji PPPK Paruh Waktu'], ['out', 'Belanja Gaji Tenaga Outsourcing'], ['bbm', 'Belanja BBM dan Pemeliharaan Kendaraan'], ['sek', 'Belanja Kesekretariatan'], ['prg', 'Belanja Program dan Kegiatan']];
  const resKey = (s, r) => {
    const u = String(r.uraian || ''), k = String(r.kode || ''), sn = String(s.nama || '');
    if (/PPPK PW|Paruh Waktu/i.test(u)) return 'pt';
    if (/PPPK/i.test(u) && /^5\.1\.01/.test(k)) return 'pw';
    if (/^5\.1\.01/.test(k) || /Gaji dan Tunjangan ASN/i.test(sn)) return 'pns';
    if (/^5\.1\.02\.02\.001/.test(k) && /Jasa Tenaga (Administrasi|Kebersihan|Keamanan|Supir|Teknisi|Laboratorium)/i.test(u)) return 'out';
    if (/Kendaraan/i.test(sn) || /Bahan Bakar|BBM/i.test(u)) return 'bbm';
    return /^2\.11\.01\./.test(s.kode) ? 'sek' : 'prg';
  };
  const rkCss = (land) => `@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#000;margin:0}
    table{border-collapse:collapse;width:100%}.hd td{border:1px solid #000;padding:5px;font-size:10px;text-align:center}.inf td{padding:2px 3px;vertical-align:top;font-size:9px}h5{text-align:center;font-size:10px;margin:8px 0 6px}
    .bd th,.bd td{border:1px solid #000;padding:3px 4px;vertical-align:top}.bd th{text-align:center;font-weight:700;vertical-align:middle;background:#fff}.bd tr.no td{text-align:center;font-size:8px}
    .r{text-align:right;white-space:nowrap}.c{text-align:center}.bd tr.b td{font-weight:700}.bd tr{page-break-inside:avoid}.ttd{margin:18px 0 0 62%;text-align:left;line-height:1.15;page-break-inside:avoid}`;
  const rkHead = (y, ver, formulir) => { const st = EP.state.settings || {}; return `<table class="hd"><tr><td><b>${C.main ? 'RENCANA KERJA DAN ANGGARAN' : 'DOKUMEN PELAKSANAAN ANGGARAN'}<br>SATUAN KERJA PERANGKAT DAERAH</b><br>${esc(st.nama_pemda || 'Pemerintah Kabupaten Bengkalis')} Tahun Anggaran ${isPer(ver) ? 'Perubahan ' : ''}${esc(y)}</td><td style="width:22%"><b>Formulir<br>${formulir}</b></td></tr></table>
      <table class="inf"><tr><td style="width:10%">Organisasi</td><td style="width:2%">:</td><td>${esc(ORG.org)}</td></tr></table>`; };
  const rkTtd = (y) => { const st = EP.state.settings || {}; return `<div class="ttd">Bengkalis, ............................ ${esc(y)}<br>KEPALA ${esc(String(st.nama_instansi || 'Dinas Lingkungan Hidup').toUpperCase())}<br>${esc(String(st.nama_pemda || 'Kabupaten Bengkalis').replace(/^Pemerintah\s+/i, '').toUpperCase())}<br><br><br><br><b><u>${esc(st.kepala_nama || '')}</u></b><br>${st.kepala_nip ? 'NIP. ' + esc(st.kepala_nip) : ''}</div>`; };
  const dif = (a, b) => f2((a || 0) - (b || 0));
  function rekapDoc(fmt, A, B, y, ver) {
    const two = !!B, lblA = two ? 'Pagu APBDP<br>Perubahan<br>Tahun ' + y : 'Pagu Anggaran<br>Tahun ' + y, lblB = 'Pagu APBD<br>Pergeseran<br>Tahun ' + y;
    const keys = [...new Set([...(B ? B.keys() : []), ...A.keys()])].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
    const va = (k) => (A.get(k) ? A.get(k).pagu : 0), vb = (k) => (B && B.get(k) ? B.get(k).pagu : 0), sx = (k) => (A.get(k) || B.get(k)).s;
    let body = '', cols = 0, land = true, title = 'REKAPITULASI ANGGARAN BELANJA BERDASARKAN PROGRAM DAN KEGIATAN', frm = 'Rekap ' + LB + ' SKPD';
    const nums = (a, b) => (two ? `<td class="r">${f2(b)}</td>` : '') + `<td class="r">${f2(a)}</td>` + (two ? `<td class="r">${dif(a, b)}</td>` : '');
    if (fmt === 'resume') {
      land = false; title = 'REKAPITULASI ' + LB + '-SKPD ' + (isPer(ver) ? 'APBD PERUBAHAN ' : 'APBD ') + 'TAHUN ANGGARAN ' + y; cols = two ? 6 : 4;
      const ca = new Map(RES.map(([k]) => [k, 0])), cb = new Map(ca);
      keys.forEach((k) => { [[A, ca], [B, cb]].forEach(([S, C]) => { const e = S && S.get(k); if (e) e.reks.forEach((r) => { const c = resKey(e.s, r); C.set(c, C.get(c) + r.pagu); }); }); });
      const ta = keys.reduce((a, k) => a + va(k), 0), tb = keys.reduce((a, k) => a + vb(k), 0);
      body = `<tr class="b"><td class="c">1</td><td colspan="2">PAGU KESELURUHAN</td>${nums(ta, tb)}${two ? '<td></td>' : ''}</tr><tr><td></td><td colspan="${two ? 6 : 4}"> Terdiri dari :</td></tr>` +
        RES.map(([k, n], i) => { const a = ca.get(k), b = cb.get(k); return `<tr><td></td><td class="c" style="width:4%">${'abcdefg'[i]})</td><td>${n}</td>${nums(a, b)}${two ? `<td class="c">${a === b ? '' : a > b ? '( + )' : '( - )'}</td>` : ''}</tr>`; }).join('');
      body = `<table class="bd"><thead><tr><th rowspan="2" style="width:5%">NO.</th><th rowspan="2" colspan="2">URAIAN</th>${two ? `<th>PAGU APBD</th>` : ''}<th>${two ? 'PAGU APBD-P' : 'PAGU'}</th>${two ? '<th rowspan="2">Bertambah /<br>Berkurang</th><th rowspan="2" style="width:7%">KET.</th>' : ''}</tr><tr>${two ? `<th>TAHUN ${y}</th>` : ''}<th>TAHUN ${y}</th></tr></thead><tbody>${body}</tbody></table>`;
      return `<!doctype html><html><head><meta charset="utf-8"><title>Resume ${LB}</title><style>${rkCss(false)}</style></head><body><section class="pg">${rkHead(y, ver, 'Rekap ' + LB + ' SKPD')}<h5>${title}</h5>${body}${rkTtd(y)}</section></body></html>`;
    }
    if (fmt === 'rek') {
      land = false; title = 'REKAPITULASI ANGGARAN BELANJA BERDASARKAN PROGRAM DAN KEGIATAN'; frm = 'REKAP ' + LB + '-SKPD';
      let ta = 0, tb = 0;
      keys.forEach((k) => {
        const a = A.get(k), b = B && B.get(k), s = (a || b).s; ta += va(k); tb += vb(k);
        body += `<tr class="b"><td>${esc(k)}</td><td>${esc(s.nama || '')}</td>${nums(va(k), vb(k))}</tr>`;
        [...new Set([...(b ? b.reks.keys() : []), ...(a ? a.reks.keys() : [])])].sort((x, z) => x.localeCompare(z, 'id', { numeric: true })).forEach((rk) => {
          const ra = a && a.reks.get(rk), rb = b && b.reks.get(rk); body += `<tr><td>${esc(rk)}</td><td>${esc((ra || rb).uraian || '')}</td>${nums(ra ? ra.pagu : 0, rb ? rb.pagu : 0)}</tr>`;
        });
        body += '<tr><td colspan="' + (two ? 5 : 3) + '" style="border:0;height:5px"></td></tr>';
      });
      body += `<tr class="b"><td colspan="2" class="c">JUMLAH KESELURUHAN</td>${nums(ta, tb)}</tr>`;
      return `<!doctype html><html><head><meta charset="utf-8"><title>Rekap Rekening ${LB}</title><style>${rkCss(false)}</style></head><body><section class="pg">${rkHead(y, ver, frm)}<h5>${title}</h5>
        <table class="bd"><thead><tr><th style="width:20%">Kode Rekening<br>Sub Kegiatan/<br>Sub Rincian Belanja</th><th>Uraian</th>${two ? '<th style="width:15%">Sebelum<br>Perubahan<br>(Rp)</th>' : ''}<th style="width:15%">${two ? 'Sesudah<br>Perubahan<br>(Rp)' : 'Pagu<br>(Rp)'}</th>${two ? '<th style="width:14%">Bertambah /<br>(Berkurang)<br>(Rp)</th>' : ''}</tr>
        <tr class="no"><td>1</td><td>2</td>${two ? '<td>3</td><td>4</td><td>5</td>' : '<td>3</td>'}</tr></thead><tbody>${body}</tbody></table>${rkTtd(y)}</section></body></html>`;
    }
    // Rekap Program / Kegiatan / Sub Kegiatan
    const P = new Map(), KG = new Map();
    keys.forEach((k) => { const s = sx(k), sg = k.split('.'), pk = sg.slice(0, 3).join('.'), kk = sg.slice(0, 5).join('.');
      const p = P.get(pk) || P.set(pk, { k: pk, nama: s.program_nama, a: 0, b: 0, kg: [] }).get(pk); p.a += va(k); p.b += vb(k);
      let g = KG.get(kk); if (!g) { g = { k: kk, nama: s.kegiatan_nama, a: 0, b: 0, subs: [], p }; KG.set(kk, g); p.kg.push(g); } g.a += va(k); g.b += vb(k); g.subs.push(k); });
    const tA = keys.reduce((a, k) => a + va(k), 0), tB = keys.reduce((a, k) => a + vb(k), 0), nc = two ? 3 : 1;
    const cd = (c) => ['', '', '', '', ''].map((_, i) => `<td class="c">${esc(c[i] || '')}</td>`).join('');
    const rw = (c, nm, ind, tg, a, b, cls) => `<tr class="${cls || ''}">${cd(c)}<td>${nm}</td><td>${ind}</td><td class="c">${tg}</td>${nums(a, b)}<td></td></tr>`;
    body = `<tr class="b"><td class="c">2</td><td colspan="4"></td><td>URUSAN PEMERINTAHAN WAJIB YANG TIDAK BERKAITAN DENGAN PELAYANAN DASAR</td><td></td><td></td>${nums(tA, tB)}<td></td></tr>` + rw(['2', '11'], 'URUSAN PEMERINTAHAN BIDANG<br>LINGKUNGAN HIDUP', '', '', tA, tB, 'b');
    [...P.values()].sort((a, b) => a.k.localeCompare(b.k, 'id', { numeric: true })).forEach((p) => {
      const pg = p.k.split('.'); body += rw(pg.slice(0, 3), esc(String(p.nama || '').toUpperCase()), '', '', p.a, p.b, 'b');
      p.kg.sort((a, b) => a.k.localeCompare(b.k, 'id', { numeric: true })).forEach((g) => {
        const kg = g.k.split('.'); body += rw([kg[0], kg[1], kg[2], kg[3] + '.' + kg[4]], esc(g.nama || ''), '', '', g.a, g.b, 'b');
        g.subs.forEach((k) => { const s = sx(k), m = s.meta || {}, sg = k.split('.'); body += rw([sg[0], sg[1], sg[2], sg[3] + '.' + sg[4], sg[5]], esc(s.nama || ''), esc(m.Keluaran || ''), esc(m['Keluaran Target'] || ''), va(k), vb(k)); });
      });
    });
    return `<!doctype html><html><head><meta charset="utf-8"><title>Rekap ${LB}</title><style>${rkCss(true)}</style></head><body><section class="pg">${rkHead(y, ver, 'Rekap ' + LB + ' SKPD')}<h5>${title}</h5>
      <table class="bd"><thead><tr><th colspan="5" rowspan="2" style="width:11%">Kode</th><th rowspan="2">Uraian</th><th rowspan="2" style="width:17%">Indikator<br>Kinerja</th><th rowspan="2" style="width:8%">Target<br>Kinerja</th><th colspan="${nc}">Pagu Anggaran</th><th rowspan="2" style="width:8%">Keterangan</th></tr>
      <tr>${two ? `<th style="width:11%">${lblB}</th>` : ''}<th style="width:11%">${lblA}</th>${two ? '<th style="width:10%">Bertambah /<br>Berkurang</th>' : ''}</tr></thead><tbody>${body}</tbody></table>${rkTtd(y)}</section></body></html>`;
  }
  if (C.main) { EP.rekapDoc = rekapDoc; EP.rekapSnap = mkSnap; }
  function openRekap(per) {
    const L = perList(), K = (p) => p.t + '|' + p.v, isP = (v) => isPer(v), base = L.find((p) => p.t === per.t && !p.v), pv = L.find((p) => p.t === per.t && isP(p.v));
    const st = { f: 'prog', a: K(isP(per.v) ? per : pv || per), b: isP(per.v) ? (base ? K(base) : '') : pv ? K(per) : '' }, cache = new Map();
    const snapD = () => mkSnap(D.subs, D.reks, sumTot(D.items));
    const snapOf = async (key) => { if (!key) return null; if (cache.has(key)) return cache.get(key); const [t, ...vr] = key.split('|'); const sn = key === D.y ? snapD() : await fetchSnap({ t, v: vr.join('|') }); cache.set(key, sn); return sn; };
    const opt = (sel, none) => (none ? '<option value="">— tanpa pembanding —</option>' : '') + L.map((p) => `<option value="${esc(K(p))}"${K(p) === sel ? ' selected' : ''}>${esc(perLbl(p))}</option>`).join('');
    const FM = { resume: 'Resume', prog: 'Rekap Program/Kegiatan', rek: 'Rekap Rekening' };
    const ctl = `<label>Format <select id="rp-f">${Object.entries(FM).map(([k, n]) => `<option value="${k}"${k === st.f ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Sesudah <select id="rp-a">${opt(st.a)}</select></label><label>Sebelum <select id="rp-b">${opt(st.b, true)}</select></label>`;
    const build2 = async () => { const [A, B] = await Promise.all([snapOf(st.a), snapOf(st.b)]); const [t, ...vr] = st.a.split('|'); return rekapDoc(st.f, A, B, t, vr.join('|')); };
    const nm = () => `${FM[st.f]} ${LB} ${st.a.replace('|', ' ').trim()}`;
    let ref = null;
    EP.docViewer({
      title: 'Rekap ' + LB, sub: 'Memuat…', controls: ctl, render: () => '<html><body style="font:13px Arial;padding:24px">Memuat…</body></html>', fileName: () => nm(),
      onXls: (d, raw, name) => (EP.htmlToXlsx ? EP.htmlToXlsx(raw, name) : EP.toast('Ekspor Excel belum tersedia.', true)),
      onMount: (v) => {
        ref = v;
        const re = async () => { try { v.set(await build2()); const t = v.el.querySelector('.dv-tt .t'); if (t) t.textContent = nm(); v.sub(`${FM[st.f]} · ${st.b ? 'dengan pembanding' : 'tanpa pembanding'}`); } catch (e) { EP.toast(e.message, true); } };
        v.el.querySelector('#rp-f').onchange = (e) => { st.f = e.target.value; re(); };
        v.el.querySelector('#rp-a').onchange = (e) => { st.a = e.target.value; re(); };
        v.el.querySelector('#rp-b').onchange = (e) => { st.b = e.target.value; re(); };
        re();
      }
    });
  }
  const isPer = (v) => /perubahan|^p$|-p$/i.test(v || '');

  EP.views[C.route] = async function (view) {
    const per = curPer(), y = per.t, key = per.t + '|' + per.v, yl = perLbl(per); V.per = per;
    // pilihan tahun kanan atas → tahun & versi RKA
    const ysel = document.getElementById('year-sel'), padd = document.getElementById('per-add');
    if (ysel) { ysel.innerHTML = perList().map((p) => `<option value="${esc(p.t + '|' + p.v)}">${esc(perLbl(p))}</option>`).join(''); ysel.value = key; }
    if (padd) { if (SH.pt == null) SH.pt = padd.title; padd.title = ADD_TITLE; padd.classList.toggle('hidden', !EP.can('admin')); }
    if (!D.ok || D.y !== key) { view.innerHTML = '<div class="card" style="padding:24px">Memuat ' + LB + '…</div>'; await load(key); }
    if (!D.ok) { view.innerHTML = `<div class="card" style="padding:24px"><b>Data ${LB} belum dapat dimuat.</b><div class="muted">${esc(D.err)}</div></div>`; return; }
    const ed = EP.canEdit();
    view.innerHTML = `${CSS}<div class="md-stack"><div class="card card-b" id="rk-main"></div></div><div class="card isi-detail re-panel" id="rk-panel" style="display:none"></div>`;
    view.classList.add('re-layout');
    const main = view.querySelector('#rk-main');
    let P = [], S = [];
    const btn = (a, id, ic, t, cls) => `<button class="sp-ab${cls ? ' ' + cls : ''}" data-a="${a}" data-id="${esc(id)}" title="${t}">${EP.icon(ic)}</button>`;
    const inner = (r, head) => {
      const rows = r._groups.map((g, gi) => `<tr class="g"><td>${esc(g.nama || '-')}${g.ket && g.ket !== '-' ? `<div class="sp">${esc(g.ket)}</div>` : ''}${g.sumber ? `<div class="sp">Sumber Dana: ${esc(g.sumber)}</div>` : ''}</td><td></td><td></td><td></td><td class="n">${f2(g.total)}</td>
          <td class="sp-act">${ed ? btn('add-g', r.id + ':' + gi, 'plus', 'Tambah rincian pada kelompok ini') + btn('ed-g', r.id + ':' + gi, 'edit', 'Edit kelompok') + btn('del-g', r.id + ':' + gi, 'trash', 'Hapus kelompok', 'del') : ''}</td></tr>`
        + g.items.map((i) => `<tr class="i"><td>${esc(i.uraian)}<div class="sp">Spesifikasi: ${esc(i.spek || '-')}</div></td><td>${esc(i.koef || '')}</td><td>${esc(i.satuan || '')}</td><td class="n">${f2(i.harga)}${+i.ppn ? `<div class="sp">PPN ${esc(nf(i.ppn))}%</div>` : ''}</td><td class="n">${f2(i.total)}</td>
          <td class="sp-act">${ed ? btn('ed-i', i.id, 'edit', 'Edit rincian') + btn('del-i', i.id, 'trash', 'Hapus rincian', 'del') : ''}</td></tr>`).join('')).join('');
      return `<table class="rk-in"><thead><tr><th>Rincian Belanja / Rincian Objek Belanja</th><th>Koefisien</th><th>Satuan</th><th class="n">Harga Satuan (Rp)</th><th class="n">Total (Rp)</th><th class="sp-act">${ed ? btn('add-r', r.id, 'plus', 'Tambah rincian') : ''}</th></tr></thead>
        <tbody>${head ? `<tr class="rk-hd"><td colspan="4"><b>${esc(r.kode)}</b> ${esc(r.uraian)}<div class="sp">Anggaran (jumlah rincian)</div></td><td class="n"><b>Rp ${f2(r._pagu)}</b></td><td class="sp-act"></td></tr>` : ''}${rows || '<tr><td colspan="6" class="muted" style="text-align:center;padding:12px">Belum ada rincian belanja.</td></tr>'}</tbody></table>`;
    };
    const draw = () => {
      P = build(); S = P.flatMap((p) => p.subs);
      const qs = V.q.trim().toLowerCase();
      const has = (...a) => a.some((x) => x && String(x).toLowerCase().includes(qs));
      const subHit = (s) => has(s.kode, s.nama, s.program_nama, s.kegiatan_nama);
      const rekHit = (r) => has(r.kode, r.uraian) || r._items.some((i) => has(i.uraian, i.spek, i.grp, i.ket));
      const hit = (s) => !qs || subHit(s) || s._reks.some(rekHit);
      const L = S.filter(hit);
      if (!L.some((s) => s.id === V.sub)) V.sub = L.length ? L[0].id : null;
      const ix = L.findIndex((s) => s.id === V.sub), s = L[ix];
      const top = `<div class="rk-top">${ed ? `<button class="btn sm primary" id="rk-add">${EP.icon('plus')} Tambah ▾</button>` : ''}${ed && !C.main ? `<button class="btn sm" id="rk-cp" title="Salin data RKA periode ini ke DPA">${EP.icon('file')} Salin dari RKA</button>` : ''}<span class="muted" style="font-size:12px">${S.length} sub kegiatan</span><div class="grow" style="flex:1"></div>
        <button class="btn sm" id="rk-xls">${EP.icon('download')} Ekspor</button><button class="btn sm" id="rk-prt">${EP.icon('print')} Cetak ▾</button></div>`;
      if (!s) { main.innerHTML = top + `<p class="muted" style="padding:20px 0">${qs ? 'Tidak ada sub kegiatan yang cocok.' : `Belum ada ${LB} ${esc(yl)}. ${C.main ? 'Klik “+ Tambah” untuk menambah program / sub kegiatan.' : 'Klik “Salin dari RKA” untuk menyalin data RKA periode ini, atau “+ Tambah” untuk mengisi manual.'}`}</p>`; return bind(); }
      let tA = 0;
      const RS = !qs || subHit(s) ? s._reks : s._reks.filter(rekHit);
      s._reks.forEach((r) => { tA += r._pagu; });
      const rows = RS.map((r) => {
        const v = volOf(r), k = s._reks.indexOf(r);
        return `<tr class="rw" data-r="${r.id}"><td class="c" style="color:var(--muted)">${k + 1}</td><td class="u"><b>${esc(r.uraian)}</b><div class="k">${esc(r.kode)}</div></td>
          <td class="r">${f2(r._pagu)}</td><td class="r">${v.v == null ? '-' : nf(v.v)}<div class="sat">${esc(v.sat)}</div></td>
          <td class="c"><button class="sk-ed" data-er="${r.id}" title="${ed ? 'Edit rekening belanja' : 'Lihat rekening belanja'}">${EP.icon('edit')}</button></td></tr>`;
      }).join('');
      main.innerHTML = top + `<div class="sk-bar"><button class="sk-nav" id="sk-prev"${ix === 0 ? ' disabled' : ''} title="Sub kegiatan sebelumnya">‹</button>
          <select class="sk-pick" id="sk-sub">${L.map((x) => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${esc(x.nama)}</option>`).join('')}</select>
          <button class="sk-nav" id="sk-next"${ix === L.length - 1 ? ' disabled' : ''} title="Sub kegiatan berikutnya">›</button>
          <button class="btn sm" id="rk-es" title="${ed ? 'Edit sub kegiatan' : 'Lihat sub kegiatan'}" style="height:40px">${EP.icon('edit')} Sub Kegiatan</button>
</div>
        <div class="muted" style="font-size:12px;margin:-4px 0 10px">${esc(s.kode)} · Program ${esc(s.program_kode || '')} · Kegiatan ${esc(s.kegiatan_kode || '')} ${esc(s.kegiatan_nama || '')}</div>
        <div class="sk-wrap"><table class="sk-tbl skr"><thead><tr><th style="width:44px">No.</th><th style="min-width:300px">Kode Rekening / Uraian</th><th style="width:18%">Anggaran (Rp)</th><th style="width:14%">Volume</th><th style="width:46px"></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="5" class="muted c" style="padding:20px">${s._reks.length ? 'Tidak ada rekening yang cocok.' : 'Belum ada rekening belanja.'}</td></tr>`}</tbody>
          <tfoot><tr><td></td><td>Jumlah sub kegiatan</td><td class="r">${f2(tA)}</td><td></td><td></td></tr></tfoot></table></div>
        <p class="muted" style="font-size:12px;margin:8px 0 0">Klik tombol edit untuk membuka rekening beserta rincian belanjanya. Volume = jumlah koefisien rincian (bila satuannya seragam).</p>`;
      bind(L, ix, s);
    };
    const bind = (L, ix, s) => {
      const $ = (x) => main.querySelector(x);
      $('#rk-xls').onclick = () => scope('Ekspor', s, exportXlsx);
      if ($('#rk-cp')) $('#rk-cp').onclick = async () => {
        const b = $('#rk-cp'), RK = { sub: 'ep_rka_sub', rek: 'ep_rka_rek', item: 'ep_rka_item' };
        try {
          b.disabled = true;
          const src = await q(EP.sb.from(RK.sub).select('id').eq('tahun', +per.t).eq('versi', per.v).limit(1));
          if (!src.length) { EP.toast('RKA ' + yl + ' belum ada, tidak ada yang dapat disalin.', true); b.disabled = false; return; }
          const msg = S.length ? `DPA ${yl} sudah berisi ${S.length} sub kegiatan. Menyalin ulang akan MENGGANTI seluruh isi DPA ${yl} (termasuk perubahan manual) dengan data RKA ${yl}. Lanjutkan?` : `Salin seluruh data RKA ${yl} ke DPA ${yl}? Setelah disalin, DPA dapat diubah tanpa memengaruhi RKA.`;
          if (!confirm(msg)) { b.disabled = false; return; }
          b.textContent = 'Menyalin…';
          if (S.length) await q(EP.sb.from(C.sub).delete().eq('tahun', +per.t).eq('versi', per.v));
          const n = await copyPer({ t: per.t, v: per.v }, { t: per.t, v: per.v }, RK);
          EP.toast(n + ' sub kegiatan disalin dari RKA ' + yl);
          D.ok = false; EP.route();
        } catch (e) { EP.toast(e.message, true); b.disabled = false; }
      };
      $('#rk-prt').onclick = (ev) => {
        ev.stopPropagation();
        // RKA & DPA periode ini; RKA-P & DPA-P bila ada versi Perubahan pada tahun yang sama
        const isP = (v) => /perubahan|^p$|-p$/i.test(v || ''), base = perList().find((p) => p.t === y && !p.v), pv = perList().find((p) => p.t === y && isP(p.v));
        const go = (j, pp) => () => { if (pp.t === per.t && pp.v === per.v) return printDoc(s ? [s] : S, y, j, per.v, s ? { cur: s, all: S } : { all: S }); V.pend = j; V.per = pp; V.sub = null; V.sel = null; EP.route(); };
        const cp = isP(per.v) ? (base || per) : per;
        const items = C.main ? [{ label: 'RKA', fn: go('RKA', cp) }, { label: 'DPA', fn: go('DPA', cp) }].concat(pv ? [{ label: 'RKA-P', fn: go('RKA', pv) }, { label: 'DPA-P', fn: go('DPA', pv) }] : []) : [{ label: 'DPA', fn: go('DPA', cp) }].concat(pv ? [{ label: 'DPA-P', fn: go('DPA', pv) }] : []);
        EP.dropMenu($('#rk-prt'), items.concat([{ label: 'Rekap ' + LB, fn: () => openRekap(per) }]));
      };
      if ($('#rk-add')) $('#rk-add').onclick = (e) => { e.stopPropagation(); EP.dropMenu($('#rk-add'), [{ label: '+ Program', fn: () => addSub('program') }, { label: '+ Sub Kegiatan', fn: () => addSub('sub') }].concat(s ? [{ label: '+ Rekening Belanja', fn: () => addRek(s) }] : [])); };
      if (V.pend) { const j = V.pend; V.pend = null; setTimeout(() => printDoc(s ? [s] : S, y, j, per.v, s ? { cur: s, all: S } : { all: S }), 0); }
      if (!s) return;
      $('#sk-prev').onclick = () => { V.sub = L[ix - 1].id; draw(); };
      $('#sk-next').onclick = () => { V.sub = L[ix + 1].id; draw(); };
      $('#sk-sub').onchange = (e) => { V.sub = +e.target.value; draw(); };
      $('#rk-es').onclick = () => { V.sel = 's' + s.id; drawPanel(); };
      main.querySelector('.skr tbody').addEventListener('click', (e) => {
        const eb = e.target.closest('[data-er]'); if (eb) { V.sel = 'r' + eb.dataset.er; drawPanel(); return; }
        if (e.target.closest('[data-a]')) return onAct(e);
      });
    };
    const scope = (what, s, fn) => EP.modal({
      title: what + ' RKA/DPA', size: 'sm',
      body: `<div class="field"><label>Cakupan</label><select class="input" id="sc-c">${s ? `<option value="1">Sub kegiatan ini: ${esc(s.nama)}</option>` : ''}<option value="all">Semua sub kegiatan ${LB} ${esc(yl)} (${S.length})</option></select></div>
        <div class="field"><label>Judul dokumen</label><select class="input" id="sc-j"><option value="DPA">DPA — Dokumen Pelaksanaan Anggaran</option><option value="RKA">RKA — Rencana Kerja dan Anggaran</option></select></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="sc-ok">${what}</button>`,
      onMount: (m) => { m.el.querySelector('#sc-ok').onclick = () => { const c = m.el.querySelector('#sc-c').value, j = m.el.querySelector('#sc-j').value; m.close(); fn(c === 'all' ? S : [s], y, j, per.v); }; }
    });

    const reload = async () => { await load(key); draw(); drawPanel(); };
    const run = async (fn, okMsg) => { try { await fn(); if (okMsg) EP.toast(okMsg); await reload(); } catch (e) { EP.toast(e.message, true); } };
    const findRek = (id) => D.reks.find((r) => r.id === +id), findSub = (id) => D.subs.find((s) => s.id === +id), findItem = (id) => D.items.find((i) => i.id === +id);
    const grpOf = (key) => { const [rid, gi] = String(key).split(':'); const r = findRek(rid); return { r, g: r && r._groups[+gi] }; };
    const ask = (title, msg, fn) => EP.modal({ title, body: `<p style="margin:0">${msg}</p>`, foot: `<button class="btn" data-close>Batal</button><button class="btn danger-solid" id="rk-yes">Hapus</button>`,
      onMount: (m) => { m.el.querySelector('#rk-yes').onclick = async () => { m.close(); await run(fn, 'Terhapus'); }; } });
    const fieldsHtml = (fields) => `<div class="rk-f">${fields.map((f) => f.sec ? `<div class="sec">${esc(f.sec)}</div>` : `<div class="${f.w ? 'w' : ''}"><label>${esc(f.l)}</label>${f.opts ? `<select class="input" data-k="${f.k}"${f.dis ? ' disabled' : ''}>${f.opts.map((o) => `<option value="${esc(o[0])}"${String(o[0]) === String(f.v ?? '') ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`
      : f.ta ? `<textarea class="input" rows="2" data-k="${f.k}"${f.dis ? ' disabled' : ''}>${esc(f.v ?? '')}</textarea>` : `<input class="input" data-k="${f.k}" value="${esc(f.v ?? '')}"${f.list ? ` list="${f.list}"` : ''}${f.ro || f.dis ? ' readonly' : ''}${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>`}${f.after || ''}</div>`).join('')}</div>`;
    const valOf = (root) => { const o = {}; root.querySelectorAll('[data-k]').forEach((el) => (o[el.dataset.k] = el.value.trim())); return o; };
    const form = (title, fields, onSave, extra) => EP.modal({
      title, size: 'lg', body: `${fieldsHtml(fields)}${extra || ''}<div class="err" id="rk-e"></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="rk-ok">Simpan</button>`,
      onMount: (m) => {
        m.el.querySelector('#rk-ok').onclick = async () => { const b = m.el.querySelector('#rk-ok'); b.disabled = true; try { await onSave(valOf(m.el), m); m.close(); EP.toast('Tersimpan'); await reload(); } catch (e) { m.el.querySelector('#rk-e').textContent = e.message; b.disabled = false; } };
        fields.forEach((f) => f.on && f.on(m));
      }
    });

    /* ---- master kode rekening ---- */
    const leafAkun = () => D.akun.filter((a) => a.kode.split('.').length === 6);
    const akunLabel = (a) => a.kode + ' — ' + a.uraian;
    const akunDl = () => `<datalist id="rk-dl-ak">${leafAkun().map((a) => `<option value="${esc(akunLabel(a))}">`).join('')}</datalist>`;
    const parseAkun = (v) => { const k = String(v || '').trim().split(/\s/)[0]; const a = D.akun.find((x) => x.kode === k); return a ? a : null; };
    const addAkun = (onDone) => form('Tambah Master Kode Rekening', [
      { k: 'kode', l: 'Kode Rekening (6 segmen)', v: '', ph: '5.1.02.01.001.00024' }, { k: 'uraian', l: 'Uraian Rekening', w: 1, v: '', ta: 1 },
      { k: 'up', l: 'Uraian induk yang belum ada (opsional, satu per baris: kode=uraian)', w: 1, v: '', ta: 1 }
    ], async (v) => {
      if (!/^5(\.\d+){5}$/.test(v.kode)) throw new Error('Kode rekening harus 6 segmen, mis. 5.1.02.01.001.00024.');
      if (!v.uraian) throw new Error('Uraian rekening wajib diisi.');
      const rows = [{ kode: v.kode, uraian: v.uraian }];
      v.up.split('\n').forEach((ln) => { const m = ln.match(/^\s*(5[\d.]*)\s*=\s*(.+)$/); if (m) rows.push({ kode: m[1], uraian: m[2].trim() }); });
      await q(EP.sb.from('ep_rka_akun').upsert(rows));
      onDone && onDone(v.kode + ' — ' + v.uraian);
    });

    /* ---- tambah ---- */
    const master = (lv) => (EP.state.master || []).filter((m) => m.level === lv).sort(byK);
    const addSub = (mode) => {
      const progs = master('program'), subsM = master('subkegiatan');
      const cur = findSub(V.sub), used = new Set(D.subs.map((x) => x.program_kode));
      const pk = mode === 'program' ? ((progs.find((m) => !used.has(m.kode)) || progs[0] || {}).kode || '') : (cur && cur.program_kode) || (progs[0] && progs[0].kode) || '';
      const subOpts = (p) => [['', '— pilih sub kegiatan —']].concat(subsM.filter((m) => String(m.kode).startsWith(p + '.') && !D.subs.some((x) => x.kode === m.kode)).map((m) => [m.kode, m.kode + ' ' + (m.nomenklatur || '')]));
      form(mode === 'program' ? 'Tambah Program ' + LB : 'Tambah Sub Kegiatan ' + LB, [
        { k: 'program', l: 'Program', w: 1, v: pk, opts: progs.map((m) => [m.kode, m.kode + ' ' + (m.nomenklatur || '')]), on: (m) => { const ps = m.el.querySelector('[data-k=program]'), ss = m.el.querySelector('[data-k=sub]'); ps.onchange = () => { ss.innerHTML = subOpts(ps.value).map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join(''); }; } },
        { k: 'sub', l: 'Sub Kegiatan', w: 1, v: '', opts: subOpts(pk) }
      ], async (v) => {
        if (!v.sub) throw new Error('Pilih sub kegiatan.');
        const mp = progs.find((m) => m.kode === v.program), ms = subsM.find((m) => m.kode === v.sub), kk = v.sub.split('.').slice(0, 5).join('.'), mk = master('kegiatan').find((m) => m.kode === kk);
        const d = await q(EP.sb.from(C.sub).insert({ tahun: +y, versi: per.v, kode: v.sub, nama: ms ? ms.nomenklatur : '', program_kode: v.program, program_nama: mp ? mp.nomenklatur : '', kegiatan_kode: kk, kegiatan_nama: mk ? mk.nomenklatur : '', meta: { 'Waktu Pelaksanaan': 'Januari s.d. Desember' }, urutan: D.subs.length }).select('id').single());
        V.sub = d.id; V.q = '';
      });
    };
    const addRek = (s) => form('Tambah Rekening Belanja', [
      { k: 'akun', l: 'Kode Rekening / Uraian Rekening', w: 1, v: '', list: 'rk-dl-ak', ph: 'Ketik kode atau nama rekening, lalu pilih', after: ed ? `<button type="button" class="btn sm" id="rk-am" style="margin-top:6px">${EP.icon('plus')} Master kode rekening</button>` : '',
        on: (m) => { const b = m.el.querySelector('#rk-am'); if (b) b.onclick = () => addAkun(async (lbl) => { D.akun = await pageAll(() => EP.sb.from('ep_rka_akun').select('*').order('kode')); m.el.querySelector('#rk-dl-ak').outerHTML = akunDl(); m.el.querySelector('[data-k=akun]').value = lbl; }); } }
    ], async (v) => {
      const a = parseAkun(v.akun); if (!a || a.kode.split('.').length !== 6) throw new Error('Pilih kode rekening dari daftar master (atau tambahkan ke master).');
      await q(EP.sb.from(C.rek).insert({ sub_id: s.id, kode: a.kode, uraian: a.uraian, urutan: s._reks.length }));
    }, akunDl());
    const itemForm = (it, rek, g) => {
      const base = it || {}, grp = g || (it ? { nama: it.grp, ket: it.ket, sumber: it.sumber } : null);
      const sumbers = [...new Set(D.items.map((i) => i.sumber).filter(Boolean))];
      form(it ? 'Edit Rincian Belanja' : 'Tambah Rincian Belanja', [
        { k: 'grp', l: 'Kelompok Belanja', v: grp ? grp.nama : '', list: 'rk-dl-g', ph: 'mis. Belanja Alat Tulis Kantor' },
        { k: 'sumber', l: 'Sumber Dana', v: grp ? grp.sumber : (sumbers[0] || ''), list: 'rk-dl-s' },
        { k: 'uraian', l: 'Uraian Rincian', w: 1, v: base.uraian, ta: 1 },
        { k: 'spek', l: 'Spesifikasi', w: 1, v: base.spek },
        { k: 'koef', l: 'Koefisien', v: base.koef, ph: 'mis. 2 Orang x 3 Hari' },
        { k: 'satuan', l: 'Satuan', v: base.satuan, ph: 'mis. Orang Hari' },
        { k: 'harga', l: 'Harga Satuan (Rp)', v: it ? f2(it.harga) : '' },
        { k: 'ppn', l: 'PPN (%)', v: it ? nf(it.ppn) : '0' },
        { k: 'total', l: 'Total (Rp)', w: 1, v: it ? f2(it.total) : '0,00', ro: 1,
          on: (m) => { const g2 = (k) => m.el.querySelector(`[data-k=${k}]`); const calc = () => { g2('total').value = f2(kVal(g2('koef').value) * num(g2('harga').value) * (1 + num(g2('ppn').value) / 100)); }; ['koef', 'harga', 'ppn'].forEach((k) => g2(k).addEventListener('input', calc)); } }
      ], async (v) => {
        if (!v.uraian) throw new Error('Uraian rincian wajib diisi.');
        const row2 = { grp: v.grp, sumber: v.sumber || null, uraian: v.uraian, spek: v.spek || null, koef: v.koef, satuan: v.satuan, harga: num(v.harga), ppn: num(v.ppn), total: Math.round(kVal(v.koef) * num(v.harga) * (1 + num(v.ppn) / 100) * 100) / 100 };
        if (it) await q(EP.sb.from(C.item).update(row2).eq('id', it.id));
        else { await q(EP.sb.from(C.item).insert(Object.assign(row2, { rek_id: rek.id, ket: grp ? grp.ket || null : null, urutan: rek._items.length }))); V.open.add(rek.id); }
      }, `<datalist id="rk-dl-g">${[...new Set(D.items.map((i) => i.grp).filter(Boolean))].map((u) => `<option value="${esc(u)}">`).join('')}</datalist><datalist id="rk-dl-s">${sumbers.map((u) => `<option value="${esc(u)}">`).join('')}</datalist>`);
    };
    const grpForm = (r, g) => form('Edit Kelompok Belanja', [
      { k: 'nama', l: 'Nama Kelompok', w: 1, v: g.nama }, { k: 'ket', l: 'Keterangan', w: 1, v: g.ket }, { k: 'sumber', l: 'Sumber Dana', w: 1, v: g.sumber }
    ], (v) => q(EP.sb.from(C.item).update({ grp: v.nama, ket: v.ket || null, sumber: v.sumber || null }).in('id', g.items.map((i) => i.id))));

    /* ---- panel edit sub kegiatan / rekening ---- */
    const closePanel = () => { V.sel = null; drawPanel(); };
    const drawPanel = () => {
      const panel = view.querySelector('#rk-panel'), k = V.sel || '', t = k[0], id = k.slice(1);
      const s = t === 's' && findSub(id), r = t === 'r' && findRek(id);
      if (!s && !r) { V.sel = null; panel.style.display = 'none'; view.classList.remove('re-open'); return; }
      view.classList.add('re-open'); panel.style.display = '';
      const dis = !ed; let fl, body2 = '', lab, kode, nama, extra = '';
      if (s) {
        const m = s.meta || {}, y0 = +y; lab = 'Sub Kegiatan'; kode = s.kode; nama = s.nama;
        fl = [{ k: 'kode', l: 'Kode Sub Kegiatan', v: s.kode, ro: 1 }, { k: 'pagu', l: `Pagu ${y} (jumlah rincian)`, v: 'Rp ' + f2(s._pagu), ro: 1 }, { k: 'nama', l: 'Nama Sub Kegiatan', w: 1, v: s.nama, ta: 1, dis },
          { sec: 'Indikator dan Tolok Ukur Kinerja' },
          { k: 'm:Capaian Program', l: 'Capaian Program', v: m['Capaian Program'], ta: 1, dis }, { k: 'm:Capaian Program Target', l: 'Target Capaian Program', v: m['Capaian Program Target'], dis },
          { k: 'm:Keluaran', l: 'Keluaran', v: m.Keluaran, ta: 1, dis }, { k: 'm:Keluaran Target', l: 'Target Keluaran', v: m['Keluaran Target'], dis },
          { k: 'm:Hasil', l: 'Hasil', v: m.Hasil, ta: 1, dis }, { k: 'm:Hasil Target', l: 'Target Hasil', v: m['Hasil Target'], dis },
          { sec: 'Keterangan Sub Kegiatan' }]
          .concat(META.map((x) => ({ k: 'm:' + x, l: x, v: m[x], dis })))
          .concat([y0 - 1, y0, y0 + 1].map((t2) => ({ k: 'm:Alokasi ' + t2, l: 'Alokasi ' + t2, v: m['Alokasi ' + t2], dis, ph: 'Rp 0,00' })));
      } else {
        lab = 'Rekening Belanja'; kode = r.kode; nama = r.uraian;
        fl = [];
        body2 = `<div>${inner(r, 1)}</div>`;
      }
      const col = s ? EP.LEVEL_COLOR.subkegiatan : '#0369A1';
      panel.innerHTML = `<div class="card-h"><h3 style="font-size:16px;font-weight:700;color:${col};margin:0">Edit ${lab} · ${LB} ${esc(yl)}</h3><div class="spacer"></div><button class="btn sm green" id="rkp-x">← Kembali</button>${ed ? `${r ? `<button class="btn sm primary" id="rkp-add" style="margin-left:8px">${EP.icon('plus')} Tambah Rincian</button>` : ''}<button class="btn sm primary" id="rkp-sv" style="margin-left:8px">Simpan</button><button class="btn sm danger" id="rkp-del" style="margin-left:8px">${EP.icon('trash')} Hapus</button>` : ''}</div>
        <div class="card-b" style="overflow:auto">${s ? `<div class="ra-head"><b>${esc(kode)}</b> ${esc(nama)}</div>` : ''}
          <div id="rkp-f"${s ? ' style="margin-top:12px"' : ''}>${s ? fieldsHtml(fl) : ''}</div>${extra}${body2}<div class="err" id="rkp-e"></div></div>`;
      const $ = (x) => panel.querySelector(x);
      $('#rkp-x').onclick = closePanel;
      panel.querySelectorAll('.rk-in').forEach((t2) => t2.addEventListener('click', onAct));
      if (!ed) return;
      const am = $('#rk-am'); if (am) am.onclick = () => addAkun(async (lbl) => { D.akun = await pageAll(() => EP.sb.from('ep_rka_akun').select('*').order('kode')); $('#rk-dl-ak').outerHTML = akunDl(); $('[data-k=akun]').value = lbl; });
      if ($('#rkp-add')) $('#rkp-add').onclick = () => itemForm(null, r);
      $('#rkp-sv').onclick = async () => {
        const v = valOf($('#rkp-f')), b = $('#rkp-sv'); b.disabled = true;
        try {
          if (s) {
            const meta = Object.assign({}, s.meta || {}); Object.keys(v).filter((x) => x.startsWith('m:')).forEach((x) => { const kk = x.slice(2); if (v[x]) meta[kk] = v[x]; else delete meta[kk]; });
            await q(EP.sb.from(C.sub).update({ nama: v.nama, meta, updated_at: new Date().toISOString() }).eq('id', s.id));
          } else if (v.akun !== undefined) {
            const a = parseAkun(v.akun); if (!a || a.kode.split('.').length !== 6) throw new Error('Pilih kode rekening dari daftar master (atau tambahkan ke master).');
            await q(EP.sb.from(C.rek).update({ kode: a.kode, uraian: a.uraian }).eq('id', r.id));
          }
          EP.toast('Tersimpan'); await reload();
        } catch (e) { $('#rkp-e').textContent = e.message; b.disabled = false; }
      };
      $('#rkp-del').onclick = () => {
        if (s) ask('Hapus Sub Kegiatan', `Hapus sub kegiatan <b>${esc(s.kode)}</b> beserta seluruh rekening dan rincian belanjanya dari ${LB} ${esc(yl)}?`, async () => { await q(EP.sb.from(C.sub).delete().eq('id', s.id)); V.sel = null; V.sub = null; });
        if (r) ask('Hapus Rekening', `Hapus rekening <b>${esc(r.kode)}</b> beserta ${r._items.length} rincian belanjanya?`, async () => { await q(EP.sb.from(C.rek).delete().eq('id', r.id)); V.sel = null; });
      };
    };

    function onAct(e) {
      const b = e.target.closest('[data-a]'); if (!b) return;
      e.stopPropagation();
      const a = b.dataset.a, id = b.dataset.id;
      if (a === 'add-r') itemForm(null, findRek(id));
      else if (a === 'add-g') { const { r, g } = grpOf(id); itemForm(null, r, g); }
      else if (a === 'ed-g') { const { r, g } = grpOf(id); grpForm(r, g); }
      else if (a === 'del-g') { const { g } = grpOf(id); ask('Hapus Kelompok', `Hapus kelompok <b>${esc(g.nama || '-')}</b> beserta ${g.items.length} rincian belanjanya?`, () => q(EP.sb.from(C.item).delete().in('id', g.items.map((i) => i.id)))); }
      else if (a === 'ed-i') { const it = findItem(id); itemForm(it, findRek(it.rek_id)); }
      else if (a === 'del-i') { const it = findItem(id); ask('Hapus Rincian', `Hapus rincian <b>${esc(it.uraian)}</b>?`, () => q(EP.sb.from(C.item).delete().eq('id', it.id))); }
    }
    draw(); drawPanel();
  };
  };
  make({ route: 'rka', label: 'RKA', sub: 'ep_rka_sub', rek: 'ep_rka_rek', item: 'ep_rka_item', key: 'rka_periode', main: true });
  make({ route: 'dpa', label: 'DPA', sub: 'ep_dpa_sub', rek: 'ep_dpa_rek', item: 'ep_dpa_item', key: 'dpa_periode', main: false });
})();
