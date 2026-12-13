/* e-planner — SAKIP: pengisian target & realisasi triwulan (kinerja indikator dan anggaran sub kegiatan)
   serta dokumen cetak kelompok SAKIP (Renstra, PK, RKT, Rencana Aksi, Laporan Kinerja, Pengukuran Kinerja,
   Tahap Capaian, Capaian Anggaran, Capaian Anggaran Pendukung Sasaran, Capaian Sasaran, Efisiensi, Laporan Es., Rekap SAKIP) */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const TW = ['1', '2', '3', '4'], TWL = { 1: 'TW I', 2: 'TW II', 3: 'TW III', 4: 'TW IV' };
  const LV3 = ['program', 'kegiatan', 'subkegiatan'];
  const S = { ind: new Map(), node: new Map(), ok: false };
  const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
  const pn = (s) => (s == null || String(s).trim() === '' ? null : EP.parseNum(s));
  const fmt = (v) => (v ? Math.round(v).toLocaleString('id-ID') : (v === 0 ? '0' : ''));
  const pct = (v) => (v == null || !isFinite(v) ? '' : v.toLocaleString('id-ID', { maximumFractionDigits: 2 }));
  const wu = (v, s) => (String(v == null ? '' : v).trim() === '' ? '' : String(v).trim() + (s ? ' ' + s : ''));
  const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || (a.urutan || 0) - (b.urutan || 0) || a.id - b.id;
  const nm = (n) => (EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja || '' : n.kinerja || '');
  const kat = (p) => (p == null ? '' : p > 90 ? 'Sangat Tinggi' : p > 75 ? 'Tinggi' : p > 65 ? 'Sedang' : p > 50 ? 'Rendah' : 'Sangat Rendah');

  /* ---------- data ---------- */
  const reindex = () => { S.ind.clear(); S.node.clear(); (EP.state.sakip || []).forEach((r) => (r.ind_id ? S.ind : S.node).set(r.tahun + '|' + (r.ind_id || r.node_id), r)); };
  async function loadSakip() {
    const out = []; let from = 0;
    for (;;) { const rows = await q(EP.sb.from('ep_sakip').select('*').order('id').range(from, from + 999)); out.push(...rows); if (rows.length < 1000) break; from += 1000; }
    EP.state.sakip = out; S.ok = true; reindex();
  }
  if (EP.load && !EP.load._sakip) {
    const base = EP.load;
    EP.load = async function () { const r = await base.apply(this, arguments); try { if (EP.sb) await loadSakip(); } catch (e) { EP.state.sakip = null; S.ok = false; } return r; };
    EP.load._sakip = true;
  }
  // indikator node: nama/satuan/target dari Master (hasil impor Eselon III/IV) bila ada; kunci tetap ID indikator Cascading sehingga isian lama cocok
  const indsOf = (n) => { if (!n || !Array.isArray(n.inds)) return (n && n.inds) || []; return n.inds.map((i) => { const m = EP.pkIndRow && EP.pkIndRow(i.id); return m ? Object.assign({}, i, { nama: m.indikator, satuan: m.satuan, targets: m.target || {} }) : i; }); };
  const rowI = (y, i) => S.ind.get(y + '|' + i.id), rowN = (y, n) => S.node.get(y + '|' + n.id);
  const get = (row, f, k) => (row && row[f] && row[f][k] != null && row[f][k] !== '' ? row[f][k] : '');
  const tI = (y, i, k) => get(rowI(y, i), 't', k), rI = (y, i, k) => get(rowI(y, i), 'r', k);
  const annual = (i, y) => (i.targets || {})[y];
  // target pembanding s.d. triwulan: target TW bila diisi, selain itu target tahunan
  const tgtAt = (y, i, tw) => { const t = tI(y, i, String(tw)); return t !== '' ? t : annual(i, y); };
  const realAt = (y, i, tw) => { for (let k = +tw; k >= 1; k--) { const v = rI(y, i, String(k)); if (v !== '') return v; } return ''; };
  const capI = (y, i, tw) => { const t = pn(tgtAt(y, i, tw)), r = pn(realAt(y, i, tw)); return t && r != null ? (r / t) * 100 : null; };
  const avg = (a) => { const b = a.filter((x) => x != null && isFinite(x)); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : null; };
  const capN = (y, n, tw) => avg(indsOf(n).map((i) => capI(y, i, tw)));
  // anggaran: sub kegiatan menyimpan rencana (t) & realisasi (r) kumulatif Rp per TW; induk = jumlah
  const subsOf = (n) => (n.level === 'subkegiatan' ? [n] : EP.flat((x) => x.level === 'subkegiatan' && EP.path(x).includes(n)));
  // pagu bersumber dari DPA (DPA-P bila periode perubahan dan tersedia); 0 bila DPA tahun itu belum ada
  const paguN = (n, y) => { const yk = String(y) + (EP.per ? EP.per() : ''); return EP.dpaAmt ? EP.dpaAmt(n, yk) : 0; };
  // node yang tercakup PK tahun y (sub kegiatan PK beserta induknya) — indikator di luar himpunan ini belum terpakai di PK
  const pkNodes = (y) => { const set = new Set(); (EP.state.pkSub || []).forEach((r) => { if (String(r.tahun) !== String(y)) return; const n = EP.model && EP.model.byId.get(r.node_id); if (n) EP.path(n).forEach((x) => set.add(x.id)); }); return set; };
  const sumF = (n, y, f, tw) => { let any = false; const v = subsOf(n).reduce((a, s) => { let x = null; for (let k = +tw; k >= 1 && x == null; k--) x = pn(get(rowN(y, s), f, String(k))); if (f === 't' && x == null) x = null; if (x != null) any = true; return a + (x || 0); }, 0); return any ? v : null; };
  const renN = (n, y, tw) => sumF(n, y, 't', tw), relN = (n, y, tw) => sumF(n, y, 'r', tw);
  const serap = (n, y, tw) => { const p = paguN(n, y), r = relN(n, y, tw); return p && r != null ? (r / p) * 100 : null; };

  let chain = Promise.resolve();
  const queue = (fn) => (chain = chain.then(fn, fn));
  async function saveCell(y, kind, id, f, tw, val) {
    const map = kind === 'i' ? S.ind : S.node, key = y + '|' + id, row = map.get(key), patch = { updated_at: new Date().toISOString() };
    if (f === 'ket') patch.ket = val || null;
    else { const o = Object.assign({}, row ? row[f] : {}); if (val === '') delete o[tw]; else o[tw] = val; patch[f] = o; }
    if (row) { await q(EP.sb.from('ep_sakip').update(patch).eq('id', row.id)); Object.assign(row, patch); }
    else { const d = await q(EP.sb.from('ep_sakip').insert(Object.assign({ tahun: +y, ind_id: kind === 'i' ? id : null, node_id: kind === 'n' ? id : null, t: {}, r: {} }, patch)).select('*').single()); EP.state.sakip.push(d); map.set(key, d); }
  }

  /* ---------- urutan node ---------- */
  let PJF = null; // filter pejabat aktif: { id, y }
  const pjKeep = (n) => { if (!PJF || !EP.pjMatch) return true; const self = (x) => EP.pjMatch(x, PJF.id, PJF.y); if (EP.path(n).some(self)) return true; const dn = (x) => x.children.some((c) => self(c) || dn(c)); return dn(n); };
  const ordered = (levels) => { const out = []; const walk = (n) => { if (levels.includes(n.level) && pjKeep(n)) out.push(n); n.children.slice().sort(byK).forEach(walk); }; (EP.model ? EP.model.roots : []).slice().sort(byK).forEach(walk); return out; };
  const anc = (n, lv) => EP.path(n).find((p) => p.level === lv);

  /* ================= MENU SAKIP (pengisian) ================= */
  const curTw = () => String(Math.min(4, Math.max(1, Math.ceil((new Date().getMonth() + 1) / 3))));
  const V = { tab: 'rea', lv: 'sasaran', q: '', keg: null, tw: curTw(), pkOnly: false };
  (EP.navReset = EP.navReset || {}).sakip = () => { V.q = ''; };
  const LVOPT = [['tujuan', 'Tujuan'], ['sasaran', 'Sasaran'], ['program', 'Program'], ['kegiatan', 'Kegiatan'], ['subkegiatan', 'Sub Kegiatan'], ['', 'Semua level']];
  const fmt2 = (v) => (v == null || !isFinite(v) ? '-' : v === 0 ? '-' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const fmtQ = (v) => (v == null || !isFinite(v) ? '-' : v.toLocaleString('id-ID', { maximumFractionDigits: 2 }));
  const bar = (p) => { if (p == null || !isFinite(p)) return '<div class="skb-v">-</div>'; const c = p >= 75 ? '#16A34A' : p >= 50 ? '#F59E0B' : '#DC2626'; return `<div class="skb-v">${p.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</div><div class="skb"><i style="width:${Math.max(0, Math.min(100, p))}%;background:${c}"></i></div>`; };
  const SK_CSS = `<style>
    .sk-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
    .sk-top .sm12{font-size:12px;height:32px;padding:4px 8px}
    .sk-seg{display:flex;gap:6px}.sk-seg button{border:1px solid var(--line);background:#fff;border-radius:99px;padding:6px 14px;font:inherit;font-size:13px;font-weight:600;color:var(--muted);cursor:pointer}.sk-seg button.on{background:var(--primary);border-color:var(--primary);color:#fff}
    .sk-wrap{max-height:calc(100vh - 260px);overflow:auto;border:1px solid var(--line);border-radius:10px}
    .sk-tbl{border-collapse:separate;border-spacing:0;width:100%;font-size:12.5px}
    .sk-tbl td,.sk-tbl th{border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:4px 6px;vertical-align:middle;background:#fff}
    .sk-tbl th{font-size:12px;font-weight:700;text-align:center;white-space:nowrap;position:sticky;z-index:2;background:#F8FAFC;color:#334155}
    .sk-tbl thead tr:first-child th{top:0;height:30px}.sk-tbl thead tr:nth-child(2) th{top:30px;height:28px}
    .sk-tbl th.tg{background:#DBEAFE;color:#1E40AF}.sk-tbl th.tg2{background:#EFF6FF;color:#1E40AF}
    .sk-tbl th.rl{background:#DCFCE7;color:#166534}.sk-tbl th.rl2{background:#F0FDF4;color:#166534}
    .sk-tbl .r{text-align:right;white-space:nowrap}.sk-tbl .c{text-align:center}
    .sk-in{width:72px;padding:3px 6px;font-size:12.5px;text-align:right;height:28px}.sk-in.w{width:112px}
    .sk-in.saved{border-color:#16A34A;background:#F0FDF4}.sk-in.err{border-color:#DC2626;background:#FEF2F2}
    .sk-bar{display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap}
    .sk-nav{width:40px;height:40px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;font-size:18px;color:var(--ink-2)}
    .sk-nav:disabled{opacity:.4;cursor:default}
    .sk-pick{flex:1;min-width:260px;height:40px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1D4ED8;font-weight:700;font-size:14px;border-radius:10px;padding:0 12px}
    .sk-pick option,.sk-twp option{color:#0f172a;background:#fff;font-weight:400}
    .sk-twp{height:40px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1D4ED8;font-weight:700;font-size:14px;border-radius:10px;padding:0 12px}
    .skr td{padding:8px}.skr .u b{font-weight:500}.skr .u .k{color:var(--muted);font-size:11.5px}
    .skr .sat{color:var(--muted);font-size:11.5px}
    .skb-v{font-weight:700;text-align:right}.skb{height:5px;border-radius:9px;background:#E5E7EB;margin-top:4px;overflow:hidden}.skb i{display:block;height:100%}
    .skr tfoot td{background:#F8FAFC;font-weight:700}
    .sk-ed{width:34px;height:34px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1D4ED8;border-radius:9px;cursor:pointer;display:grid;place-items:center}
    .sk-ed svg{width:16px;height:16px}
  </style>`;
  EP.views.sakip = function (view) {
    if (!S.ok) {
      view.innerHTML = '<div class="card card-b">Data SAKIP belum dapat dimuat. Muat ulang halaman (Ctrl+F5); bila tetap, hubungi admin.</div>';
      return;
    }
    const y = EP.state.year, ed = EP.canEdit(), dis = ed ? '' : ' disabled';
    const PKN = pkNodes(y), noDpa = EP.dpaHas ? !EP.dpaHas(String(y) + (EP.per ? EP.per() : '')) : false;
    const pa = document.getElementById('per-add'); if (pa) pa.classList.add('hidden'); // Realisasi: tahun saja, tanpa periode -P
    const TABS = [['kin', 'Kinerja (Indikator)'], ['ang', 'Anggaran (Sub Kegiatan)'], ['rea', 'Realisasi (per Kegiatan)']];
    const filt = V.tab === 'rea' ? '' : `<div class="sk-top">${V.tab === 'kin' ? `<select class="input sm12" id="sk-lv" style="width:140px">${LVOPT.map(([v, t]) => `<option value="${v}"${V.lv === v ? ' selected' : ''}>${t}</option>`).join('')}</select><label class="muted" style="font-size:12.5px;display:flex;gap:5px;align-items:center"><input type="checkbox" id="sk-pko"${V.pkOnly ? ' checked' : ''}> Hanya indikator yang ada di PK</label>` : ''}<input class="input sm12" id="sk-q" style="width:300px" value="${esc(V.q)}" placeholder="Cari Kode/Uraian/Indikator" autocomplete="off"></div>`;
    view.innerHTML = `${SK_CSS}${noDpa ? `<div class="card card-b" style="margin-bottom:12px;border-left:4px solid #F59E0B"><b>DPA ${esc(y)} belum ada.</b> <span class="muted">Anggaran/pagu Realisasi bersumber dari DPA, sehingga tampil Rp 0 sampai DPA diisi (Penganggaran → DPA → Salin dari RKA).</span></div>` : ''}<div class="card">
      <div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Realisasi ${EP.per() ? 'Perubahan ' : ''}Tahun ${esc(y)}</h3><div class="spacer"></div><button class="btn sm" id="sk-nar" title="Faktor pendorong/penghambat & tindak lanjut per triwulan">${EP.icon('edit')} Faktor &amp; Tindak Lanjut</button><button class="btn sm" id="sk-prt" title="Pratinjau & cetak dokumen sesuai tab">${EP.icon('print')} Cetak</button></div>
      <div class="card-b" style="padding-top:12px">${filt}<div id="sk-body"></div></div></div>`;
    const body = view.querySelector('#sk-body');
    view.querySelector('#sk-nar').onclick = () => EP.narForm && EP.narForm(y, V.tw);
    view.querySelector('#sk-prt').onclick = () => { if (!EP.cetakPreview) return; EP.cetakMenu(['sk_lk', 'sk_ukur', 'sk_tahap', 'sk_cang', 'sk_csas', 'sk_efi', 'sk_les', 'monev', 'evrenstra'], false, { title: 'Cetak — Realisasi', ex: { tw: V.tw } }); };
    const inp = (kind, id, f, tw, v, cls) => `<input class="input sk-in ${cls || ''}" data-kind="${kind}" data-id="${id}" data-f="${f}" data-tw="${tw}" value="${esc(v)}"${dis}>`;
    const hit = (n) => { const s = V.q.trim().toLowerCase(); return !s || [n.kode, nm(n), ...indsOf(n).map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(s)); };
    const fmtV = (v) => (v === '' ? '' : fmt(+v));
    const lastCap = (i) => { for (let k = 4; k >= 1; k--) if (rI(y, i, String(k)) !== '') return capI(y, i, k); return null; };
    const drawKin = () => {
      const lv = V.lv ? [V.lv] : ['tujuan', 'sasaran', 'program', 'kegiatan', 'subkegiatan'];
      const nodes = ordered(lv).filter((n) => indsOf(n).length && hit(n) && (!V.pkOnly || PKN.has(n.id)));
      const head = V.lv ? (LVOPT.find((o) => o[0] === V.lv) || [, 'Uraian'])[1] : 'Uraian';
      body.innerHTML = `<div class="sk-wrap"><table class="sk-tbl" id="sk-tbl"><thead><tr><th rowspan="2" style="min-width:220px">${esc(head)}</th><th rowspan="2" style="min-width:220px">Indikator Kinerja</th><th rowspan="2">Satuan</th><th rowspan="2">Target ${esc(y)}</th><th colspan="4" class="tg">Target s.d. Triwulan</th><th colspan="4" class="rl">Realisasi s.d. Triwulan</th><th rowspan="2">Capaian (%)</th></tr>
        <tr>${TW.map((k) => `<th class="tg2">${TWL[k]}</th>`).join('')}${TW.map((k) => `<th class="rl2">${TWL[k]}</th>`).join('')}</tr></thead><tbody>
        ${nodes.map((n) => indsOf(n).map((i, k) => `<tr>${k === 0 ? `<td rowspan="${indsOf(n).length}">${n.kode && EP.hasNomenklatur(n.level) ? `<span class="mono muted">${esc(n.kode)}</span> ` : ''}${esc(nm(n))}${V.lv ? '' : ` <span class="muted" style="font-size:11px">(${esc(EP.LEVEL_LABEL[n.level])})</span>`}</td>` : ''}<td>${esc(i.nama)}</td><td class="c">${esc(i.satuan || '')}</td><td class="c">${esc(wu(annual(i, y), ''))}</td>
            ${TW.map((t) => `<td class="c">${inp('i', i.id, 't', t, tI(y, i, t))}</td>`).join('')}${TW.map((t) => `<td class="c">${inp('i', i.id, 'r', t, rI(y, i, t))}</td>`).join('')}
            <td class="r" data-cap="${i.id}">${pct(lastCap(i))}</td></tr>`).join('')).join('') || '<tr><td colspan="13" class="muted" style="padding:20px;text-align:center">Tidak ada indikator pada level/pencarian ini.</td></tr>'}</tbody></table></div>`;
    };
    const drawAng = () => {
      const subs = ordered(['subkegiatan']).filter(hit);
      body.innerHTML = `<div class="sk-wrap"><table class="sk-tbl" id="sk-tbl"><thead><tr><th rowspan="2" style="min-width:280px">Sub Kegiatan</th><th rowspan="2" style="width:118px">Pagu ${EP.per() ? 'DPA-P' : 'DPA'} ${esc(y)} (Rp)</th><th colspan="4" class="tg">Rencana s.d. Triwulan (Rp)</th><th colspan="4" class="rl">Realisasi s.d. Triwulan (Rp)</th><th rowspan="2">Serapan (%)</th></tr>
        <tr>${TW.map((k) => `<th class="tg2">${TWL[k]}</th>`).join('')}${TW.map((k) => `<th class="rl2">${TWL[k]}</th>`).join('')}</tr></thead><tbody>
        ${subs.map((n) => `<tr><td><span class="mono muted">${esc(n.kode || '')}</span> ${esc(nm(n))}</td><td class="r">${fmt(paguN(n, y))}</td>${TW.map((k) => `<td class="c">${inp('n', n.id, 't', k, fmtV(get(rowN(y, n), 't', k)), 'w')}</td>`).join('')}${TW.map((k) => `<td class="c">${inp('n', n.id, 'r', k, fmtV(get(rowN(y, n), 'r', k)), 'w')}</td>`).join('')}<td class="r" data-ser="${n.id}">${pct(serap(n, y, 4))}</td></tr>`).join('') || '<tr><td colspan="11" class="muted" style="padding:20px;text-align:center">Belum ada sub kegiatan.</td></tr>'}</tbody></table></div>`;
    };
    // Tampilan realisasi per kegiatan: baris = sub kegiatan, posisi s.d. triwulan
    const kegs = () => ordered(['kegiatan']).filter((k) => k.children.some((c) => c.level === 'subkegiatan'));
    const drawRea = () => {
      const ks = kegs(); if (!ks.length) { body.innerHTML = '<p class="muted">Belum ada kegiatan dengan sub kegiatan.</p>'; return; }
      let ix = ks.findIndex((k) => k.id === V.keg); if (ix < 0) { ix = 0; V.keg = ks[0].id; }
      const keg = ks[ix], tw = V.tw, subs = keg.children.filter((c) => c.level === 'subkegiatan').sort(byK);
      let sA = 0, sR = 0; const fis = [];
      const rows = subs.map((s, k) => {
        const a = paguN(s, y), r = relN(s, y, tw), i = indsOf(s)[0], vol = i ? pn(annual(i, y)) : null, rv = i ? pn(realAt(y, i, tw)) : null;
        const pf = vol && rv != null ? (rv / vol) * 100 : null, pk = a && r != null ? (r / a) * 100 : null;
        sA += a; sR += r || 0; if (pf != null) fis.push(pf);
        const sat = i && i.satuan ? `<div class="sat">${esc(i.satuan)}</div>` : '';
        return `<tr><td class="c" style="color:var(--muted)">${k + 1}</td><td class="u"><b>${esc(nm(s))}</b><div class="k">${esc(s.kode || '')}</div></td>
          <td class="r">${fmt2(a)}</td><td class="r">${fmt2(r)}</td><td class="r">${fmt2(a - (r || 0))}</td>
          <td class="r">${fmtQ(vol)}${sat}</td><td class="r">${rv == null ? '-' : fmtQ(rv)}${sat}</td><td class="r">${vol == null ? '-' : fmtQ(vol - (rv || 0))}${sat}</td>
          <td style="min-width:110px">${bar(pf)}</td><td style="min-width:110px">${bar(pk)}</td>
          <td class="c">${ed ? `<button class="sk-ed" data-ed="${s.id}" title="Isi realisasi s.d. ${TWL[tw]}">${EP.icon('edit')}</button>` : ''}</td></tr>`;
      }).join('');
      const pfAvg = avg(fis), pkT = sA ? (sR / sA) * 100 : null;
      body.innerHTML = `<div class="sk-bar"><button class="sk-nav" id="sk-prev"${ix === 0 ? ' disabled' : ''} title="Kegiatan sebelumnya">‹</button>
          <select class="sk-pick" id="sk-keg">${ks.map((k) => `<option value="${k.id}"${k.id === keg.id ? ' selected' : ''}>${esc((k.kode ? k.kode + ' ' : '') + nm(k))}</option>`).join('')}</select>
          <button class="sk-nav" id="sk-next"${ix === ks.length - 1 ? ' disabled' : ''} title="Kegiatan berikutnya">›</button>
          <span class="muted" style="margin-left:8px">Posisi s.d.</span><select class="sk-twp" id="sk-tw">${TW.map((k) => `<option value="${k}"${k === tw ? ' selected' : ''}>Triwulan ${['I', 'II', 'III', 'IV'][+k - 1]}</option>`).join('')}</select></div>
        <div class="sk-wrap"><table class="sk-tbl skr"><thead><tr><th rowspan="2" style="width:44px">No.</th><th rowspan="2" style="min-width:260px">Kode / Uraian Sub Kegiatan</th><th colspan="3" class="tg">Keuangan</th><th colspan="3" class="rl">Fisik</th><th colspan="2">Realisasi (%)</th><th rowspan="2" style="width:50px"></th></tr>
          <tr><th class="tg2">Anggaran</th><th class="tg2">Realisasi</th><th class="tg2">Sisa Anggaran</th><th class="rl2">Volume</th><th class="rl2">Realisasi</th><th class="rl2">Sisa Volume</th><th>Fisik</th><th>Keuangan</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="11" class="muted c" style="padding:20px">Belum ada sub kegiatan.</td></tr>'}</tbody>
          <tfoot><tr><td></td><td>Jumlah sub kegiatan</td><td class="r">${fmt2(sA)}</td><td class="r">${fmt2(sR)}</td><td class="r">${fmt2(sA - sR)}</td><td></td><td></td><td></td><td>${bar(pfAvg)}</td><td>${bar(pkT)}</td><td></td></tr></tfoot></table></div>
        <p class="muted" style="font-size:12px;margin:8px 0 0">Anggaran = pagu ${EP.per() ? 'DPA-P' : 'DPA'}; Volume = target indikator sub kegiatan ${esc(y)}. Realisasi kumulatif s.d. triwulan, terhubung dengan tab Kinerja dan Anggaran.</p>`;
      const go = (d) => { V.keg = ks[ix + d].id; drawRea(); };
      body.querySelector('#sk-prev').onclick = () => go(-1);
      body.querySelector('#sk-next').onclick = () => go(1);
      body.querySelector('#sk-keg').onchange = (e) => { V.keg = +e.target.value; drawRea(); };
      body.querySelector('#sk-tw').onchange = (e) => { V.tw = e.target.value; drawRea(); };
      body.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => editRea(EP.model.byId.get(+b.dataset.ed), tw)));
    };
    // Form realisasi fisik & keuangan per triwulan (isian per triwulan; persentase kumulatif)
    const editRea = (s, tw) => {
      const ROM = ['I', 'II', 'III', 'IV'], i = indsOf(s)[0], sat = i ? i.satuan || '' : '';
      const vol = i ? pn(annual(i, y)) : null, ang = paguN(s, y);
      const cumOf = (getK) => { let prev = 0; return TW.map((k) => { const c = getK(k); if (c == null) return ''; const e = c - prev; prev = c; return e; }); };
      const eF = i ? cumOf((k) => pn(rI(y, i, k))) : TW.map(() => ''), eK = cumOf((k) => pn(get(rowN(y, s), 'r', k)));
      const nF = (v) => (v === '' || v == null ? '' : v.toLocaleString('id-ID', { maximumFractionDigits: 2 }));
      const nK = (v) => (v === '' || v == null ? '' : Math.round(v).toLocaleString('id-ID'));
      const p2 = (v) => (v == null || !isFinite(v) ? '0,00%' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%');
      const st = `<style>.rf td,.rf th{padding:5px 8px;border-bottom:1px solid var(--line-2)}.rf th{background:#F8FAFC;font-size:12.5px;color:#475569;text-align:right;font-weight:600}.rf th:first-child{text-align:left}.rf td{text-align:right}.rf td:first-child{text-align:left}
        .rf input{width:100%;text-align:right;height:34px}.rf tr.cur td{background:#FEF3C7;color:#92400E}.rf tr.cur input{border-color:#F59E0B}
        .rf tr.a td{background:#EFF6FF;color:#1D4ED8;font-weight:700}.rf tr.re td{background:#F0FDF4;color:#15803D;font-weight:700}.rf tr.si td{background:#FEF2F2;color:#B91C1C;font-weight:700}</style>`;
      const lp0 = EP.kin && EP.kin.K.lppd ? EP.kin.K.lppd.find((x) => +x.tahun === +y && +x.node_id === s.id) : null, an0 = (lp0 && lp0.d) || {};
      const m = EP.modal({
        title: 'Realisasi Fisik dan Keuangan', size: 'lg',
        body: `${st}<div style="margin-bottom:10px;font-size:13px"><b>${esc(nm(s))}</b> <span class="muted">${esc(s.kode || '')}</span></div>
          <table class="rf" style="width:100%;border-collapse:collapse"><thead><tr><th style="width:110px">Triwulan</th><th>Realisasi Fisik${sat ? ' (' + esc(sat) + ')' : ''}</th><th>Realisasi Keuangan (Rp)</th><th style="width:100px">Fisik (%)</th><th style="width:100px">Keu (%)</th></tr></thead>
          <tbody>${TW.map((k, x) => `<tr class="tw${k === tw ? ' cur' : ''}"><td><b>Triwulan ${ROM[x]}</b></td><td><input class="input" data-ef="${x}" value="${esc(nF(eF[x]))}" placeholder="-"${i ? '' : ' disabled'}${dis}></td><td><input class="input" data-ek="${x}" value="${esc(nK(eK[x]))}" placeholder="-" inputmode="numeric"${dis}></td><td data-pf="${x}"></td><td data-pk="${x}"></td></tr>`).join('')}
          <tr class="a"><td>Anggaran</td><td>${vol == null ? '-' : esc(nF(vol) + (sat ? ' ' + sat : ''))}</td><td>${fmt2(ang)}</td><td></td><td></td></tr>
          <tr class="re"><td>Realisasi</td><td id="rf-rf"></td><td id="rf-rk"></td><td id="rf-pf"></td><td id="rf-pk"></td></tr>
          <tr class="si"><td>Sisa</td><td id="rf-sf"></td><td id="rf-sk"></td><td></td><td></td></tr></tbody></table>
          <p class="muted" style="font-size:12.5px;margin:8px 0 0">Isi realisasi masing-masing triwulan (bukan kumulatif); persentase dihitung kumulatif. ${i ? '' : 'Sub kegiatan ini belum memiliki indikator, sehingga realisasi fisik tidak dapat diisi.'}</p>
          <div class="grid2" style="margin-top:12px"><div class="field"><label>Penyebab keberhasilan / kegagalan</label><textarea class="input" id="ra-sb" rows="4"${dis}>${esc(an0.masalah || '')}</textarea></div>
            <div class="field"><label>Alternatif solusi / upaya tindak lanjut</label><textarea class="input" id="ra-so" rows="4"${dis}>${esc(an0.solusi || '')}</textarea></div></div>
          <div class="err" id="ra-e"></div>`,
        foot: '',
        onMount: (mm) => {
          const $ = (q2) => mm.el.querySelector(q2);
          const f = mm.el.querySelector('.modal-f'); if (f) f.style.display = 'none';
          // sorotan kuning mengikuti baris yang ditunjuk kursor / sedang diisi
          const hl = (tr) => { if (!tr) return; mm.el.querySelectorAll('.rf tr.tw').forEach((x) => x.classList.toggle('cur', x === tr)); };
          mm.el.querySelector('.rf').addEventListener('mouseover', (e) => hl(e.target.closest('tr.tw')));
          mm.el.querySelector('.rf').addEventListener('focusin', (e) => hl(e.target.closest('tr.tw')));
          if (ed) { const b = document.createElement('button'); b.className = 'btn primary'; b.id = 'ra-ok'; b.textContent = 'Simpan'; const h = mm.el.querySelector('.modal-h'); h.insertBefore(b, h.querySelector('[data-close]')); }
          const rd = (sel) => [...mm.el.querySelectorAll(sel)].map((el) => { const v = el.value.trim(); return v === '' ? null : pn(el.value); });
          const calc = () => {
            const F = rd('[data-ef]'), Kk = rd('[data-ek]'); let cf = 0, ck = 0;
            TW.forEach((k, x) => { cf += F[x] || 0; ck += Kk[x] || 0; $(`[data-pf="${x}"]`).textContent = p2(vol ? (cf / vol) * 100 : null); $(`[data-pk="${x}"]`).textContent = p2(ang ? (ck / ang) * 100 : null); });
            $('#rf-rf').textContent = nF(cf) + (sat ? ' ' + sat : ''); $('#rf-rk').textContent = fmt2(ck) === '-' ? '0,00' : fmt2(ck);
            $('#rf-pf').textContent = p2(vol ? (cf / vol) * 100 : null); $('#rf-pk').textContent = p2(ang ? (ck / ang) * 100 : null);
            $('#rf-sf').textContent = vol == null ? '-' : nF(vol - cf) + (sat ? ' ' + sat : ''); $('#rf-sk').textContent = fmt2(ang - ck) === '-' ? '0,00' : fmt2(ang - ck);
            return { F, Kk };
          };
          mm.el.querySelectorAll('[data-ek]').forEach((el) => el.addEventListener('input', () => { const d = el.value.replace(/\D/g, ''); el.value = d ? Number(d).toLocaleString('id-ID') : ''; }));
          mm.el.addEventListener('input', calc); calc();
          const ok = $('#ra-ok');
          if (ok) ok.onclick = () => queue(async () => {
            ok.disabled = true;
            try {
              const { F, Kk } = calc(); let cf = 0, ck = 0;
              for (let x = 0; x < 4; x++) {
                const k = TW[x];
                if (Kk[x] == null) await saveCell(y, 'n', s.id, 'r', k, ''); else { ck += Kk[x]; await saveCell(y, 'n', s.id, 'r', k, String(Math.round(ck))); }
                if (i) { if (F[x] == null) await saveCell(y, 'i', i.id, 'r', k, ''); else { cf += F[x]; await saveCell(y, 'i', i.id, 'r', k, String(Math.round(cf * 100) / 100).replace('.', ',')); } }
              }
              const sb = $('#ra-sb').value.trim(), so = $('#ra-so').value.trim();
              if (sb !== (an0.masalah || '') || so !== (an0.solusi || '')) {
                const { data: ex } = await EP.sb.from('ep_lppd').select('d').eq('tahun', +y).eq('node_id', s.id).maybeSingle();
                const d = Object.assign({}, (ex && ex.d) || an0, { masalah: sb, solusi: so });
                const { error: le } = await EP.sb.from('ep_lppd').upsert({ tahun: +y, node_id: s.id, d, updated_at: new Date().toISOString() }); if (le) throw new Error(le.message);
                if (EP.kin && EP.kin.K.lppd) { const L = EP.kin.K.lppd, j = L.findIndex((x) => +x.tahun === +y && +x.node_id === s.id); if (j >= 0) L[j].d = d; else L.push({ tahun: +y, node_id: s.id, d }); }
              }
              mm.close(); EP.toast('Realisasi tersimpan'); drawRea();
            } catch (err) { $('#ra-e').textContent = err.message; ok.disabled = false; }
          });
        }
      });
      return m;
    };
    const draw = () => (V.tab === 'kin' ? drawKin() : V.tab === 'ang' ? drawAng() : drawRea());
    draw();
    const pkO = view.querySelector('#sk-pko'); if (pkO) pkO.onchange = () => { V.pkOnly = pkO.checked; draw(); };
    const lvS = view.querySelector('#sk-lv'); if (lvS) lvS.onchange = () => { V.lv = lvS.value; draw(); };
    const qI = view.querySelector('#sk-q'); let tq; if (qI) qI.addEventListener('input', (e) => { clearTimeout(tq); tq = setTimeout(() => { V.q = e.target.value; draw(); }, 180); });
    body.addEventListener('input', (e) => { const t = e.target; if (t.matches('.sk-in.w')) { const d = String(t.value).replace(/\D/g, ''); t.value = d ? Number(d).toLocaleString('id-ID') : ''; } });
    body.addEventListener('change', (e) => {
      const t = e.target; if (!t.matches('.sk-in')) return;
      const kind = t.dataset.kind, id = +t.dataset.id, f = t.dataset.f, tw = t.dataset.tw;
      const val = kind === 'n' ? (String(t.value).replace(/\D/g, '') ? String(Number(String(t.value).replace(/\D/g, ''))) : '') : String(t.value).trim();
      queue(async () => {
        try {
          await saveCell(y, kind, id, f, tw, val); t.classList.add('saved'); setTimeout(() => t.classList.remove('saved'), 900);
          if (kind === 'i') { const i = EP.flat().flatMap((n) => indsOf(n)).find((x) => x.id === id), td = body.querySelector(`[data-cap="${id}"]`); if (i && td) td.textContent = pct(lastCap(i)); }
          else { const n = EP.model.byId.get(id), td = body.querySelector(`[data-ser="${id}"]`); if (n && td) td.textContent = pct(serap(n, y, 4)); }
        } catch (err) { t.classList.add('err'); EP.toast(err.message, true); }
      });
    });
  };

  /* ================= DOKUMEN CETAK KELOMPOK SAKIP ================= */
  const U = () => EP.cetakUtil;
  const st = () => EP.state.settings || {};
  const inst = () => String(st().nama_instansi || '');
  let CUR_PJ = ''; // pejabat penanda tangan dokumen yang sedang dibuat (pilihan "Pejabat" di pratinjau)
  const ttd = (y) => (EP.ttdKadis ? EP.ttdKadis(y, { peg: CUR_PJ, ml: '62%', gap: '48px' }) : '');
  const doc = (title, titles, th, body, auto, y, size) => ({ titles, html: U().wrap(title, U().CSS(size || 'A3'), titles.map((t) => `<h4>${esc(t)}</h4>`).join(''), `<table>${th}<tbody>${body || '<tr><td colspan="30" class="c">Belum ada data.</td></tr>'}</tbody></table>${y ? ttd(y) : ''}`, auto) });
  const L = (a) => a.map((x) => esc(x == null ? '' : x)).join('<br>');
  const JJ = { 2: 'ESELON II', 3: 'ESELON III', 4: 'ESELON IV / FUNGSIONAL' };
  const jjLv = { 2: ['sasaran'], 3: ['program', 'kegiatan'], 4: ['subkegiatan'] };
  const EXJJ = { id: 'jj', label: 'Jenjang', def: '2', opts: [['2', 'Eselon II'], ['3', 'Eselon III'], ['4', 'Eselon IV / Fungsional']] };
  const EXTW = { id: 'tw', label: 'Triwulan', def: '4', opts: [['1', 'TW I'], ['2', 'TW II'], ['3', 'TW III'], ['4', 'TW IV']] };
  const indCells = (n, y, tw) => [L(indsOf(n).map((i) => i.nama)), L(indsOf(n).map((i) => i.satuan || '')), L(indsOf(n).map((i) => annual(i, y) || '')), L(indsOf(n).map((i) => realAt(y, i, tw))), L(indsOf(n).map((i) => pct(capI(y, i, tw))))];


  // Master IKU (menu IKU/IKK) sebagai sumber tujuan/sasaran/indikator dokumen SAKIP
  const IK = (y) => { if (!EP.ikuSas) return Object.assign([], { any: 0 }); const a = EP.ikuSas(y, { latest: true }), f = CUR_PJ ? EP.ikuSas(y, { latest: true, pj: CUR_PJ }) : a; f.any = a.length; return f; }; // .any = ada IKU (sebelum disaring per pejabat) // selalu IKU periode terbaru (2026–2030)
  const nv = (v) => (v == null || v === '' ? '' : String(+(+v).toFixed(4)).replace('.', ','));
  // 1. Renstra — Tujuan & Sasaran Strategis
  function dRenstra(y, P, auto) {
    const ys = EP.years(), ik = IK(ys[0]);
    if (ik.any) {
      const pj = (EP.state.pegawai || []).find((p) => /^(plt\.?\s*)?kepala dinas/i.test(p.jabatan || ''));
      const rowsOf = (lvl, text, ii, cls) => { const R = Math.max(1, ii.length); return (ii.length ? ii : [null]).map((i, k) => `<tr${cls ? ` class="${cls}"` : ''}>${k === 0 ? `<td rowspan="${R}" class="c">${lvl}</td><td rowspan="${R}">${esc(text)}</td>` : ''}<td>${i ? esc(i.nama) : ''}</td><td class="c">${i ? esc(i.satuan) : ''}</td><td class="c">${i ? nv(i.kondisiAwal) : ''}</td>${ys.map((yy) => `<td class="c">${i ? nv(i.targets[yy]) : ''}</td>`).join('')}${k === 0 ? `<td rowspan="${R}">${esc(pj ? pj.jabatan : '')}</td>` : ''}</tr>`).join(''); };
      const body2 = ik.map((t) => (t.inds.length ? rowsOf('Tujuan', t.text, t.inds, 'g g3') : '') + t.sas.map((x) => rowsOf('Sasaran', x.text, x.inds)).join('')).join('');
      const th2 = `<thead><tr><th>Level</th><th>Tujuan / Sasaran Strategis</th><th>Indikator Kinerja</th><th>Satuan</th><th>Kondisi Awal</th>${ys.map((yy) => `<th>Target ${yy}</th>`).join('')}<th>Penanggung Jawab</th></tr></thead>`;
      return doc('Renstra SAKIP', ['RENCANA STRATEGIS — TUJUAN DAN SASARAN STRATEGIS', inst().toUpperCase(), `PERIODE ${ys[0]}-${ys[ys.length - 1]}`], th2, body2, auto, ys[0]);
    }
    const nodes = ordered(['tujuan', 'sasaran']);
    const body = nodes.map((n) => { const ii = indsOf(n).length ? indsOf(n) : [null], R = ii.length; return ii.map((i, k) => `<tr${n.level === 'tujuan' ? ' class="g g3"' : ''}>${k === 0 ? `<td rowspan="${R}" class="c">${esc(EP.LEVEL_LABEL[n.level])}</td><td rowspan="${R}">${esc(nm(n))}</td>` : ''}<td>${i ? esc(i.nama) : ''}</td><td class="c">${i ? esc(i.satuan || '') : ''}</td><td class="c">${i ? esc(i.baseline || '') : ''}</td>${ys.map((yy) => `<td class="c">${i ? esc(annual(i, yy) || '') : ''}</td>`).join('')}${k === 0 ? `<td rowspan="${R}">${esc(n.pj || '').replace(/\n/g, '<br>')}</td>` : ''}</tr>`).join(''); }).join('');
    const th = `<thead><tr><th>Level</th><th>Tujuan / Sasaran Strategis</th><th>Indikator Kinerja</th><th>Satuan</th><th>Kondisi Awal</th>${ys.map((yy) => `<th>Target ${yy}</th>`).join('')}<th>Penanggung Jawab</th></tr></thead>`;
    return doc('Renstra SAKIP', ['RENCANA STRATEGIS — TUJUAN DAN SASARAN STRATEGIS', inst().toUpperCase(), `PERIODE ${ys[0]}-${ys[ys.length - 1]}`], th, body, auto, ys[0]);
  }
  // 2. PK — Eselon II
  function dPK(y, P, auto) {
    const sas = ordered(['sasaran']), progs = ordered(['program']), ik = IK(y);
    let no = 0; const b1 = ik.any ? ik.flatMap((t) => t.sas).map((x) => { no++; const R = Math.max(1, x.inds.length); return x.inds.map((i, k) => `<tr>${k === 0 ? `<td rowspan="${R}" class="c">${no}</td><td rowspan="${R}">${esc(x.text)}</td>` : ''}<td>${esc(i.nama)}</td><td class="c">${esc(wu(nv(i.target), i.satuan))}</td></tr>`).join(''); }).join('') : sas.map((n) => { no++; const ii = indsOf(n).length ? indsOf(n) : [null], R = ii.length; return ii.map((i, k) => `<tr>${k === 0 ? `<td rowspan="${R}" class="c">${no}</td><td rowspan="${R}">${esc(nm(n))}</td>` : ''}<td>${i ? esc(i.nama) : ''}</td><td class="c">${i ? esc(wu(annual(i, y), i.satuan)) : ''}</td></tr>`).join(''); }).join('');
    const tot = progs.reduce((a, p) => a + paguN(p, y), 0);
    const b2 = progs.map((p, k) => `<tr data-g="pkp"><td class="c">${k + 1}</td><td colspan="2">${esc(nm(p))}</td><td class="r">${fmt(paguN(p, y))}</td></tr>`).join('') + `<tr class="g"><td></td><td colspan="2" class="r">JUMLAH</td><td class="r" data-f="SUM({SUM:pkp})">${fmt(tot)}</td></tr>`;
    const th = '<thead><tr><th style="width:30px">No</th><th>Sasaran Strategis</th><th>Indikator Kinerja</th><th>Target</th></tr></thead>';
    return doc('PK SAKIP', ['PERJANJIAN KINERJA TAHUN ' + y, 'JABATAN STRUKTURAL ESELON II', inst().toUpperCase()], th, b1 + `<tr class="g g2"><td></td><td colspan="2">PROGRAM</td><td class="c">ANGGARAN (Rp)</td></tr>` + b2, auto, y, 'A4');
  }
  // 3. RKT
  function dRKT(y, P, auto) {
    let body = '';
    const ik = IK(y);
    if (ik.any) {
      ik.flatMap((t) => t.sas).forEach((x) => {
        const subIds = new Set(x.inds.flatMap((i) => i.sub_ids.map(Number))), all = x.inds.some((i) => i.sub_all);
        const items = ordered(LV3).filter((n) => all || (n.level === 'subkegiatan' ? subIds.has(n.id) : EP.flat((m) => m.level === 'subkegiatan' && subIds.has(m.id) && EP.path(m).includes(n)).length)); const R = Math.max(1, items.length);
        const left = `<td rowspan="${R}">${esc(x.text)}</td><td rowspan="${R}">${L(x.inds.map((i) => i.nama))}</td><td rowspan="${R}" class="c">${L(x.inds.map((i) => wu(nv(i.target), i.satuan)))}</td>`;
        if (!items.length) body += `<tr>${left}<td></td><td></td><td></td><td></td></tr>`;
        items.forEach((n, k) => { body += `<tr class="${n.level === 'program' ? 'g g2' : n.level === 'kegiatan' ? 'g g3' : ''}">${k === 0 ? left : ''}<td>${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td><td>${L(indsOf(n).map((i) => i.nama))}</td><td class="c">${L(indsOf(n).map((i) => wu(annual(i, y), i.satuan)))}</td><td class="r">${fmt(paguN(n, y))}</td></tr>`; });
      });
      const th0 = `<thead><tr><th colspan="3">Sasaran Strategis</th><th colspan="4">Program / Kegiatan / Sub Kegiatan</th></tr><tr><th>Uraian</th><th>Indikator Kinerja</th><th>Target</th><th>Uraian</th><th>Indikator Kinerja</th><th>Target</th><th>Alokasi ${y} (Rp)</th></tr></thead>`;
      return doc('RKT', ['RENCANA KINERJA TAHUNAN', inst(), 'TAHUN ' + y], th0, body, auto, y);
    }
    ordered(['sasaran']).forEach((s) => {
      const items = ordered(LV3).filter((n) => EP.path(n).includes(s)); const R = Math.max(1, items.length);
      const left = `<td rowspan="${R}">${esc(nm(s))}</td><td rowspan="${R}">${L(indsOf(s).map((i) => i.nama))}</td><td rowspan="${R}" class="c">${L(indsOf(s).map((i) => wu(annual(i, y), i.satuan)))}</td>`;
      if (!items.length) body += `<tr>${left}<td></td><td></td><td></td><td></td></tr>`;
      items.forEach((n, k) => { body += `<tr class="${n.level === 'program' ? 'g g2' : n.level === 'kegiatan' ? 'g g3' : ''}">${k === 0 ? left : ''}<td>${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td><td>${L(indsOf(n).map((i) => i.nama))}</td><td class="c">${L(indsOf(n).map((i) => wu(annual(i, y), i.satuan)))}</td><td class="r">${fmt(paguN(n, y))}</td></tr>`; });
    });
    const th = `<thead><tr><th colspan="3">Sasaran Strategis</th><th colspan="4">Program / Kegiatan / Sub Kegiatan</th></tr><tr><th>Uraian</th><th>Indikator Kinerja</th><th>Target</th><th>Uraian</th><th>Indikator Kinerja</th><th>Target</th><th>Alokasi ${y} (Rp)</th></tr></thead>`;
    return doc('RKT', ['RENCANA KINERJA TAHUNAN', inst(), 'TAHUN ' + y], th, body, auto, y);
  }
  // 4. Rencana Aksi (per jenjang)
  const leftRight = (jj) => (jj === '2' ? { left: ['tujuan'], right: ['sasaran'], lh: 'Tujuan', rh: 'Sasaran Strategis' } : { left: ['sasaran'], right: jj === '3' ? ['program', 'kegiatan'] : LV3, lh: 'Sasaran Strategis', rh: 'Program / Kegiatan / Sub Kegiatan' });
  function dRA(y, P, auto, ex) {
    const jj = ex.jj || '2', M = leftRight(jj); let body = '', no = 0;
    const twc = (n) => TW.map((k) => `<td class="c">${L(indsOf(n).map((i) => tI(y, i, k)))}</td>`).join('');
    ordered(M.left).forEach((lf) => {
      const items = ordered(M.right).filter((n) => EP.path(n).includes(lf)); if (!items.length && jj !== '2') return; no++;
      const R = Math.max(1, items.length);
      const left = `<td rowspan="${R}" class="c">${no}.</td><td rowspan="${R}">${esc(nm(lf))}</td><td rowspan="${R}">${L(lf.inds.map((i) => i.nama))}</td>${TW.map((k) => `<td rowspan="${R}" class="c">${L(lf.inds.map((i) => tI(y, i, k)))}</td>`).join('')}<td rowspan="${R}" class="c">${L(lf.inds.map((i) => wu(annual(i, y), i.satuan)))}</td>`;
      if (!items.length) body += `<tr>${left}${'<td></td>'.repeat(11)}</tr>`;
      items.forEach((n, k) => { const det = jj !== '4' || n.level === 'subkegiatan'; body += `<tr class="${n.level === 'program' ? 'g g2' : n.level === 'kegiatan' && jj === '4' ? 'g g3' : ''}">${k === 0 ? left : ''}<td>${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td><td>${det ? L(indsOf(n).map((i) => i.nama)) : ''}</td>${det ? twc(n) : '<td></td>'.repeat(4)}<td class="c">${det ? L(indsOf(n).map((i) => wu(annual(i, y), i.satuan))) : ''}</td><td class="r">${fmt(paguN(n, y))}</td><td>${esc(n.pj || '').replace(/\n/g, '<br>')}</td><td>${L(indsOf(n).map((i) => (rowI(y, i) || {}).ket || ''))}</td></tr>`; });
    });
    const th = `<thead><tr><th rowspan="3">No</th><th colspan="7">${M.lh}</th><th colspan="10">${M.rh}</th></tr>
      <tr><th rowspan="2">Uraian</th><th rowspan="2">Indikator Kinerja</th><th colspan="4">Target Capaian</th><th rowspan="2">Kondisi s.d. Akhir Tahun</th><th rowspan="2">Uraian</th><th rowspan="2">Indikator Kinerja</th><th colspan="4">Target Capaian</th><th rowspan="2">Kondisi s.d. Akhir Tahun</th><th rowspan="2">Pagu Anggaran (Rp)</th><th rowspan="2">Penanggung Jawab</th><th rowspan="2">Ket.</th></tr>
      <tr>${TW.map((k) => `<th>${TWL[k]}</th>`).join('')}${TW.map((k) => `<th>${TWL[k]}</th>`).join('')}</tr></thead>`;
    return doc('Rencana Aksi ' + JJ[jj], ['RENCANA AKSI KINERJA JABATAN STRUKTURAL ' + JJ[jj], inst().toUpperCase(), 'TAHUN ANGGARAN ' + y], th, body, auto, y);
  }
  // 5. Laporan Kinerja (per jenjang, s.d. triwulan)
  function dLK(y, P, auto, ex) {
    const jj = ex.jj || '2', tw = ex.tw || '4', M = leftRight(jj); let body = '', no = 0;
    ordered(M.left).forEach((lf) => {
      const items = ordered(M.right).filter((n) => EP.path(n).includes(lf)); if (!items.length && jj !== '2') return; no++;
      const R = Math.max(1, items.length), c = indCells(lf, y, tw);
      const left = `<td rowspan="${R}" class="c">${no}.</td><td rowspan="${R}">${esc(nm(lf))}</td><td rowspan="${R}">${c[0]}</td><td rowspan="${R}" class="c">${c[2]}</td><td rowspan="${R}" class="c">${c[3]}</td><td rowspan="${R}" class="c">${c[4]}</td>`;
      if (!items.length) body += `<tr>${left}${'<td></td>'.repeat(8)}</tr>`;
      items.forEach((n, k) => { const d = indCells(n, y, tw); body += `<tr${n.level === 'program' ? ' style="font-weight:700"' : ''}>${k === 0 ? left : ''}<td>${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td><td>${d[0]}</td><td class="c">${d[2]}</td><td class="c">${d[3]}</td><td class="c">${d[4]}</td><td class="r">${fmt(paguN(n, y))}</td><td class="r">${fmt(relN(n, y, tw))}</td><td class="c">${pct(serap(n, y, tw))}</td></tr>`; });
    });
    const th = `<thead><tr><th rowspan="2">No</th><th colspan="5">${M.lh}</th><th colspan="8">${M.rh}</th></tr><tr><th>Uraian</th><th>Indikator Kinerja</th><th>Target</th><th>Realisasi</th><th>Capaian (%)</th><th>Uraian</th><th>Indikator Kinerja</th><th>Target</th><th>Realisasi</th><th>Capaian (%)</th><th>Pagu (Rp)</th><th>Realisasi Anggaran (Rp)</th><th>Serapan (%)</th></tr></thead>`;
    return doc('Laporan Kinerja', ['LAPORAN KINERJA JABATAN STRUKTURAL ' + JJ[jj], inst().toUpperCase(), `TAHUN ${y} — S.D. ${TWL[tw]}`], th, body, auto, y);
  }
  // 6. Pengukuran Kinerja
  // uraian dengan data pengukuran (target atau realisasi tahun berkenaan)
  const hasData = (n, y) => indsOf(n).some((i) => { const t = (i.targets || {})[y]; if (t != null && String(t).trim() !== '') return true; return [1, 2, 3, 4].some((k) => { const r = rI(y, i, String(k)); return r != null && String(r).trim() !== ''; }); });
  function dUkur(y, P, auto, ex) {
    const jj = ex.jj || '2', tw = ex.tw || '4'; let no = 0;
    const body = ordered(jjLv[jj]).filter((n) => indsOf(n).length && hasData(n, y)).map((n) => { no++; const R = indsOf(n).length; return indsOf(n).map((i, k) => { const c = capI(y, i, tw); return `<tr>${k === 0 ? `<td rowspan="${R}" class="c">${no}</td><td rowspan="${R}">${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td>` : ''}<td>${esc(i.nama)}</td><td class="c">${esc(i.satuan || '')}</td><td class="c">${esc(tgtAt(y, i, tw) || '')}</td><td class="c">${esc(realAt(y, i, tw))}</td><td class="c">${pct(c)}</td><td class="c">${kat(c)}</td></tr>`; }).join(''); }).join('');
    const th = `<thead><tr><th>No</th><th>${jj === '2' ? 'Sasaran Strategis' : 'Program / Kegiatan / Sub Kegiatan'}</th><th>Indikator Kinerja</th><th>Satuan</th><th>Target</th><th>Realisasi</th><th>Capaian (%)</th><th>Kategori</th></tr></thead>`;
    return doc('Pengukuran Kinerja', ['PENGUKURAN KINERJA ' + JJ[jj], inst().toUpperCase(), `TAHUN ${y} — S.D. ${TWL[tw]}`], th, body, auto, y, 'A4');
  }
  // 7. Tahap Capaian (per triwulan)
  function dTahap(y, P, auto, ex) {
    const jj = ex.jj || '2'; let no = 0;
    const body = ordered(jjLv[jj]).filter((n) => indsOf(n).length && hasData(n, y)).map((n) => { no++; const R = indsOf(n).length; return indsOf(n).map((i, k) => `<tr>${k === 0 ? `<td rowspan="${R}" class="c">${no}</td><td rowspan="${R}">${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td>` : ''}<td>${esc(i.nama)}</td><td class="c">${esc(wu(annual(i, y), i.satuan))}</td>${TW.map((t) => `<td class="c">${esc(tI(y, i, t))}</td><td class="c">${esc(rI(y, i, t))}</td><td class="c">${rI(y, i, t) !== '' ? pct(capI(y, i, t)) : ''}</td>`).join('')}</tr>`).join(''); }).join('');
    const th = `<thead><tr><th rowspan="2">No</th><th rowspan="2">Uraian</th><th rowspan="2">Indikator Kinerja</th><th rowspan="2">Target ${y}</th>${TW.map((k) => `<th colspan="3">${TWL[k]}</th>`).join('')}</tr><tr>${TW.map(() => '<th>T</th><th>R</th><th>%</th>').join('')}</tr></thead>`;
    return doc('Tahap Capaian', ['TAHAPAN CAPAIAN KINERJA PER TRIWULAN ' + JJ[jj], inst().toUpperCase(), 'TAHUN ' + y], th, body, auto, y);
  }
  // 8. Capaian Anggaran (Tabel IV)
  function dCAng(y, P, auto, ex) {
    const tw = ex.tw || '4'; const progs = ordered(['program']);
    const row = (n) => { const p = paguN(n, y), rc = renN(n, y, tw), rl = relN(n, y, tw); return `<tr class="${n.level === 'program' ? 'g g2' : n.level === 'kegiatan' ? 'g g3' : ''}"><td class="k">${esc(n.kode || '')}</td><td>${esc(nm(n))}</td><td class="r">${fmt(p)}</td><td class="r">${fmt(rc)}</td><td class="r">${fmt(rl)}</td><td class="c">${rc && rl != null ? pct((rl / rc) * 100) : ''}</td><td class="c">${pct(serap(n, y, tw))}</td></tr>`; };
    const body = ordered(LV3).map(row).join('');
    const tp = progs.reduce((a, p) => a + paguN(p, y), 0), tr = progs.reduce((a, p) => a + (relN(p, y, tw) || 0), 0), trc = progs.reduce((a, p) => a + (renN(p, y, tw) || 0), 0);
    const th = `<thead><tr><th>Kode</th><th>Program / Kegiatan / Sub Kegiatan</th><th>Pagu (Rp)</th><th>Rencana s.d. ${TWL[tw]} (Rp)</th><th>Realisasi s.d. ${TWL[tw]} (Rp)</th><th>% thd Rencana</th><th>% thd Pagu</th></tr></thead>`;
    return doc('Capaian Anggaran', ['TABEL IV — CAPAIAN ANGGARAN', inst().toUpperCase(), `TAHUN ANGGARAN ${y} — S.D. ${TWL[tw]}`], th, body + `<tr class="g"><td></td><td class="r">JUMLAH</td><td class="r">${fmt(tp)}</td><td class="r">${fmt(trc)}</td><td class="r">${fmt(tr)}</td><td class="c">${trc ? pct((tr / trc) * 100) : ''}</td><td class="c">${tp ? pct((tr / tp) * 100) : ''}</td></tr>`, auto, y);
  }
  // 9. Capaian Anggaran Pendukung Sasaran (format Sheet6)
  function dCAPS(y, P, auto) {
    const ys = EP.years(); let body = '', no = 0;
    ordered(['sasaran']).forEach((s) => {
      const progs = ordered(['program']).filter((p) => EP.path(p).includes(s)); const rows = [];
      progs.forEach((p) => { const subs = subsOf(p).sort(byK); (subs.length ? subs : [null]).forEach((sb, k) => rows.push({ p, sb, first: k === 0, n: Math.max(1, subs.length) })); });
      if (!rows.length) return; no++;
      rows.forEach((r, k) => {
        const tw = TW.map((t) => { const pg = r.sb ? paguN(r.sb, y) : 0, T = r.sb ? pn(get(rowN(y, r.sb), 't', t)) : null, R = r.sb ? pn(get(rowN(y, r.sb), 'r', t)) : null; return `<td class="r">${fmt(T)}</td><td class="r">${fmt(R)}</td><td class="c">${pg && T != null ? pct((T / pg) * 100) : ''}</td><td class="c">${pg && R != null ? pct((R / pg) * 100) : ''}</td>`; }).join('');
        body += `<tr>${k === 0 ? `<td rowspan="${rows.length}" class="c">${no}</td><td rowspan="${rows.length}">${esc(nm(s))}</td><td rowspan="${rows.length}">${L(indsOf(s).map((i) => i.nama))}</td><td rowspan="${rows.length}" class="c">${L(indsOf(s).map((i) => i.satuan || ''))}</td><td rowspan="${rows.length}" class="c">${L(indsOf(s).map((i) => annual(i, y) || ''))}</td>` : ''}${r.first ? `<td rowspan="${r.n}">${esc(nm(r.p))}</td><td rowspan="${r.n}" class="r">${fmt(paguN(r.p, y))}</td>` : ''}<td>${r.sb ? esc(nm(r.sb)) : ''}</td><td class="r">${r.sb ? fmt(paguN(r.sb, y)) : ''}</td>${tw}</tr>`;
      });
    });
    const th = `<thead><tr><th rowspan="3">No</th><th rowspan="3">Sasaran Strategis</th><th rowspan="3">Indikator Kinerja</th><th rowspan="3">Satuan</th><th rowspan="3">Target</th><th rowspan="3">Program</th><th rowspan="3">Anggaran</th><th rowspan="3">Sub Kegiatan</th><th rowspan="3">Anggaran</th>${TW.map((k) => `<th colspan="4">Triwulan ${k}</th>`).join('')}</tr>
      <tr>${TW.map(() => '<th colspan="2">Rp</th><th colspan="2">%</th>').join('')}</tr><tr>${TW.map(() => '<th>T</th><th>R</th><th>T</th><th>R</th>').join('')}</tr></thead>`;
    return doc('Capaian Anggaran Pendukung Sasaran', ['CAPAIAN ANGGARAN PENDUKUNG SASARAN', inst(), `PERIODE ${ys[0]}-${ys[ys.length - 1]}`, 'TAHUN ' + y], th, body, auto, y);
  }
  // 10. Capaian Sasaran
  function dCSas(y, P, auto, ex) {
    const tw = ex.tw || '4'; let no = 0;
    const ik = IK(y);
    const body = ik.any ? ik.flatMap((t) => t.sas).map((x) => { no++; const R = Math.max(1, x.inds.length);
      const subIds = new Set(x.inds.flatMap((i) => i.sub_ids.map(Number))), all = x.inds.some((i) => i.sub_all), sb = EP.flat((n) => n.level === 'subkegiatan' && (all || subIds.has(n.id)));
      const pg = sb.reduce((a, n) => a + paguN(n, y), 0), rl = sb.reduce((a, n) => a + (relN(n, y, tw) || 0), 0);
      return x.inds.map((i, k) => `<tr>${k === 0 ? `<td rowspan="${R}" class="c">${no}</td><td rowspan="${R}">${esc(x.text)}</td>` : ''}<td>${esc(i.nama)}</td><td class="c">${esc(i.satuan)}</td><td class="c">${nv(i.target)}</td><td class="c">${nv(i.realisasi)}</td><td class="c">${pct(i.capaian)}</td><td class="c">${kat(i.capaian)}</td>${k === 0 ? `<td rowspan="${R}" class="r">${fmt(pg)}</td><td rowspan="${R}" class="r">${fmt(rl)}</td><td rowspan="${R}" class="c">${pct(pg ? (rl / pg) * 100 : null)}</td>` : ''}</tr>`).join(''); }).join('') : ordered(['sasaran']).map((s) => { no++; const ii = indsOf(s).length ? indsOf(s) : [null], R = ii.length, progs = ordered(['program']).filter((p) => EP.path(p).includes(s)); const pg = progs.reduce((a, p) => a + paguN(p, y), 0), rl = progs.reduce((a, p) => a + (relN(p, y, tw) || 0), 0);
      return ii.map((i, k) => { const c = i ? capI(y, i, tw) : null; return `<tr>${k === 0 ? `<td rowspan="${R}" class="c">${no}</td><td rowspan="${R}">${esc(nm(s))}</td>` : ''}<td>${i ? esc(i.nama) : ''}</td><td class="c">${i ? esc(i.satuan || '') : ''}</td><td class="c">${i ? esc(tgtAt(y, i, tw) || '') : ''}</td><td class="c">${i ? esc(realAt(y, i, tw)) : ''}</td><td class="c">${pct(c)}</td><td class="c">${kat(c)}</td>${k === 0 ? `<td rowspan="${R}" class="r">${fmt(pg)}</td><td rowspan="${R}" class="r">${fmt(rl)}</td><td rowspan="${R}" class="c">${pg ? pct((rl / pg) * 100) : ''}</td>` : ''}</tr>`; }).join(''); }).join('');
    const th = `<thead><tr><th rowspan="2">No</th><th rowspan="2">Sasaran Strategis</th><th rowspan="2">Indikator Kinerja</th><th rowspan="2">Satuan</th><th colspan="4">Kinerja</th><th colspan="3">Anggaran Program Pendukung</th></tr><tr><th>Target</th><th>Realisasi</th><th>Capaian (%)</th><th>Kategori</th><th>Pagu (Rp)</th><th>Realisasi (Rp)</th><th>Serapan (%)</th></tr></thead>`;
    return doc('Capaian Sasaran', ['CAPAIAN SASARAN STRATEGIS', inst().toUpperCase(), `TAHUN ${y} — S.D. ${TWL[tw]}`], th, body, auto, y);
  }
  // 11. Efisiensi
  function dEfi(y, P, auto, ex) {
    const jj = ex.jj || '2', tw = ex.tw || '4'; let no = 0;
    const body = ordered(jjLv[jj]).filter((n) => hasData(n, y) || n.level === 'sasaran' || paguN(n, y) > 0).map((n) => { const progs = n.level === 'sasaran' ? ordered(['program']).filter((p) => EP.path(p).includes(n)) : [n]; const pg = progs.reduce((a, p) => a + paguN(p, y), 0), rl = progs.reduce((a, p) => a + (relN(p, y, tw) || 0), 0); const ck = capN(y, n, tw), sa = pg ? (rl / pg) * 100 : null; if (ck == null && sa == null) return ''; no++; const ef = ck != null && sa != null ? ck - sa : null;
      return `<tr><td class="c">${no}</td><td>${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td><td class="c">${pct(ck)}</td><td class="r">${fmt(pg)}</td><td class="r">${fmt(rl)}</td><td class="c">${pct(sa)}</td><td class="c">${pct(ef)}</td><td class="c">${ef == null ? '' : ef >= 0 ? 'Efisien' : 'Kurang efisien'}</td></tr>`; }).join('');
    const th = `<thead><tr><th>No</th><th>${jj === '2' ? 'Sasaran Strategis' : 'Program / Kegiatan / Sub Kegiatan'}</th><th>Capaian Kinerja (%)</th><th>Pagu (Rp)</th><th>Realisasi (Rp)</th><th>Serapan Anggaran (%)</th><th>Tingkat Efisiensi (%)</th><th>Keterangan</th></tr></thead>`;
    return doc('Efisiensi', ['ANALISIS EFISIENSI PENGGUNAAN SUMBER DAYA ' + JJ[jj], inst().toUpperCase(), `TAHUN ${y} — S.D. ${TWL[tw]}`], th, body, auto, y, 'A4');
  }
  // 12. Laporan per Eselon (dikelompokkan menurut penanggung jawab)
  function dLEs(y, P, auto, ex) {
    const jj = ex.jj || '3', tw = ex.tw || '4', grp = new Map();
    ordered(jjLv[jj]).filter((n) => hasData(n, y)).forEach((n) => { String(n.pj || '(tanpa penanggung jawab)').split(/\r?\n/).filter(Boolean).forEach((pj) => { if (!grp.has(pj)) grp.set(pj, []); grp.get(pj).push(n); }); });
    let body = '';
    [...grp.entries()].forEach(([pj, list]) => {
      body += `<tr class="g g2"><td colspan="9">${esc(pj)}</td></tr>`;
      list.forEach((n) => { const ii = indsOf(n).length ? indsOf(n) : [null], R = ii.length; ii.forEach((i, k) => { const c = i ? capI(y, i, tw) : null; body += `<tr>${k === 0 ? `<td rowspan="${R}">${esc((n.kode ? n.kode + ' ' : '') + nm(n))}</td>` : ''}<td>${i ? esc(i.nama) : ''}</td><td class="c">${i ? esc(wu(tgtAt(y, i, tw), i.satuan)) : ''}</td><td class="c">${i ? esc(realAt(y, i, tw)) : ''}</td><td class="c">${pct(c)}</td><td class="c">${kat(c)}</td>${k === 0 ? `<td rowspan="${R}" class="r">${fmt(paguN(n, y))}</td><td rowspan="${R}" class="r">${fmt(relN(n, y, tw))}</td><td rowspan="${R}" class="c">${pct(serap(n, y, tw))}</td>` : ''}</tr>`; }); });
    });
    const th = '<thead><tr><th>Uraian</th><th>Indikator Kinerja</th><th>Target</th><th>Realisasi</th><th>Capaian (%)</th><th>Kategori</th><th>Pagu (Rp)</th><th>Realisasi (Rp)</th><th>Serapan (%)</th></tr></thead>';
    return doc('Laporan Es.', ['LAPORAN KINERJA ' + JJ[jj] + ' PER PENANGGUNG JAWAB', inst().toUpperCase(), `TAHUN ${y} — S.D. ${TWL[tw]}`], th, body, auto, y);
  }
  // 13. Rekap SAKIP
  function dRekap(y, P, auto, ex) {
    const tw = ex.tw || '4';
    const body = ['tujuan', 'sasaran', 'program', 'kegiatan', 'subkegiatan'].map((lv) => {
      const nodes = ordered([lv]), inds = nodes.flatMap((n) => indsOf(n)), caps = inds.map((i) => (realAt(y, i, tw) !== '' ? capI(y, i, tw) : null)).filter((c) => c != null);
      const a = avg(caps), ok = caps.filter((c) => c >= 100).length;
      const pg = lv === 'program' ? nodes.reduce((s, n) => s + paguN(n, y), 0) : 0;
      const rl = lv === 'program' ? nodes.reduce((s, n) => s + (relN(n, y, tw) || 0), 0) : 0;
      return `<tr><td>${esc(EP.LEVEL_LABEL[lv])}</td><td class="c">${nodes.length}</td><td class="c">${inds.length}</td><td class="c">${caps.length}</td><td class="c">${ok}</td><td class="c">${pct(a)}</td><td class="c">${kat(a)}</td><td class="r">${lv === 'program' ? fmt(pg) : ''}</td><td class="r">${lv === 'program' ? fmt(rl) : ''}</td><td class="c">${lv === 'program' && pg ? pct((rl / pg) * 100) : ''}</td></tr>`;
    }).join('');
    const th = '<thead><tr><th>Level</th><th>Jumlah Uraian</th><th>Jumlah Indikator</th><th>Indikator Berealisasi</th><th>Capaian ≥ 100%</th><th>Rata-rata Capaian (%)</th><th>Kategori</th><th>Pagu (Rp)</th><th>Realisasi (Rp)</th><th>Serapan (%)</th></tr></thead>';
    return doc('Rekap SAKIP', ['REKAPITULASI SAKIP', inst().toUpperCase(), `TAHUN ${y} — S.D. ${TWL[tw]}`], th, body, auto, y, 'A4');
  }

  const DEFS = [
    ['sk_renstra', 'Renstra', 'Tujuan dan sasaran strategis beserta indikator, kondisi awal, target per tahun, penanggung jawab.', dRenstra, {}],
    ['sk_pk', 'PK', 'Perjanjian kinerja Eselon II: sasaran strategis, indikator, target, dan anggaran program.', dPK, { yr: true }],
    ['sk_rkt', 'RKT', 'Rencana Kinerja Tahunan: sasaran strategis dan program/kegiatan/sub kegiatan dengan alokasi anggaran.', dRKT, { yr: true }],
    ['sk_ra', 'Rencana Aksi', 'Rencana aksi kinerja per jenjang jabatan dengan target per triwulan.', dRA, { yr: true, ex: [EXJJ] }],
    ['sk_lk', 'Laporan Kinerja', 'Target, realisasi, capaian kinerja dan anggaran per jenjang s.d. triwulan.', dLK, { yr: true, ex: [EXJJ, EXTW] }],
    ['sk_ukur', 'Pengukuran Kinerja', 'Pengukuran capaian indikator kinerja dan kategorinya.', dUkur, { yr: true, ex: [EXJJ, EXTW] }],
    ['sk_tahap', 'Tahap Capaian', 'Target, realisasi, dan capaian kinerja per triwulan (TW I–IV).', dTahap, { yr: true, ex: [EXJJ] }],
    ['sk_cang', 'Capaian Anggaran', 'Tabel IV: pagu, rencana, realisasi, dan persentase serapan anggaran.', dCAng, { yr: true, ex: [EXTW] }],
    ['sk_csas', 'Capaian Sasaran', 'Capaian indikator sasaran strategis dan serapan anggaran program pendukung.', dCSas, { yr: true, ex: [EXTW] }],
    ['sk_efi', 'Efisiensi', 'Perbandingan capaian kinerja dengan serapan anggaran.', dEfi, { yr: true, ex: [EXJJ, EXTW] }],
    ['sk_les', 'Laporan Es.', 'Capaian kinerja dan anggaran dikelompokkan per penanggung jawab (eselon).', dLEs, { yr: true, ex: [Object.assign({}, EXJJ, { def: '3' }), EXTW] }]
  ];
  // dokumen dengan pilihan pejabat penanda tangan
  const PJ_DOCS = ['sk_renstra', 'sk_pk', 'sk_ra', 'sk_lk', 'sk_ukur', 'sk_tahap', 'sk_csas', 'sk_efi', 'sk_les'];
  if (EP.cetakAdd) DEFS.forEach(([k, label, ket, fn, o]) => {
    const pj = PJ_DOCS.includes(k), ex0 = o.ex || [];
    EP.cetakAdd(k, Object.assign({ label, ket, group: 'SAKIP', sakip: true }, o, {
      fn: (y, P, auto, ex) => {
        CUR_PJ = (ex && ex.pj) || ''; const I = pj && CUR_PJ && EP.pjInfo ? EP.pjInfo(CUR_PJ) : null;
        // isian tabel mengikuti pejabat: jenjang dari jabatannya, baris hanya yang menjadi tanggung jawabnya (Kepala Dinas: semua)
        const jf = ex0.find((f) => f.id === 'jj'); let ex2 = ex;
        if (I && !I.kadis) PJF = { id: CUR_PJ, y };
        if (pj && jf) ex2 = Object.assign({}, ex, { jj: I && !I.kadis ? I.jj : jf.def });
        try { return fn(y, P, auto, ex2); } finally { CUR_PJ = ''; PJF = null; }
      },
      ex: pj && EP.pejabatEx ? () => ex0.filter((f) => f.id !== 'jj').concat([EP.pejabatEx()]) : ex0
    }));
  });
  EP.sakipReady = () => S.ok;
  // dipakai menu Dalev (ringkasan pengendalian & evaluasi)
  EP.sakipCalc = { capI, paguN, renN, relN, serap, capN, subsOf, ordered, nm, get: (y, n) => rowN(y, n) };
})();
