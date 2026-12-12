/* e-planner — dokumen cetak dengan format baku (RKT, Matrik Renja, Matrik Renja-P, Rencana Aksi, Evaluasi Renstra)
   + menu input "Realisasi Renstra" 2026–2030 (baseline 2025) yang hanya meminta data yang belum ada di aplikasi. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const U = () => EP.cetakUtil || {};
  const SC = ['program', 'kegiatan', 'subkegiatan'];
  const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || (a.urutan || 0) - (b.urutan || 0) || a.id - b.id;
  const nm = (n) => (n ? (EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja || '' : n.kinerja || '') : '');
  const kids = (n, lv) => (n ? n.children.filter((c) => c.level === lv).sort(byK) : []);
  const lvl = (lv) => EP.flat((n) => n.level === lv).sort(byK);
  const st = () => EP.state.settings || {};
  const br = (a) => a.map((x) => esc(x == null ? '' : x)).join('<br>');
  const yrs = () => EP.years();
  const Y0 = () => yrs()[0], YN = () => yrs()[yrs().length - 1];
  const logo = () => new URL('assets/img/lambang-bengkalis.png', location.href).href;
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  // angka: terima "1.234,5" / "1234.5" / "70,61" / "100 %"
  const pn = (v) => {
    if (v == null) return null; let s = String(v).trim().replace(/%$/, '').trim(); if (!s) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(',', '.');
    const x = parseFloat(s); return isFinite(x) ? x : null;
  };
  const fN = (v, d) => (v == null || !isFinite(v) ? '' : (+v).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: d == null ? 2 : d }));
  const fRp = (v) => (v == null || !isFinite(v) ? '' : (+v).toLocaleString('id-ID', { maximumFractionDigits: 0 }));
  const fRp2 = (v) => (v == null || !isFinite(v) ? '-' : (+v).toLocaleString('id-ID', { maximumFractionDigits: 0 }));
  const fP = (v) => (v == null || !isFinite(v) ? '-' : (+v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const tv = (i, y) => (i && i.targets ? i.targets[y] : '');
  const wu = (v, s) => (String(v == null ? '' : v).trim() === '' ? '' : String(v).trim() + (s ? ' ' + s : ''));
  const isLeaf = (n) => (EP.isLeaf ? EP.isLeaf(n) : n.level === 'subkegiatan');
  const subsOf = (n) => (n.level === 'subkegiatan' ? [n] : EP.flat((x) => x.level === 'subkegiatan' && EP.path(x).includes(n)));
  const paguRenja = (n, y, P) => {
    const one = (s) => { if (P) { const r = s.pagu_renja, v = r && r[y + 'P']; if (v != null && v !== '') return +v; } return EP.renjaEff ? EP.renjaEff(s, String(y)) : +(s.pagu && s.pagu[y]) || 0; };
    return isLeaf(n) && n.level === 'subkegiatan' ? one(n) : subsOf(n).reduce((a, s) => a + one(s), 0);
  };
  const paguRenstra = (n, y) => subsOf(n).reduce((a, s) => a + (+(s.pagu && s.pagu[y]) || 0), 0);
  const kadis = () => {
    const P = (EP.state.pegawai || []).filter((p) => p.aktif !== false), s = st();
    const p = P.find((x) => /^(plt\.?\s*)?kepala dinas/i.test(x.jabatan || '')) || {};
    const plt = /plt/i.test((p.jabatan || '') + ' ' + (p.ket || ''));
    return { plt, nama: p.nama || s.kepala_nama || '', pangkat: p.pangkat || '', nip: String(p.nip || s.kepala_nip || '').replace(/\s+/g, '') };
  };
  const unitOrg = () => st().kode_unit || '2.11.1.03.0.0.00.14.0000';
  const inst = () => st().nama_instansi || 'Dinas Lingkungan Hidup';
  const wrap = (title, css, body, auto) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${body}${auto ? '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' : ''}</body></html>`;
  const BASE = (size) => `@page{size:${size} landscape;margin:10mm 9mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}
    table{border-collapse:collapse;width:100%}th,td{border:.6pt solid #000;vertical-align:top;overflow-wrap:anywhere}th{font-weight:700;text-align:center;vertical-align:middle}
    thead{display:table-header-group}tr{page-break-inside:avoid}.c{text-align:center}.r{text-align:right;white-space:nowrap}.b{font-weight:700}
    @media screen{body{padding:14px;background:#fff}}`;

  /* ---------- realisasi (menu Realisasi = tabel ep_sakip) ---------- */
  let SK = null, SKsrc = null;
  const skIdx = () => { if (SK && SKsrc === EP.state.sakip) return SK; SK = new Map(); SKsrc = EP.state.sakip; (EP.state.sakip || []).forEach((r) => SK.set(r.tahun + '|' + (r.ind_id ? 'i' + r.ind_id : 'n' + r.node_id), r)); return SK; };
  const skRow = (y, kind, id) => skIdx().get(y + '|' + kind + id);
  const rAt = (y, kind, id, tw) => { const r = skRow(y, kind, id); if (!r || !r.r) return null; for (let k = +tw; k >= 1; k--) { const v = pn(r.r[k]); if (v != null) return v; } return null; };
  const rExact = (y, kind, id, tw) => { const r = skRow(y, kind, id); return r && r.r ? pn(r.r[tw]) : null; };
  const rpAt = (n, y, tw) => { let any = false; const v = subsOf(n).reduce((a, s) => { const x = rAt(y, 'n', s.id, tw); if (x != null) any = true; return a + (x || 0); }, 0); return any ? v : null; };
  // satuan "tingkat" (persen, indeks, nilai, predikat, rasio): tidak dijumlahkan antar triwulan/tahun
  const level = (sat) => /%|persen|indeks|index|nilai|predikat|rasio|skor/i.test(String(sat || ''));

  /* ---------- data RKA/DPA (total per sub kegiatan) ---------- */
  EP.state.rkaTot = EP.state.rkaTot || null;
  async function loadRkaTot() {
    try { const out = []; for (let f = 0; ; f += 1000) { const { data, error } = await EP.sb.from('ep_rka_total').select('tahun,versi,kode,total').range(f, f + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } const m = new Map(); out.forEach((r) => m.set(r.tahun + '|' + (r.versi || '') + '|' + r.kode, +r.total || 0)); EP.state.rkaTot = m; } catch (_) { EP.state.rkaTot = new Map(); }
  }
  const dpa = (s, y) => { const m = EP.state.rkaTot; const v = m && m.get(y + '||' + s.kode); return v == null ? null : v; };
  /* ---------- isian Evaluasi Renstra (tabel ep_evrenstra) ---------- */
  EP.state.evr = EP.state.evr || null;
  async function loadEvr() { try { const { data, error } = await EP.sb.from('ep_evrenstra').select('*'); if (error) throw error; const m = {}; (data || []).forEach((r) => (m[r.tahun] = r.data || {})); EP.state.evr = m; } catch (_) { EP.state.evr = {}; } }
  if (EP.load && !EP.load._fmt) {
    const base = EP.load;
    EP.load = async function () { const r = await base.apply(this, arguments); if (EP.sb) await Promise.all([loadRkaTot(), loadEvr()]); return r; };
    EP.load._fmt = true;
  }
  const evr = (y) => ((EP.state.evr || {})[y] || {});
  /* ---------- narasi evaluasi (faktor pendorong/penghambat, tindak lanjut) per tahun & triwulan ----------
     disimpan di ep_evrenstra.data.tw[n]; bila belum diisi, memakai narasi hasil impor Monev (ep_monev baris _meta) */
  const NK = ['penghambat', 'pendorong', 'tl_tw', 'tl_rkpd'];
  EP.narGet = (y, tw) => {
    const t = ((evr(y).tw || {})[tw]) || {};
    if (NK.some((k) => String(t[k] || '').trim())) return Object.assign({ _src: 'isian' }, t);
    const m = (EP.monevMeta && EP.monevMeta(y)) || {};
    if (NK.some((k) => String(m[k] || '').trim())) { const o = { _src: 'impor' }; NK.forEach((k) => (o[k] = m[k] || '')); return o; }
    return { _src: '' };
  };
  EP.narSave = async (y, tw, val) => {
    if (!EP.state.evr) await loadEvr();
    const d = JSON.parse(JSON.stringify(evr(y))); d.tw = d.tw || {}; d.tw[tw] = Object.assign({}, d.tw[tw] || {});
    NK.forEach((k) => (d.tw[tw][k] = String(val[k] || '').trim()));
    await saveEvr(y, d);
  };
  EP.narForm = (y, tw0) => {
    const ed = EP.canEdit(), dis = ed ? '' : ' disabled', TW = ['I', 'II', 'III', 'IV'];
    const L = [['penghambat', 'Faktor penghambat pencapaian kinerja'], ['pendorong', 'Faktor pendorong keberhasilan kinerja'], ['tl_tw', 'Tindak lanjut yang diperlukan dalam triwulan berikutnya'], ['tl_rkpd', 'Tindak lanjut yang diperlukan dalam RKPD berikutnya (diisi oleh Kepala Bappeda)']];
    const m = EP.modal({ title: 'Faktor & Tindak Lanjut — Tahun ' + esc(y), size: 'lg',
      body: `<div style="display:flex;gap:10px;align-items:center;margin-bottom:6px"><select class="input" id="nf-tw" style="width:160px">${TW.map((t, i) => `<option value="${i + 1}"${String(i + 1) === String(tw0) ? ' selected' : ''}>Triwulan ${t}</option>`).join('')}</select><span class="muted" id="nf-src" style="font-size:12.5px"></span></div>
        ${L.map(([k, l]) => `<label style="display:block;font-size:12.5px;font-weight:600;color:#334155;margin:12px 0 5px">${l}</label><textarea class="input" id="nf-${k}" rows="3" style="width:100%;height:auto;padding:8px 10px;line-height:1.45"${dis}></textarea>`).join('')}
        <p class="muted" style="font-size:12px;margin:10px 0 0">Teks ini dicetak pada Evaluasi Hasil Renja (Monev) dan Evaluasi Renstra untuk tahun & triwulan yang sama.</p>`,
      foot: ed ? '<button class="btn" data-close>Batal</button><button class="btn primary" id="nf-sv">Simpan</button>' : '<button class="btn" data-close>Tutup</button>' });
    const $ = (s) => m.el.querySelector(s);
    const fill = () => { const n = EP.narGet(y, $('#nf-tw').value); L.forEach(([k]) => ($('#nf-' + k).value = n[k] || '')); $('#nf-src').textContent = n._src === 'impor' ? 'Teks awal dari data Monev hasil impor — simpan untuk menjadikannya isian triwulan ini.' : n._src === 'isian' ? '' : 'Belum diisi.'; };
    (EP.state.evr ? Promise.resolve() : loadEvr()).then(fill); $('#nf-tw').onchange = fill;
    const sv = $('#nf-sv'); if (sv) sv.onclick = async () => {
      const v = {}; L.forEach(([k]) => (v[k] = $('#nf-' + k).value)); sv.disabled = true;
      try { await EP.narSave(y, $('#nf-tw').value, v); EP.toast('Tersimpan'); m.close(); } catch (er) { EP.toast(er.message, true); sv.disabled = false; }
    };
  };

  /* ================= 1. RENCANA KINERJA TAHUNAN ================= */
  function docRKT(y, P, auto) {
    const k = kadis(); let body = '', no = 0;
    lvl('tujuan').forEach((t) => {
      const sas = kids(t, 'sasaran'); const rowsS = sas.map((s) => ({ s, ii: s.inds.length ? s.inds : [null] }));
      const R = Math.max(1, rowsS.reduce((a, x) => a + x.ii.length, 0)); no++;
      const ti = t.inds.length ? t.inds : [null];
      const left = `<td rowspan="${R}" class="c">${no}.</td><td rowspan="${R}">${esc(nm(t))}</td><td rowspan="${R}">${br(ti.map((i) => (i ? i.nama : '')))}</td><td rowspan="${R}" class="c">${br(ti.map((i) => (i ? i.satuan || '' : '')))}</td><td rowspan="${R}" class="c">${br(ti.map((i) => (i ? tv(i, y) || '' : '')))}</td>`;
      let first = true, sn = 0;
      if (!rowsS.length) body += `<tr>${left}<td></td><td></td><td></td><td></td><td></td></tr>`;
      rowsS.forEach(({ s, ii }) => { sn++; ii.forEach((i, j) => { body += `<tr>${first ? left : ''}${j === 0 ? `<td rowspan="${ii.length}" class="c">${sn}.</td><td rowspan="${ii.length}">${esc(nm(s))}</td>` : ''}<td>${i ? esc(i.nama) : ''}</td><td class="c">${i ? esc(i.satuan || '') : ''}</td><td class="c">${i ? esc(tv(i, y) || '') : ''}</td></tr>`; first = false; }); });
    });
    const css = BASE('A4') + `body{font-size:8pt}.hd{text-align:center;font-weight:700;font-size:8.5pt;line-height:1.45;margin-bottom:16pt}.hd img{width:40pt;display:block;margin:0 auto 12pt}
      th,td{padding:5pt 6pt;line-height:1.35}th{font-size:8pt}.ttd{margin:26pt 0 0 58%;line-height:1.15;font-size:8pt}.ttd .g{height:58pt}`;
    const t2 = /kabupaten/i.test(inst()) ? inst() : inst() + ' Kabupaten Bengkalis';
    const head = `<div class="hd"><img src="${logo()}" alt="">Rencana Kinerja Tahunan<br>${esc(t2)}<br>Tahun ${esc(y)}</div>`;
    const th = `<thead><tr><th style="width:3.5%">No.</th><th style="width:17%">Tujuan</th><th style="width:11%">Indikator Tujuan</th><th style="width:5%">Satuan</th><th style="width:5%">Target</th><th style="width:3%">No.</th><th style="width:22.5%">Sasaan Strategis</th><th style="width:17%">Indikator Kinerja</th><th style="width:5%">Satuan</th><th style="width:5%">Target</th></tr></thead>`;
    const ttd = `<div class="ttd">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Bengkalis,&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Januari ${esc(y)}<br>${k.plt ? 'Plt. ' : ''}KEPALA DINAS LINGKUNGAN HIDUP<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;KABUPATEN BENGKALIS<div class="g"></div>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${esc(k.nama)}<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${esc(String(k.pangkat || '').toUpperCase())}<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;NIP. ${esc(k.nip)}</div>`;
    return { titles: ['Rencana Kinerja Tahunan', t2, 'Tahun ' + y], html: wrap('Rencana Kinerja Tahunan ' + y, css, head + `<table>${th}<tbody>${body || '<tr><td colspan="10" class="c">Belum ada tujuan/sasaran di Cascading.</td></tr>'}</tbody></table>` + ttd, auto) };
  }

  /* ================= 2. MATRIK RENJA (SF) ================= */
  const kode5 = (k) => { const t = String(k || '').split('.'); return [t[0] || '', t[1] || '', t[2] || '', t.length >= 5 ? t[3] + '.' + t[4] : '', t.length >= 6 ? String(parseInt(t[5], 10) || t[5]) : '']; };
  const urus = () => { const p = lvl('program')[0], t = String((p && p.kode) || '2.11').split('.'); return [t[0] || '2', t[1] || '11']; };
  function docRenja(y, P, auto) {
    if (P) return docRenjaP(y, auto);
    const y2 = String(+y + 1), u = urus();
    const kc = (k) => k.map((x) => `<td class="k">${esc(x)}</td>`).join('');
    const grp = (k, t) => `<tr class="g">${kc(k)}<td colspan="4" class="b">${esc(t)}</td>${'<td></td>'.repeat(10)}</tr>`;
    let rows = grp([u[0], '', '', '', ''], 'URUSAN PEMERINTAHAN WA JIB YANG TIDAK BERKAITAN DENGAN PELAYANAN DASAR') + grp([u[0], u[1], '', '', ''], 'URUSAN PEMERINTAHAN BIDANG LINGKUNGAN HIDUP');
    lvl('program').forEach((p) => {
      rows += grp(kode5(p.kode), String(nm(p)).toUpperCase());
      kids(p, 'kegiatan').forEach((kg) => {
        rows += grp(kode5(kg.kode), nm(kg));
        kids(kg, 'subkegiatan').forEach((sb) => {
          const pi = p.inds, si = sb.inds, ki = kg.inds;
          rows += `<tr>${kc(kode5(sb.kode))}<td>${esc(nm(sb))}</td><td>${br(pi.map((i) => i.nama))}</td><td>${br(si.map((i) => i.nama))}</td><td>${br(ki.length ? ki.map((i) => i.nama) : [kg.kinerja || ''])}</td>
            <td>${esc(sb.lokasi || 'Kab. Bengkalis')}</td><td class="c">${br(pi.map((i) => wu(tv(i, y), i.satuan)))}</td><td>${br(si.map((i) => wu(tv(i, y), i.satuan)))}</td><td>${br(ki.map((i) => wu(tv(i, y), i.satuan)))}</td>
            <td class="r">${fRp(paguRenja(sb, y, false))}</td><td>${esc(sb.sumber_dana || '')}</td><td>${esc(sb.catatan || '')}</td><td>${br(pi.map((i) => i.nama))}</td><td class="c">${br(pi.map((i) => wu(tv(i, y2), i.satuan)))}</td><td class="r">${fRp(paguRenja(sb, y2, false))}</td></tr>`;
        });
      });
    });
    const css = BASE('A4') + `body{font-size:6pt}.hd{text-align:center;font-weight:700;font-size:7.5pt;line-height:1.5;margin-bottom:12pt}.meta{font-size:6pt;line-height:1.7;margin-bottom:2pt}
      th,td{padding:2pt 3pt;line-height:1.3}th{font-weight:400;font-size:6pt}td.k{text-align:center;white-space:nowrap;padding:2pt 1.5pt}tr.g td{font-weight:700}`;
    const head = `<div class="hd">(SF) Program dan Kegiatan Perangkat Daerah<br>Kabupaten Bengkalis<br>Tahun ${esc(y)}</div><div class="meta">Unit Organisasi : ${esc(unitOrg())} ${esc(inst())}<br>Sub Unit Organisasi : ${esc(unitOrg())} ${esc(inst())}</div>`;
    const W = [1.4, 1.6, 1.6, 2.2, 1.2, 8.6, 8.6, 8.6, 9, 4.8, 4.4, 4.4, 4.4, 6.8, 4.6, 4.4, 9.8, 6.8, 6.8];
    const th = `<colgroup>${W.map((w) => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr><th colspan="5" rowspan="3">Kode</th><th colspan="4">Indikator Kinerja</th><th colspan="6">Rencana Tahun ${esc(y)}</th><th rowspan="3">Catatan<br>Penting</th><th colspan="3">Prakiraan Maju Rencana Tahun ${esc(y2)}</th></tr>
      <tr><th rowspan="2">Urusan / Bidang Urusan /<br>Program / Kegiatan /<br>Sub Kegiatan</th><th rowspan="2">Capaian Program</th><th rowspan="2">Keluaran Sub Kegiatan</th><th rowspan="2">Hasil Kegiatan</th><th rowspan="2">Lokasi Output<br>Kegiatan</th><th colspan="3">Target Capaian Kinerja</th><th rowspan="2">Pagu Indikatif<br>(Rp,)</th><th rowspan="2">Sumber<br>Dana</th><th colspan="2">Target Capaian Kinerja</th><th rowspan="2">Kebutuhan Dana/<br>Pagu Indikatif<br>(Rp,)</th></tr>
      <tr><th>Program</th><th>Keluaran<br>Sub<br>Kegiatan</th><th>Hasil<br>Kegiatan</th><th>Tolok Ukur</th><th>Target</th></tr></thead>`;
    return { titles: ['(SF) Program dan Kegiatan Perangkat Daerah', 'Kabupaten Bengkalis', 'Tahun ' + y], html: wrap('Matrik Renja ' + y, css, head + `<table style="table-layout:fixed">${th}<tbody>${rows}</tbody></table>`, auto) };
  }

  /* ================= 3. MATRIK RENJA PERUBAHAN ================= */
  function docRenjaP(y, auto) {
    const u = urus(), kc = (k) => k.map((x) => `<td class="k">${esc(x)}</td>`).join('');
    const tP = (i) => { const v = i && i.targets ? i.targets[y + 'P'] : ''; return v != null && v !== '' ? v : tv(i, y); };
    const val = (s) => { const ren = paguRenja(s, y, false), d = dpa(s, y), dp = d == null ? ren : d, rp = s.pagu_renja && s.pagu_renja[y + 'P']; const ses = rp != null && rp !== '' ? +rp : dp; return { ren, dpa: dp, ses, sel: ses - dp }; };
    const changed = (s) => { const v = val(s); return Math.abs(v.sel) > 0.5 || s.inds.some((i) => String(tP(i)) !== String(tv(i, y))); };
    const sumV = (n) => subsOf(n).filter(changed).reduce((a, s) => { const v = val(s); a.ren += v.ren; a.dpa += v.dpa; a.ses += v.ses; a.sel += v.sel; return a; }, { ren: 0, dpa: 0, ses: 0, sel: 0 });
    const allV = { ren: 0, dpa: 0, ses: 0, sel: 0 };
    lvl('program').forEach((p) => { const v = sumV(p); Object.keys(allV).forEach((k) => (allV[k] += v[k])); });
    const pg = (v) => `<td class="r">${fRp(v.ren)}</td><td class="r">${fRp(v.dpa)}</td><td class="r">${fRp(v.ses)}</td><td class="r">${fRp(v.sel)}</td>`;
    const grp = (k, t, v) => `<tr class="g">${kc(k)}<td colspan="11" class="b">${esc(t)}</td>${v ? pg(v) : '<td></td><td></td><td></td><td></td>'}<td></td></tr>`;
    let rows = grp([u[0], '', '', '', ''], 'URUSAN PEMERINTAHAN WA JIB YANG TIDAK BERKAITAN DENGAN PELAYANAN DASAR') + grp([u[0], u[1], '', '', ''], 'URUSAN PEMERINTAHAN BIDANG LINGKUNGAN HIDUP', allV);
    lvl('program').forEach((p) => {
      if (!subsOf(p).some(changed)) return;
      rows += grp(kode5(p.kode), String(nm(p)).toUpperCase(), sumV(p));
      kids(p, 'kegiatan').forEach((kg) => {
        const ss = kids(kg, 'subkegiatan').filter(changed); if (!ss.length) return;
        rows += grp(kode5(kg.kode), nm(kg), sumV(kg));
        ss.forEach((sb) => {
          const v = val(sb), pi = p.inds, si = sb.inds, ki = kg.inds;
          const cat = v.ren === 0 && v.dpa === 0 ? 'Usulan<br>Sub Kegiatan<br>Baru beserta<br>Pagu Anggaran' : v.sel > 0 ? 'Usulan<br>Penambahan<br>Pagu Anggaran' : v.sel < 0 ? 'Usulan<br>Pengurangan<br>Pagu Anggaran' : 'Perubahan<br>Target';
          rows += `<tr>${kc(kode5(sb.kode))}<td>${esc(nm(sb))}</td><td>${br(pi.map((i) => i.nama))}</td><td>${br(si.map((i) => i.nama))}</td><td>${br(ki.length ? ki.map((i) => i.nama) : [kg.kinerja || ''])}</td><td class="c">${esc(sb.lokasi || 'Kab. Bengkalis')}</td>
            <td class="c">${br(pi.map((i) => wu(tv(i, y), i.satuan)))}</td><td class="c">${br(pi.map((i) => wu(tP(i), i.satuan)))}</td><td class="c">${br(si.map((i) => wu(tv(i, y), i.satuan)))}</td><td class="c">${br(si.map((i) => wu(tP(i), i.satuan)))}</td><td class="c">${br(ki.map((i) => wu(tv(i, y), i.satuan)))}</td><td class="c">${br(ki.map((i) => wu(tP(i), i.satuan)))}</td>
            ${pg(v)}<td>${cat}</td></tr>`;
        });
      });
    });
    rows += `<tr class="g"><td colspan="16" class="c b">JUMLAH KESELURUHAN</td>${pg(allV)}<td></td></tr>`;
    const css = BASE('A4') + `body{font-size:5.8pt;font-family:'Open Sans',Arial,sans-serif}.hd{text-align:center;font-weight:700;font-size:7.5pt;line-height:1.45;margin-bottom:12pt}.meta{font-size:5.8pt;font-weight:700;line-height:1.9;margin-bottom:2pt}
      th,td{padding:2.5pt 3pt;line-height:1.5;vertical-align:middle}th{font-size:5.8pt}td.k{text-align:center;white-space:nowrap;padding:2pt 1.5pt}tr.g td{font-weight:700}`;
    const head = `<div class="hd">PERUBAHAN PROGRAM DAN KEGIATAN PERANGKAT DAERAH<br>KABUPATEN BENGKALIS<br>TAHUN ${esc(y)}</div><div class="meta">Unit Organisasi : ${esc(unitOrg())} ${esc(inst())}<br>Sub Unit Organisasi : ${esc(unitOrg())} ${esc(inst())}</div>`;
    const W = [1.2, 1.5, 1.5, 2.1, 1.4, 6.6, 7.2, 7.4, 7.4, 3.6, 3.4, 3.4, 4.2, 4.2, 3.8, 3.8, 6.6, 6.6, 6.6, 6.6, 5.6];
    const th = `<colgroup>${W.map((w) => `<col style="width:${w}%">`).join('')}</colgroup><thead>
      <tr><th colspan="5" rowspan="4">Kode</th><th rowspan="4">Urusan / Program /<br>Kegiatan / Sub Kegiatan</th><th colspan="3">Indikator Kinerja</th><th colspan="11">Rencana Tahun ${esc(y)}</th><th rowspan="4">Catatan<br>Penting</th></tr>
      <tr><th rowspan="3">Capaian Program</th><th rowspan="3">Keluaran Sub Kegiatan</th><th rowspan="3">Hasil Kegiatan</th><th rowspan="3">Lokasi<br>Output<br>Kegiatan</th><th colspan="6">Target Capaian Kinerja</th><th colspan="4">Pagu Indikatif (Rp,)</th></tr>
      <tr><th colspan="2">Program</th><th colspan="2">Keluaran Sub Kegiatan</th><th colspan="2">Hasil Kegiatan</th><th rowspan="2">Pagu Sebelum<br>Perubahan<br>(RENJA)</th><th rowspan="2">Pagu Sebelum<br>Perubahan<br>(DPA)</th><th rowspan="2">Pagu Setelah<br>Perubahan</th><th rowspan="2">Selisih Pagu<br>DPA-SKPD</th></tr>
      <tr><th>Sebelum</th><th>Sesudah</th><th>Sebelum</th><th>Sesudah</th><th>Sebelum</th><th>Sesudah</th></tr></thead>`;
    return { titles: ['PERUBAHAN PROGRAM DAN KEGIATAN PERANGKAT DAERAH', 'KABUPATEN BENGKALIS', 'TAHUN ' + y], html: wrap('Matrik Renja Perubahan ' + y, css, head + `<table style="table-layout:fixed">${th}<tbody>${rows}</tbody></table>`, auto) };
  }

  /* ================= 4. RENCANA AKSI KINERJA ================= */
  const ROM = (n) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'][n - 1] || String(n);
  function docRA(y, P, auto) {
    const mon = '<td class="m"></td>'.repeat(12);
    let rows = '<tr class="sp"><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>' + mon + '</tr>', pno = 0;
    lvl('program').forEach((p) => {
      pno++;
      rows += `<tr><td class="b">${ROM(pno)}.</td><td colspan="6" class="b">${esc(nm(p))}</td><td></td><td colspan="12"></td></tr>`;
      kids(p, 'kegiatan').forEach((kg) => {
        rows += `<tr><td></td><td colspan="7">Kegiatan ${esc(nm(kg))}, dengan Sub Kegiatan :</td><td colspan="12"></td></tr>`;
        kids(kg, 'subkegiatan').forEach((sb, si) => {
          const ras = sb.children.filter((c) => c.level === 'rencana_aksi').sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id), L = Math.max(1, ras.length);
          const pj = sb.pj || kg.pj || p.pj || '';
          (ras.length ? ras : [null]).forEach((ra, j) => {
            rows += `<tr>${j === 0 ? `<td rowspan="${L}"></td><td rowspan="${L}" class="n">${si + 1}.</td><td rowspan="${L}">${esc(nm(sb))}</td><td rowspan="${L}">${br(sb.inds.map((i) => i.nama))}</td><td rowspan="${L}" class="c">${br(sb.inds.map((i) => wu(tv(i, y), i.satuan)))}</td><td rowspan="${L}" class="r">${fRp(paguRenja(sb, y, P))}</td><td rowspan="${L}" class="c">${esc(pj)}</td>` : ''}
              <td>${ra ? `${j + 1}.&nbsp;&nbsp;${esc(nm(ra))}` : ''}</td>${mon}</tr>`;
          });
        });
      });
    });
    const css = BASE('A4') + `body{font-size:6.2pt;font-family:Inter,Arial,sans-serif}.hd{text-align:center;font-weight:700;font-size:8pt;line-height:1.4;margin-bottom:16pt}
      th,td{padding:3pt 4pt;line-height:1.35}th{font-size:6.2pt}td.n{padding-right:0;width:2%}td.m{padding:0}tr.sp td{height:8pt;padding:0}td.b{font-weight:700}
      table{border-bottom:1.6pt double #000}`;
    const head = `<div class="hd">RENCANA AKSI KINERJA TAHUN ${esc(y)}<br>${esc(String(inst()).toUpperCase())}${/kabupaten/i.test(inst()) ? '' : ' KABUPATEN BENGKALIS'}</div>`;
    const W = [1.8, 1.6, 15.2, 12.4, 5.6, 6.6, 6.4, 17.4].concat(Array(12).fill(2.75));
    const th = `<colgroup>${W.map((w) => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr><th colspan="3" rowspan="3">Program / Kegiatan /<br>Sub Kegiatan</th><th rowspan="3">Keluaran (Output)</th><th rowspan="3">Target</th><th rowspan="3">Anggaran<br>(Rp.)</th><th rowspan="3">Penanggung<br>Jawab</th><th rowspan="3">Rencana Aksi<br>(Uraian Tahapan Kegiatan)</th><th colspan="12">Jadwal Tahapan Kegiatan</th></tr>
      <tr><th colspan="3">Triwulan I</th><th colspan="3">Triwulan II</th><th colspan="3">Triwulan III</th><th colspan="3">Triwulan IV</th></tr><tr>${[...Array(12)].map((_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead>`;
    return { titles: ['RENCANA AKSI KINERJA TAHUN ' + y, String(inst()).toUpperCase()], html: wrap('Rencana Aksi Kinerja ' + y, css, head + `<table style="table-layout:fixed">${th}<tbody>${rows}</tbody></table>`, auto) };
  }

  /* ================= 5. EVALUASI RENSTRA ================= */
  // kolom: 6 target Renstra akhir periode, 7 realisasi s.d. tahun lalu (tahun pertama = baseline 2025), 8 target Renja tahun berjalan,
  // 9–12 realisasi per triwulan, 13 = 9+10+11+12, 14 = 7 + 13, 15 = 14/6 × 100%
  const kat = (p) => (p == null ? '' : p > 90 ? 'Sangat Tinggi' : p > 75 ? 'Tinggi' : p > 65 ? 'Sedang' : p > 50 ? 'Rendah' : 'Sangat Rendah');
  const baseK = (i) => pn(i.baseline);
  const baseRp = (n) => rpAt(n, '2025', 4);
  function calcK(i, y, tw) {
    const L = level(i.satuan), first = String(y) === String(Y0());
    const t6 = pn(tv(i, YN())), t8 = pn(tv(i, y));
    let r7;
    if (first) r7 = baseK(i);
    else { const ys = yrs().filter((x) => +x < +y); r7 = L ? rAt(ys[ys.length - 1], 'i', i.id, 4) : ys.reduce((a, x) => { const v = rAt(x, 'i', i.id, 4); return v == null ? a : (a || 0) + v; }, null); }
    const tw4 = [1, 2, 3, 4].map((k) => { if (k > tw) return null; const cur = rExact(y, 'i', i.id, k); if (cur == null) return null; if (L) return cur; const prev = k > 1 ? rAt(y, 'i', i.id, k - 1) : 0; return cur - (prev || 0); });
    const r13 = rAt(y, 'i', i.id, tw);
    const r14 = L ? (r13 != null ? r13 : r7) : (first ? r13 : (r7 || 0) + (r13 || 0));
    return { t6, r7, t8, tw4, r13, r14, c15: t6 && r14 != null ? (r14 / t6) * 100 : null, c13: t8 && r13 != null ? (r13 / t8) * 100 : null };
  }
  function calcRp(n, y, tw, P) {
    const first = String(y) === String(Y0());
    const t6 = yrs().reduce((a, x) => a + paguRenstra(n, x), 0), t8 = paguRenja(n, y, P);
    const r7 = first ? baseRp(n) : yrs().filter((x) => +x < +y).reduce((a, x) => { const v = rpAt(n, x, 4); return v == null ? a : (a || 0) + v; }, null);
    const tw4 = [1, 2, 3, 4].map((k) => { if (k > tw) return null; const cur = rpAt(n, y, k); if (cur == null) return null; const prev = k > 1 ? rpAt(n, y, k - 1) : 0; return cur - (prev || 0); });
    const r13 = rpAt(n, y, tw), r14 = first ? r13 : (r7 || 0) + (r13 || 0);
    return { t6, r7, t8, tw4, r13, r14, c15: t6 && r14 != null ? (r14 / t6) * 100 : null, c13: t8 && r13 != null ? (r13 / t8) * 100 : null };
  }
  function docEvr(y, P, auto, ex) {
    const tw = +((ex && ex.tw) || 4), E = evr(y), E0 = evr(0), k = kadis();
    const first = String(y) === String(Y0()), lalu = first ? 'baseline 2025' : String(+y - 1);
    const strip = (kd) => String(kd || '').replace(/^\d+\.\d+\./, '') + '.';
    const kv = (v, sat) => (v == null ? '' : fN(v) + (sat ? '<br>' + esc(sat) : ''));
    const rowHtml = (no, sas, kd, ur, ind, K, R, cls, pjTxt) => {
      const kk = (f) => (K ? K.map((x) => kv(x.v[f], x.sat)).join('<br>') : ''), kt = (j) => (K ? K.map((x) => kv(x.v.tw4[j], x.sat)).join('<br>') : '');
      return `<tr class="${cls}"><td class="c">${no}</td><td>${esc(sas || '')}</td><td class="kd">${esc(kd)}</td><td class="tx">${esc(ur)}</td><td class="tx">${ind}</td>
        <td class="k">${kk('t6')}</td><td class="r">${R ? fRp2(R.t6) : ''}</td><td class="k">${kk('r7')}</td><td class="r">${R ? fRp2(R.r7) : ''}</td><td class="k">${kk('t8')}</td><td class="r">${R ? fRp2(R.t8) : ''}</td>
        ${[0, 1, 2, 3].map((j) => `<td class="k">${j < tw ? kt(j) : ''}</td><td class="r">${j < tw && R ? fRp2(R.tw4[j]) : ''}</td>`).join('')}
        <td class="k">${kk('r13')}</td><td class="r">${R ? fRp2(R.r13) : ''}</td><td class="k">${kk('r14')}</td><td class="r">${R ? fRp2(R.r14) : ''}</td>
        <td class="k">${K ? K.map((x) => fP(x.v.c15)).join('<br>') : ''}</td><td class="k">${R ? fP(R.c15) : ''}</td><td class="c">${pjTxt || ''}</td></tr>`;
    };
    let body = '', no = 0; const progStat = [];
    lvl('program').forEach((p) => {
      no++;
      const PK = p.inds.map((i) => ({ sat: i.satuan, v: calcK(i, y, tw) })), PR = calcRp(p, y, tw, P);
      body += rowHtml(no, '', strip(p.kode), String(nm(p)).toUpperCase(), br(p.inds.map((i) => i.nama)), PK, PR, 'pr', 'Dinas<br>Lingkungan<br>Hidup');
      const subK = [], subR = [];
      kids(p, 'kegiatan').forEach((kg) => {
        body += rowHtml('', '', strip(kg.kode), nm(kg), br(kg.inds.map((i) => i.nama)), kg.inds.length ? kg.inds.map((i) => ({ sat: i.satuan, v: calcK(i, y, tw) })) : null, calcRp(kg, y, tw, P), 'kg', '');
        kids(kg, 'subkegiatan').forEach((sb) => {
          const SKv = sb.inds.map((i) => ({ sat: i.satuan, v: calcK(i, y, tw) })), SR = calcRp(sb, y, tw, P);
          SKv.forEach((x) => subK.push(x.v)); subR.push(SR);
          body += rowHtml('', '', strip(sb.kode), nm(sb), br(sb.inds.map((i) => i.nama)), SKv, SR, 'sb', '');
        });
      });
      // rata-rata capaian per program: kolom 9–12 (kumulatif s.d. triwulan vs target Renja), 13 dan 15
      const avg = (a) => { const b = a.filter((x) => x != null && isFinite(x)); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : null; };
      const capTw = (j) => [avg(p.inds.concat(...kids(p, 'kegiatan').flatMap((kg) => kids(kg, 'subkegiatan').map((s) => s.inds))).map((i) => { const t = pn(tv(i, y)), r = rAt(y, 'i', i.id, j + 1); return t && r != null && j < tw ? (r / t) * 100 : null; })), (() => { const r = rpAt(p, y, j + 1); return PR.t8 && r != null && j < tw ? (r / PR.t8) * 100 : null; })()];
      const S = { tw: [0, 1, 2, 3].map(capTw), c13: [avg(subK.map((v) => v.c13)), PR.c13], c15: [avg(subK.map((v) => v.c15)), PR.c15] };
      progStat.push(S);
      body += sumRows(S, 'Total Rata-Rata Capaian Kinerja per Program (%)', 'Predikat kinerja Program', tw);
    });
    if (progStat.length) {
      const av = (f, q) => { const a = progStat.map((s) => (f === 'tw' ? null : s[f][q])).filter((x) => x != null); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
      const avTw = (j, q) => { const a = progStat.map((s) => s.tw[j][q]).filter((x) => x != null); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
      const O = { tw: [0, 1, 2, 3].map((j) => [avTw(j, 0), avTw(j, 1)]), c13: [av('c13', 0), av('c13', 1)], c15: [av('c15', 0), av('c15', 1)] };
      body += sumRows(O, 'Total Rata-Rata Capaian Kinerja Dan Anggaran OPD (%)', 'Predikat Kinerja OPD', tw, true);
    }
    const T = EP.narGet(y, tw);
    body += `<tr class="nr"><td colspan="5">Faktor pendorong keberhasilan kinerja :</td><td colspan="21">${esc(T.pendorong || '')}</td></tr><tr class="nr"><td colspan="5">Faktor penghambat pencapaian kinerja :</td><td colspan="21">${esc(T.penghambat || '')}</td></tr>
      <tr class="nr"><td colspan="5">Tindak lanjut yang diperlukan dalam triwulan berikutnya :</td><td colspan="21">${esc(T.tl_tw || '')}</td></tr><tr class="nr"><td colspan="5">Tindak lanjut yang diperlukan dalam RKPD berikutnya*) :</td><td colspan="21">${esc(T.tl_rkpd || '')}</td></tr>`;
    const bulan = BLN[(tw * 3) % 12], tyear = tw === 4 ? +y + 1 : y;
    const bp = E0.bappeda || {};
    const sig = (lbl, jab, nmx, pk, nip) => `<div class="sig">${lbl},<br>Bengkalis,&nbsp;&nbsp;-&nbsp;${bulan}&nbsp;-&nbsp;${esc(tyear)}<br>${jab}<div class="g"></div><b>${esc(nmx || '')}</b><br>${esc(pk || '')}<br>NIP. ${esc(nip || '')}</div>`;
    const css = BASE('A4') + `body{font-size:5.2pt;font-family:Arial,Helvetica,sans-serif}*{font-style:normal!important}.hd{text-align:center;font-weight:700;font-size:7pt;line-height:1.55;margin-bottom:8pt}.hd img{width:36pt;display:block;margin:0 auto 6pt}
      table.ev{table-layout:auto;width:100%}table.ev th,table.ev td{padding:1.4pt 1.6pt;line-height:1.3;overflow-wrap:normal;word-break:normal;hyphens:none}
      table.ev th{font-weight:400;font-size:5pt}table.ev td.k{text-align:center;white-space:nowrap}table.ev td.r{white-space:nowrap}table.ev td.tx{min-width:19mm}table.ev td.kd{white-space:nowrap}
      tr.no td,tr.kr th{text-align:center;padding:.6pt}
      tr.pr td{font-weight:700}tr.sm td{font-weight:700;text-align:center;vertical-align:middle;background:#F7F7F7;white-space:nowrap}tr.op td{font-weight:700;text-align:center;background:#FCE9DE;white-space:nowrap}td.lb{text-align:right!important}
      tr.nr td{padding:3pt 4pt;height:16pt;white-space:normal!important}.note{margin-top:4pt}.sigs{display:flex;justify-content:space-around;margin-top:6pt;page-break-inside:avoid}.sig{width:30%;text-align:center;line-height:1.15;font-size:6pt}.sig .g{height:40pt}`;
    const titles = ['EVALUASI TERHADAP HASIL RENJA ORGANISASI PERANGKAT DAERAH (OPD)', 'PEMERINTAH KABUPATEN BENGKALIS', 'PERIODE PELAKSANAAN TAHUN ANGGARAN ' + y, String(inst()).toUpperCase(), 'TRIWULAN ' + tw];
    const head = `<div class="hd"><img src="${logo()}" alt="">${titles.map(esc).join('<br>')}</div>`;
    const th = `<thead>
      <tr><th rowspan="2">No.</th><th rowspan="2">Sasaran<br>RKPD</th><th rowspan="2">KODE</th><th rowspan="2">Urusan/Bidang<br>Urusan<br>Pemerintahan<br>Daerah dan<br>Program/<br>Kegiatan</th><th rowspan="2">Indikator<br>Kinerja Program<br>(outcome)/<br>Kegiatan (output)</th>
        <th colspan="2" rowspan="2">Target RENSTRA<br>Perangkat Daerah<br>Pada<br>Tahun ${esc(YN())}<br>(akhir periode<br>RENSTRA )</th><th colspan="2" rowspan="2">Realisasi Capaian<br>Kinerja RENSTRA<br>sampai dengan<br>RENJA Perangkat<br>Daerah<br>Tahun Lalu (${esc(lalu)})</th><th colspan="2" rowspan="2">Target kinerja dan<br>anggaran<br>RKPD Tahun<br>Berjalan<br>(Tahun ${esc(y)}) yang<br>dievaluasi</th>
        <th colspan="8">Realisasi Kinerja Pada Triwulan</th><th colspan="2" rowspan="2">Realisasi Capaian<br>Kinerja dan<br>Anggaran RKPD<br>yang dievaluasi</th><th colspan="2" rowspan="2">Realisasi Kinerja<br>dan Anggaran<br>RENSTRA s/d Tahun<br>${esc(y)}<br>(Akhir Tahun<br>Pelaksanaan RKPD<br>Tahun ${esc(y)})</th><th colspan="2" rowspan="2">Tingkat Capaian<br>Kinerja<br>dan<br>Realisasi Anggaran<br>RENSTRA s/d<br>tahun ${esc(y)}</th><th rowspan="2">Perangkat<br>Daerah<br>Penanggung<br>Jawab</th></tr>
      <tr><th colspan="2">I</th><th colspan="2">II</th><th colspan="2">III</th><th colspan="2">IV</th></tr>
      <tr class="no"><td>1</td><td>2</td><td>3</td><td>4</td><td>5</td><td colspan="2">6</td><td colspan="2">7</td><td colspan="2">8</td><td colspan="2">9</td><td colspan="2">10</td><td colspan="2">11</td><td colspan="2">12</td><td colspan="2">13= 9+10+11+12</td><td colspan="2">14 = 7 +13</td><td colspan="2">15 = 14/6 x 100%</td><td rowspan="2">(16)</td></tr>
      <tr class="kr"><th></th><th></th><th></th><th></th><th></th>${'<th>K</th><th>Rp</th>'.repeat(10)}</tr></thead>`;
    const foot = `<div class="note">*) Diisi oleh Kepala Bappeda</div><div class="sigs">${sig('Disusun', (k.plt ? 'Plt. ' : '') + 'Kepala Dinas Lingkungan Hidup', k.nama, k.pangkat, k.nip)}${sig('Dievaluasi', 'Kepala Badan Perencanaan Pembangunan<br>Daerah', bp.nama, bp.pangkat, bp.nip)}</div>`;
    return { titles, html: wrap('Evaluasi Renstra ' + y + ' TW ' + tw, css, head + `<table class="ev">${th}<tbody>${body}</tbody></table>` + foot, auto) };
  }
  function sumRows(S, l1, l2, tw, opd) {
    const cls = opd ? 'op' : 'sm';
    const pair = (a) => `<td colspan="2">${a[0] == null ? '' : fP(a[0])}</td>`;
    const pairR = (a) => `<td colspan="2">${a[1] == null ? '' : fP(a[1])}</td>`;
    const pk = (v) => `<td colspan="2">${v == null ? '' : kat(v)}</td>`;
    const cells = (f) => [0, 1, 2, 3].map((j) => (j < tw ? f(S.tw[j]) : '<td colspan="2"></td>')).join('');
    return `<tr class="${cls}"><td colspan="11" class="lb">${l1} — Kinerja</td>${cells(pair)}${pair(S.c13)}<td colspan="2"></td>${pair(S.c15)}<td></td></tr>
      <tr class="${cls}"><td colspan="11" class="lb">${l1} — Anggaran</td>${cells(pairR)}${pairR(S.c13)}<td colspan="2"></td>${pairR(S.c15)}<td></td></tr>
      <tr class="${cls}"><td colspan="11" class="lb">${l2}</td>${cells((a) => pk(a[0]))}${pk(S.c13[0])}<td colspan="2"></td>${pk(S.c15[0])}<td></td></tr>`;
  }

  /* ---------- daftarkan ke menu Cetak (menimpa format lama bila kuncinya sama) ---------- */
  const reg = () => {
    if (!EP.cetakAdd) return;
    EP.cetakAdd('sk_rkt', { label: 'RKT', ket: 'Rencana Kinerja Tahunan: tujuan, indikator tujuan, sasaran strategis, indikator kinerja, satuan dan target.', group: 'SAKIP', fn: docRKT, yr: true });
    EP.cetakAdd('renja01', { label: 'Matrik Renja', ket: '(SF) Program dan Kegiatan Perangkat Daerah: capaian program, keluaran, hasil, lokasi, target, pagu indikatif, sumber dana, prakiraan maju.', group: 'Perencanaan', fn: docRenja, yr: true, per: true, renja: true });
    EP.cetakAdd('renjap', { label: 'Matrik Renja Perubahan', ket: 'Perubahan program dan kegiatan: target sebelum/sesudah, pagu Renja, DPA, setelah perubahan, selisih dan catatan.', group: 'Perencanaan', fn: (y, P, a) => docRenjaP(y, a), yr: true, renja: true });
    EP.cetakAdd('renaksi', { label: 'Rencana Aksi', ket: 'Rencana Aksi Kinerja: program, kegiatan, sub kegiatan, keluaran, target, anggaran, penanggung jawab, tahapan dan jadwal per bulan.', group: 'Perencanaan', fn: docRA, yr: true });
    EP.cetakAdd('evrenstra', { label: 'Evaluasi Renstra', ket: 'Evaluasi hasil Renja terhadap Renstra 2026–2030 per triwulan (baseline 2025): target, realisasi kinerja & anggaran, capaian dan predikat.', group: 'Monev', fn: docEvr, yr: true,
      ex: () => [{ id: 'tw', label: 'Triwulan', def: String(Math.min(4, Math.max(1, Math.ceil((new Date().getMonth() + 1) / 3)))), opts: [['1', 'Triwulan I'], ['2', 'Triwulan II'], ['3', 'Triwulan III'], ['4', 'Triwulan IV']] }] });
  };
  reg();

  async function saveEvr(y, data) {
    const { error } = await EP.sb.from('ep_evrenstra').upsert({ tahun: +y, data, updated_at: new Date().toISOString() }); if (error) throw new Error(error.message);
    (EP.state.evr = EP.state.evr || {})[y] = data;
  }
})();
