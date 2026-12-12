/* e-planner — Monev: Evaluasi terhadap Hasil Renja OPD per triwulan (format Permendagri 86/2017).
   Sumber data: tabel ep_monev (data evaluasi yang diimpor, mis. TA 2025) atau, bila belum ada,
   dihitung dari Renstra/Renja (target, pagu) dan isian Realisasi (ep_sakip). */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const TWN = ['I', 'II', 'III', 'IV'], BLN = ['Maret', 'Juni', 'September', 'Desember'];
  const M = { rows: [], ok: false };

  /* ---------- muat data ep_monev bersama data utama ---------- */
  async function loadMonev() {
    const { data, error } = await EP.sb.from('ep_monev').select('tahun,kode,uraian,indikator,metode,d,urutan').order('tahun').order('urutan').limit(5000);
    if (error) throw new Error(error.message);
    M.rows = data || []; M.ok = true;
  }
  if (EP.load && !EP.load._monev) {
    const base = EP.load;
    EP.load = async function () { const r = await base.apply(this, arguments); try { if (EP.sb) await loadMonev(); } catch (e) { M.rows = []; M.ok = false; } return r; };
    EP.load._monev = true;
  }

  /* ---------- angka ---------- */
  const numOf = (s) => {
    if (s == null) return null; if (typeof s === 'number') return s;
    const m = String(s).replace(/\s+/g, ' ').match(/^\s*([\d.,]+)/); if (!m) return null;
    let t = m[1];
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const v = parseFloat(t); return isFinite(v) ? v : null;
  };
  const satOf = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^\s*[\d.,]+\s*/, '').trim();
  const fK = (v, sat) => (v == null ? '' : v.toLocaleString('id-ID', { maximumFractionDigits: 2 }) + (sat ? ' ' + sat : ''));
  const fR = (v) => (v ? Math.round(v).toLocaleString('id-ID') : '-');
  const fP = (v) => (v == null || !isFinite(v) ? '' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%');
  const fS = (v) => (v == null || !isFinite(v) ? '' : v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const kat = (p) => (p == null || !isFinite(p) ? '' : p > 90 ? 'Sangat Tinggi' : p > 75 ? 'Tinggi' : p > 65 ? 'Sedang' : p > 50 ? 'Rendah' : 'Sangat Rendah');
  const KC = { 'Sangat Tinggi': '#00B050', Tinggi: '#92D050', Sedang: '#FFFF00', Rendah: '#FFC000', 'Sangat Rendah': '#FF0000' };
  const lvOf = (k) => ({ 1: 'urusan', 2: 'program', 4: 'kegiatan', 5: 'sub' })[String(k).split('.').length - 1] || 'sub';
  const akhir = (r) => /akhir/i.test(r.metode || '');

  /* ---------- baris dasar: { lv, kode, uraian, ind, metode, sat, K:{4..10}, R:{4..10} } ---------- */
  const fromSnapshot = (y) => M.rows.filter((r) => String(r.tahun) === String(y) && r.kode !== '_meta').map((r) => {
    const d = r.d || {}, K = {}, R = {}; let sat = '';
    for (let c = 4; c <= 10; c++) { K[c] = numOf(d['c' + c + 'k']); R[c] = numOf(d['c' + c + 'r']); if (!sat && d['c' + c + 'k']) sat = satOf(d['c' + c + 'k']); }
    return { lv: lvOf(r.kode), kode: r.kode, uraian: r.uraian || '', ind: r.indikator || '', metode: r.metode || '', sat, K, R };
  });
  const metaOf = (y) => { const r = M.rows.find((x) => String(x.tahun) === String(y) && x.kode === '_meta'); return (r && r.d) || null; };
  EP.monevMeta = metaOf;

  // dihitung dari data aplikasi (Renstra, Renja, isian Realisasi)
  const fromApp = (y) => {
    const ys = EP.years(), yi = ys.indexOf(String(y)), prev = yi > 0 ? ys.slice(0, yi) : [];
    const SK = EP.state.sakip || [], si = new Map(), sn = new Map();
    SK.forEach((r) => (r.ind_id ? si : sn).set(r.tahun + '|' + (r.ind_id || r.node_id), r));
    const rv = (row, k) => { const v = row && row.r && row.r[k]; return v == null || v === '' ? null : numOf(v); };
    const cumAt = (row, t) => { for (let k = t; k >= 1; k--) { const v = rv(row, String(k)); if (v != null) return v; } return null; };
    const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id;
    const nm = (n) => (EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja || '' : n.kinerja || '');
    const subsOf = (n) => (n.level === 'subkegiatan' ? [n] : EP.flat((x) => x.level === 'subkegiatan' && EP.path(x).includes(n)));
    const pagu = (n, yy) => subsOf(n).reduce((a, s) => a + (EP.renjaEff ? EP.renjaEff(s, yy) : +(s.pagu && s.pagu[yy]) || 0), 0);
    const renstraRp = (n) => subsOf(n).reduce((a, s) => a + ys.reduce((b, yy) => b + (+(s.pagu && s.pagu[yy]) || 0), 0), 0);
    const relRp = (n, yy, t) => { let any = false; const v = subsOf(n).reduce((a, s) => { const x = cumAt(sn.get(yy + '|' + s.id), t); if (x != null) any = true; return a + (x || 0); }, 0); return any ? v : null; };
    const build = (n) => {
      const i = n.inds[0], met = i ? EP.metodeOf(i) : '', ak = /akhir/i.test(met), sat = i ? i.satuan || '' : '';
      const tg = (yy) => (i ? numOf((i.targets || {})[yy]) : null);
      const K = {}, R = {};
      if (i) {
        K[4] = ak ? tg(ys[ys.length - 1]) : ys.reduce((a, yy) => a + (tg(yy) || 0), 0) || null;
        const yr = (yy) => cumAt(si.get(yy + '|' + i.id), 4);
        K[5] = prev.length ? (ak ? yr(prev[prev.length - 1]) : prev.reduce((a, yy) => a + (yr(yy) || 0), 0)) : null;
        K[6] = tg(String(y));
        const row = si.get(y + '|' + i.id);
        for (let t = 1; t <= 4; t++) { const c = rv(row, String(t)); K[6 + t] = c == null ? null : ak ? c : c - (cumAt(row, t - 1) || 0); }
      }
      R[4] = renstraRp(n) || null;
      R[5] = prev.length ? prev.reduce((a, yy) => a + (relRp(n, yy, 4) || 0), 0) || null : null;
      R[6] = pagu(n, String(y)) || null;
      for (let t = 1; t <= 4; t++) { const c = relRp(n, String(y), t); R[6 + t] = c == null ? null : c - (relRp(n, String(y), t - 1) || 0) || null; }
      return { lv: n.level === 'subkegiatan' ? 'sub' : n.level, kode: n.kode || '', uraian: nm(n), ind: i ? i.nama : '', metode: met, sat, K, R };
    };
    const out = [], progs = EP.flat((n) => n.level === 'program').sort(byK);
    const walk = (n) => { out.push(build(n)); n.children.filter((c) => ['kegiatan', 'subkegiatan'].includes(c.level)).sort(byK).forEach(walk); };
    progs.forEach(walk);
    const u = { lv: 'urusan', kode: progs[0] ? String(progs[0].kode || '').split('.').slice(0, 2).join('.') : '', uraian: 'URUSAN PEMERINTAHAN BIDANG LINGKUNGAN HIDUP', ind: '', metode: '', sat: '', K: {}, R: {} };
    for (let c = 4; c <= 10; c++) u.R[c] = out.filter((r) => r.lv === 'program').reduce((a, r) => a + (r.R[c] || 0), 0) || null;
    return [u].concat(out);
  };

  /* ---------- perhitungan kolom 11–13 & rata-rata ---------- */
  const cumK = (r, t) => { const v = []; for (let k = 1; k <= t; k++) if (r.K[6 + k] != null) v.push(r.K[6 + k]); return akhir(r) ? (v.length ? v[v.length - 1] : 0) : v.reduce((a, x) => a + x, 0); };
  const cumR = (r, t) => { let s = 0; for (let k = 1; k <= t; k++) s += r.R[6 + k] || 0; return s; };
  const c12k = (r, n) => { const c = cumK(r, n); return akhir(r) ? (c || r.K[5] || 0) : (r.K[5] || 0) + c; };
  const pct = (a, b) => (b ? (a / b) * 100 : null);
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

  function docMonev(y, P, auto, ex) {
    const tw = +((ex && ex.tw) || 4), snap = M.rows.some((r) => String(r.tahun) === String(y) && r.kode !== '_meta');
    const rows = snap ? fromSnapshot(y) : fromApp(y), meta = metaOf(y) || {}, ys = EP.years(), s = EP.state.settings || {};
    const per = meta.renstra || `${ys[0]}-${ys[ys.length - 1]}`, lalu = meta.lalu || (+y > +ys[0] ? `${ys[0]}-${+y - 1}` : '-'), akh = meta.akhir || y;
    const inst = String(s.nama_instansi || 'Dinas Lingkungan Hidup').replace(/\s+Kabupaten.*$/i, '');
    // kelompok per program
    const progs = []; rows.forEach((r) => { if (r.lv === 'program') progs.push({ p: r, list: [r] }); else if (r.lv !== 'urusan' && progs.length) progs[progs.length - 1].list.push(r); });
    const urus = rows.find((r) => r.lv === 'urusan');
    const sumP = (g) => {
      const subs = g.list.filter((r) => r.lv === 'sub'), o = [];
      for (let t = 1; t <= 4; t++) {
        const ks = subs.filter((r) => r.K[6]).map((r) => pct(cumK(r, t), r.K[6]));
        o.push(t <= tw ? [avg(ks) || 0, pct(cumR(g.p, t), g.p.R[6]) || 0] : [null, null]);
      }
      o.push(o[tw - 1]);
      const c13 = subs.map((r) => (r.K[4] ? pct(c12k(r, tw), r.K[4]) : 0));
      o.push([avg(c13), pct((g.p.R[5] || 0) + cumR(g.p, tw), g.p.R[4])]);
      return o;
    };
    const PS = progs.map(sumP);
    const opd = PS.length ? PS[0].map((_, j) => [PS[0][j][0] == null ? null : avg(PS.map((x) => x[j][0] || 0)), null]) : [];
    if (urus) { for (let t = 1; t <= 4; t++) if (opd[t - 1]) opd[t - 1][1] = t <= tw ? pct(cumR(urus, t), urus.R[6]) || 0 : null; if (opd[4]) opd[4][1] = opd[tw - 1][1]; if (opd[5]) opd[5][1] = pct((urus.R[5] || 0) + cumR(urus, tw), urus.R[4]); }

    const cell = (r, c) => {
      if (c >= 7 && c - 6 > tw) return '<td></td><td></td>';
      const k = r.lv === 'urusan' ? '' : fK(r.K[c], r.sat);
      return `<td class="k">${esc(k)}</td><td class="r">${esc(fR(r.R[c]))}</td>`;
    };
    const tr = (r) => {
      const u = r.lv === 'urusan', k11 = u ? '' : fK(cumK(r, tw), r.sat), r11 = cumR(r, tw), k12 = u ? '' : fK(c12k(r, tw), r.sat), r12 = (r.R[5] || 0) + r11;
      const p13k = u || !r.K[4] ? '' : fP(pct(c12k(r, tw), r.K[4])), p13r = fP(pct(r12, r.R[4]));
      return `<tr class="${r.lv}"><td>${esc(r.kode)}</td><td${u ? ' colspan="2"' : ''}>${esc(r.uraian)}</td>${u ? '' : `<td>${esc(r.ind)}</td>`}${[4, 5, 6, 7, 8, 9, 10].map((c) => cell(r, c)).join('')}
        <td class="k">${esc(k11)}</td><td class="r">${esc(fR(r11))}</td><td class="k">${esc(k12)}</td><td class="r">${esc(fR(r12))}</td><td class="p">${p13k}</td><td class="p">${p13r}</td><td class="k">${esc(r.metode || '').replace(' ', '<br>')}</td></tr>`;
    };
    const sumRows = (S, lbl1, lbl2, cls) => {
      const v = (j, h) => { if (j === 6) return '<td></td><td></td>'; const x = S[j > 6 ? j - 1 : j]; return x && x[0] != null ? `<td class="k">${fS(x[0])}</td><td class="k">${fS(x[1])}</td>` : '<td></td><td></td>'; };
      const k = (j) => { if (j === 6) return '<td></td><td></td>'; const x = S[j > 6 ? j - 1 : j]; return x && x[0] != null ? [0, 1].map((q) => { const t = kat(x[q]); return `<td class="pk" style="background:${KC[t] || '#fff'}">${t.replace(' ', '<br>')}</td>`; }).join('') : '<td></td><td></td>'; };
      const J = [0, 1, 2, 3, 4, 6, 5]; // TW I–IV, kol.11, (kol.12 kosong), kol.13
      return `<tr class="${cls}"><td colspan="9" class="lb">${lbl1}</td>${J.map((j) => v(j)).join('')}<td></td></tr>
        <tr class="${cls}"><td colspan="9" class="lb">${lbl2}</td>${J.map((j) => k(j)).join('')}<td></td></tr>`;
    };
    let body = urus ? tr(urus) : '';
    progs.forEach((g, gi) => { body += g.list.map(tr).join('') + sumRows(PS[gi], 'Total Rata-Rata Capaian Kinerja per Program (%)', 'Predikat Kinerja Program', 'sm'); });
    if (opd.length) body += sumRows(opd, 'Total Rata-Rata Capaian Kinerja Dan Anggaran OPD (%)', 'Predikat Kinerja OPD', 'op');
    const NT = EP.narGet ? EP.narGet(y, tw) : meta;
    const nar = [['Faktor penghambat pencapaian kinerja', NT.penghambat], ['Faktor pendorong keberhasilan kinerja', NT.pendorong], ['Tindak lanjut yang diperlukan dalam triwulan berikutnya', NT.tl_tw], ['Tindak lanjut yang diperlukan dalam RKPD berikutnya*)', NT.tl_rkpd]];
    body += nar.map(([a, b]) => `<tr class="nr"><td colspan="3">${esc(a)}</td><td colspan="21">${esc(b || '')}</td></tr>`).join('');

    const t1 = meta.ttd1 || { jab: 'Kepala ' + (s.nama_instansi || ''), nama: s.kepala_nama || '', pangkat: '', nip: s.kepala_nip || '' };
    const t2 = meta.ttd2 || { jab: 'Kepala Badan Perencanaan Pembangunan Daerah Kabupaten Bengkalis', nama: '', pangkat: '', nip: '' };
    const sig = (t) => `<div class="sig">Disusun,<br>Bengkalis,&nbsp;&nbsp;&nbsp;&nbsp;${BLN[tw - 1]} ${esc(y)}<br>${esc(t.jab || '')}<div style="height:58pt"></div>${esc(t.nama || '')}<br>${esc(t.pangkat || '')}<br>${t.nip ? 'NIP. ' + esc(t.nip) : ''}</div>`;
    const W = [31, 52, 51.5, 23, 45.6, 23, 44, 23, 42, 23, 41, 23, 41, 24, 40, 23, 42.6, 23, 42.5, 23, 46, 25, 24.5, 27.5];
    const th = `<colgroup>${W.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup><thead>
      <tr><th rowspan="3">KODE</th><th rowspan="3">Program/Kegiatan/<br>Sub Kegiatan</th><th rowspan="3">Indikator Kinerja Program (outcome)/ Kegiatan (output</th>
        <th colspan="2" rowspan="2">Target Renstra PD<br>Tahun ${esc(per)}</th><th colspan="2" rowspan="2">Realisasi Capaian Kinerja RENSTRA s.d RENJA PD Tahun Lalu (${esc(lalu)})</th><th colspan="2" rowspan="2">Target Kinerja dan Anggaran RENJA Tahun Berjalan (${esc(y)}) yang dievaluasi</th>
        <th colspan="8">Realisasi Kinerja per Triwulan</th><th colspan="2" rowspan="2">Realisasi Capaian Kinerja dan Anggaran RKPD yang dievaluasi</th><th colspan="2" rowspan="2">Realisasi Kinerja dan Anggaran RENSTRA s/d Akhir Tahun ${esc(akh)}</th>
        <th colspan="2" rowspan="2">Tingkat Capaian Kinerja dan Realisasi Anggaran RENSTRA s/d tahun ${esc(akh)}</th><th rowspan="3">Metode Target (Kumulatif/ Akhir Periode)</th></tr>
      <tr>${TWN.map((t) => `<th colspan="2">Triwulan ${t}</th>`).join('')}</tr>
      <tr>${'<th>K</th><th>Rp</th>'.repeat(10)}</tr>
      <tr class="no"><td>1</td><td>2</td><td>3</td><td colspan="2">4</td><td colspan="2">5</td><td colspan="2">6</td><td colspan="2">7</td><td colspan="2">8</td><td colspan="2">9</td><td colspan="2">10</td><td colspan="2">11</td><td colspan="2">12</td><td colspan="2">13</td><td>14</td></tr></thead>`;
    const CSS = `@page{size:A4 landscape;margin:8mm 6mm}*{box-sizing:border-box}body{font-family:'Arial Narrow','Liberation Sans Narrow','Roboto Condensed',Arial,sans-serif;font-size:5.8pt;color:#000;margin:0}
      .hd{text-align:center;font-weight:700;font-size:7.5pt;line-height:1.35}.hd img{width:34pt;height:auto;display:block;margin:0 auto 6pt}
      .sp{font-size:6.5pt;margin:10pt 0 4pt}
      table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:.5pt solid #000;padding:1.5pt 2pt;vertical-align:top;overflow-wrap:anywhere}
      th{font-weight:700;text-align:center;vertical-align:middle;font-size:5.4pt}thead{display:table-header-group}tr{page-break-inside:avoid}
      tr.no td{text-align:center;padding:0;font-size:5pt}
      .k{text-align:center;overflow-wrap:normal;font-size:5.4pt}td.p{text-align:center;white-space:nowrap;font-weight:400!important;padding:1.5pt 1pt}.r{text-align:right;white-space:nowrap}
      tr.urusan td{font-weight:700}tr.program td{background:#E4E1EF;font-weight:700}tr.kegiatan td{background:#FFF9D6}
      tr.sm td{background:#F2F2F2;font-weight:700;text-align:center;vertical-align:middle}tr.op td{background:#FCE4D6;font-weight:700;text-align:center;vertical-align:middle}
      td.lb{text-align:right!important}td.pk{font-size:5pt;font-weight:700;line-height:1.05;padding:1pt}
      tr.nr td{padding:3pt 4pt}
      .note{font-size:5.6pt;margin-top:3pt}.sigs{display:flex;justify-content:flex-end;gap:120pt;margin-top:4pt;page-break-inside:avoid}.sig{width:190pt;font-size:5.8pt;line-height:1.15}
      @media screen{body{padding:14px;background:#fff}}`;
    const logo = new URL('assets/img/lambang-bengkalis.png', location.href).href;
    const titles = ['EVALUASI TERHADAP HASIL RENJA ORGANISASI PERANGKAT DAERAH (OPD)', 'PEMERINTAH KABUPATEN BENGKALIS', 'PERIODE PELAKSANAAN TAHUN ANGGARAN ' + y, inst.toUpperCase(), 'TRIWULAN ' + TWN[tw - 1]];
    const head = `<div class="hd"><img src="${logo}" alt="">${titles.map(esc).join('<br>')}</div><div class="sp">Sasaran Pembangunan Tahunan : ${esc(meta.sasaran || '')}</div>`;
    const foot = `<div class="note">*) Diisi Oleh Kepala Bappeda</div><div class="sigs">${sig(t1)}${sig(t2)}</div>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Monev ${esc(y)} Triwulan ${TWN[tw - 1]}</title><style>${CSS}</style></head><body>${head}<table>${th}<tbody>${body}</tbody></table>${foot}${auto ? '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script>' : ''}</body></html>`;
    return { titles, html };
  }

  // pilihan tahun: tahun yang punya data Monev + tahun periode Renstra
  const yearOpts = () => [...new Set(M.rows.map((r) => String(r.tahun)).concat(EP.years()))].sort();
  const lastTw = (y) => { const rs = M.rows.filter((r) => String(r.tahun) === String(y) && r.kode !== '_meta'); for (let t = 4; t >= 1; t--) if (rs.some((r) => r.d && numOf(r.d['c' + (6 + t) + 'r']))) return String(t); return String(Math.min(4, Math.max(1, Math.ceil((new Date().getMonth() + 1) / 3)))); };
  const defYear = () => { const ys = yearOpts(), cur = String(EP.state.year); if (M.rows.some((r) => String(r.tahun) === cur && r.kode !== '_meta')) return cur; const snap = [...new Set(M.rows.filter((r) => r.kode !== '_meta').map((r) => String(r.tahun)))].sort(); return snap.length ? snap[snap.length - 1] : (ys.includes(cur) ? cur : ys[0]); };

  if (EP.cetakAdd) EP.cetakAdd('monev', {
    label: 'Monev Evaluasi Hasil Renja', ket: 'Evaluasi terhadap hasil Renja OPD per triwulan: target, realisasi kinerja & anggaran, capaian dan predikat.', group: 'Monev',
    fn: (y, P, auto, ex) => docMonev(ex.th, P, auto, ex),
    ex: () => { const y0 = defYear(); return [{ id: 'th', label: 'Tahun', def: y0, opts: yearOpts().map((y) => [y, y]) }, { id: 'tw', label: 'Triwulan', def: lastTw(y0), opts: [['1', 'Triwulan I'], ['2', 'Triwulan II'], ['3', 'Triwulan III'], ['4', 'Triwulan IV']] }]; }
  });
  EP.monevReady = () => M.ok;
})();
