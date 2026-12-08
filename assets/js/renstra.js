/* e-planner — Renstra: Tabel 4.2 (program, kegiatan, sub kegiatan, kerangka pendanaan) diturunkan dari data cascading */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const LV = ['program', 'kegiatan', 'subkegiatan'];
  const fmt = (n) => (+n ? Math.round(+n).toLocaleString('id-ID') : '');

  // Metode target akhir periode: dari kolom indikator.metode bila ada, jika tidak: % / Poin = Akhir Periode, selain itu Kumulatif
  EP.metodeOf = (i) => {
    if (i && i.metode) return i.metode;
    return /^(%|poin|persen)$/i.test(String((i && i.satuan) || '').trim()) ? 'Akhir Periode' : 'Kumulatif';
  };
  EP.hasMetode = () => (EP.state.ind || []).some((i) => 'metode' in i);

  const withUnit = (v, sat) => (String(v == null ? '' : v).trim() === '' ? '' : (String(v).trim() + (sat ? ' ' + sat : '')));
  const baseOf = (i) => {
    const b = String(i.baseline == null ? '' : i.baseline).trim();
    return /^[\d.,]+$/.test(b) ? withUnit(b, i.satuan) : b;
  };
  const jumlahOf = (i, years) => {
    const vals = years.map((y) => (i.targets || {})[y]).filter((v) => String(v == null ? '' : v).trim() !== '');
    if (!vals.length) return '';
    if (EP.metodeOf(i) === 'Akhir Periode') return withUnit(vals[vals.length - 1], i.satuan);
    const t = vals.reduce((a, v) => a + EP.parseNum(v), 0);
    return withUnit(t.toLocaleString('id-ID', { maximumFractionDigits: 2 }), i.satuan);
  };
  const kodeCols = (kode) => {
    const t = String(kode || '').split('.');
    if (t.length >= 6) return [t[0], t[1], t[2], t[3] + '.' + t[4], t.slice(5).join('.')];
    if (t.length === 5) return [t[0], t[1], t[2], t[3] + '.' + t[4], ''];
    if (t.length === 3) return [t[0], t[1], t[2], '', ''];
    return [kode || '', '', '', '', ''];
  };

  EP.renstraRows = function () {
    const years = EP.years(), rows = [];
    const progs = EP.flat((n) => n.level === 'program');
    const tot = {}; years.forEach((y) => (tot[y] = progs.reduce((a, p) => a + (p.paguTotal[y] || 0), 0)));
    const k0 = kodeCols(progs[0] && progs[0].kode);
    rows.push({ lv: 'urusan', kode: [k0[0], k0[1], '', '', ''], uraian: 'URUSAN PEMERINTAHAN BIDANG LINGKUNGAN HIDUP', inds: [], pagu: years.map((y) => tot[y]), ket: '' });
    EP.flat((n) => LV.includes(n.level)).forEach((n) => {
      const inds = n.inds.map((i) => ({
        nama: i.nama, base: baseOf(i), yrs: years.map((y) => withUnit((i.targets || {})[y], i.satuan)), jml: jumlahOf(i, years), metode: EP.metodeOf(i)
      }));
      rows.push({
        id: n.id, lv: n.level, kode: kodeCols(n.kode), uraian: n.level === 'program' ? String(EP.title(n)).toUpperCase() : EP.title(n),
        inds, pagu: years.map((y) => n.paguTotal[y] || 0), ket: n.catatan || ''
      });
    });
    rows.forEach((r) => { r.jml = r.pagu.reduce((a, b) => a + b, 0); });
    return rows;
  };

  const headHtml = (years) => {
    const a = years[0], z = years[years.length - 1];
    return `<thead>
      <tr><th colspan="5" rowspan="3">KODE</th><th rowspan="3">Urusan / Program / Kegiatan / Subkegiatan</th><th rowspan="3">Indikator Kinerja Outcome/Output</th><th rowspan="3">Baseline ${+a - 1}</th>
        <th colspan="${years.length * 2}">Target Outcome dan Pagu Anggaran Program Renstra Perangkat Daerah Periode ${a} - ${z}</th><th colspan="2" rowspan="2">Jumlah</th><th rowspan="3">Metode Target Akhir Periode</th><th rowspan="3">Ket.</th></tr>
      <tr>${years.map((y) => `<th colspan="2">Tahun ${y}</th>`).join('')}</tr>
      <tr>${years.map(() => '<th>Kinerja</th><th>(Rp.)</th>').join('')}<th>Kinerja</th><th>(Rp.)</th></tr></thead>`;
  };
  const bodyHtml = (rows, years, clickable) => rows.map((r) => {
    const n = Math.max(1, r.inds.length), cls = 'rs-' + r.lv;
    const attr = clickable && r.id ? ` data-id="${r.id}" title="Buka di Pengisian Cascading"` : '';
    const pg = (v) => (v ? fmt(v) : (r.lv === 'subkegiatan' ? '' : '-'));
    const out = [];
    for (let k = 0; k < n; k++) {
      const i = r.inds[k];
      let tr = `<tr class="${cls}"${attr}>`;
      if (k === 0) {
        tr += r.kode.map((c, ci) => `<td rowspan="${n}" class="rs-k${ci}">${esc(c)}</td>`).join('');
        tr += `<td rowspan="${n}" class="rs-u">${esc(r.uraian)}</td>`;
      }
      tr += i ? `<td class="rs-i">${esc(i.nama)}</td><td class="rs-c">${esc(i.base)}</td>` : '<td class="rs-i"></td><td></td>';
      years.forEach((y, yi) => { tr += `<td class="rs-c">${i ? esc(i.yrs[yi]) : ''}</td>` + (k === 0 ? `<td rowspan="${n}" class="rs-n">${pg(r.pagu[yi])}</td>` : ''); });
      tr += `<td class="rs-c">${i ? esc(i.jml) : ''}</td>` + (k === 0 ? `<td rowspan="${n}" class="rs-n">${pg(r.jml)}</td>` : '');
      tr += `<td class="rs-c">${i ? esc(i.metode) : ''}</td>` + (k === 0 ? `<td rowspan="${n}">${esc(r.ket)}</td>` : '');
      out.push(tr + '</tr>');
    }
    return out.join('');
  }).join('');

  const judul = () => {
    const s = EP.state.settings, y = EP.years();
    return ['TABEL 4.2', 'RENCANA PROGRAM, KEGIATAN, SUB KEGIATAN DAN KERANGKA PENDANAAN', String(s.nama_instansi || '').toUpperCase(), `TAHUN ${y[0]}-${y[y.length - 1]}`];
  };

  function exportXlsx() {
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    const years = EP.years(), rows = EP.renstraRows(), a = years[0], z = years[years.length - 1], NC = 8 + years.length * 2 + 4;
    const aoa = judul().map((t) => [t]);
    aoa.push([]);
    const h0 = aoa.length;
    const r1 = ['KODE', '', '', '', '', 'Urusan / Program / Kegiatan / Subkegiatan', 'Indikator Kinerja Outcome/Output', `Baseline ${+a - 1}`, `Target Outcome dan Pagu Anggaran Program Renstra Perangkat Daerah Periode ${a} - ${z}`];
    for (let k = 1; k < years.length * 2; k++) r1.push('');
    r1.push('Jumlah', '', 'Metode Target Akhir Periode', 'Ket.');
    const r2 = new Array(8).fill(''); years.forEach((y) => r2.push(`Tahun ${y}`, '')); r2.push('', '', '', '');
    const r3 = new Array(8).fill(''); years.forEach(() => r3.push('Kinerja', '(Rp.)')); r3.push('Kinerja', '(Rp.)', '', '');
    aoa.push(r1, r2, r3);
    const merges = [{ s: { r: h0, c: 0 }, e: { r: h0 + 2, c: 4 } }];
    [5, 6, 7, NC - 2, NC - 1].forEach((c) => merges.push({ s: { r: h0, c }, e: { r: h0 + 2, c } }));
    merges.push({ s: { r: h0, c: 8 }, e: { r: h0, c: 7 + years.length * 2 } });
    merges.push({ s: { r: h0, c: 8 + years.length * 2 }, e: { r: h0 + 1, c: 9 + years.length * 2 } });
    years.forEach((y, k) => merges.push({ s: { r: h0 + 1, c: 8 + k * 2 }, e: { r: h0 + 1, c: 9 + k * 2 } }));
    for (let t = 0; t < 4; t++) merges.push({ s: { r: t, c: 0 }, e: { r: t, c: NC - 1 } });
    rows.forEach((r) => {
      const n = Math.max(1, r.inds.length), start = aoa.length;
      for (let k = 0; k < n; k++) {
        const i = r.inds[k], row = [];
        row.push(...(k === 0 ? r.kode : ['', '', '', '', '']), k === 0 ? r.uraian : '', i ? i.nama : '', i ? i.base : '');
        years.forEach((y, yi) => row.push(i ? i.yrs[yi] : '', k === 0 && r.pagu[yi] ? Math.round(r.pagu[yi]) : ''));
        row.push(i ? i.jml : '', k === 0 && r.jml ? Math.round(r.jml) : '', i ? i.metode : '', k === 0 ? r.ket : '');
        aoa.push(row);
      }
      if (n > 1) {
        const mc = [0, 1, 2, 3, 4, 5]; years.forEach((y, k) => mc.push(9 + k * 2)); mc.push(9 + years.length * 2, NC - 1);
        mc.forEach((c) => merges.push({ s: { r: start, c }, e: { r: start + n - 1, c } }));
      }
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = merges;
    ws['!cols'] = [4, 4, 4, 6, 6, 38, 38, 12].map((w) => ({ wch: w })).concat(years.flatMap(() => [{ wch: 12 }, { wch: 16 }]), [{ wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 14 }]);
    for (let r = h0 + 3; r < aoa.length; r++) for (let c = 9; c < NC - 2; c += 2) { const x = ws[XLSX.utils.encode_cell({ r, c })]; if (x && typeof x.v === 'number') x.z = '#,##0'; }
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Tabel 4.2');
    XLSX.writeFile(wb, `Tabel_4.2_Renstra_${a}-${z}.xlsx`);
  }

  function printIt() {
    const years = EP.years(), rows = EP.renstraRows(), s = EP.state.settings;
    const w = window.open('', '_blank'); if (!w) return EP.toast('Pop-up diblokir browser.', true);
    const inst = String(s.nama_instansi || '').toUpperCase();
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Tabel 4.2 Renstra</title><style>
      @page{size:A3 landscape;margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#000}
      h4{margin:0;text-align:center;font-size:12px;line-height:1.5}table{border-collapse:collapse;width:100%;margin-top:10px}
      th,td{border:1px solid #000;padding:3px 4px;vertical-align:top}th{background:#f2f2f2;text-align:center;vertical-align:middle}
      .rs-c{text-align:center}.rs-n{text-align:right;white-space:nowrap}.rs-k0,.rs-k1,.rs-k2,.rs-k3,.rs-k4{text-align:center;white-space:nowrap}
      .rs-urusan td,.rs-program td,.rs-kegiatan td{font-weight:700}.rs-urusan td,.rs-program td{background:#e5e5e5}.rs-kegiatan td{background:#f2f2f2}
      tr{page-break-inside:avoid}.ttd{margin:24px 0 0 70%;text-align:center;line-height:1.5}</style></head><body>
      ${judul().map((t) => `<h4>${esc(t)}</h4>`).join('')}
      <table>${headHtml(years)}<tbody>${bodyHtml(rows, years, false)}</tbody></table>
      <div class="ttd">Bengkalis, ......................................<br>KEPALA ${esc(inst)}<br><br><br><br><b><u>${esc(s.kepala_nama || '')}</u></b><br>${s.kepala_nip ? 'NIP. ' + esc(s.kepala_nip) : ''}</div>
      <script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
    w.document.close();
  }

  EP.views.renstra = function (view) {
    const years = EP.years(), rows = EP.renstraRows();
    const nSub = rows.filter((r) => r.lv === 'subkegiatan').length, nProg = rows.filter((r) => r.lv === 'program').length;
    const noInd = rows.filter((r) => r.id && !r.inds.length).length;
    view.innerHTML = `
      <div class="card">
        <div class="card-h"><h3>Tabel 4.2 — Rencana Program, Kegiatan, Sub Kegiatan dan Kerangka Pendanaan ${years[0]}–${years[years.length - 1]}</h3><div class="spacer"></div>
          <button class="btn sm" id="rs-xls">${EP.icon('download')} Excel</button><button class="btn sm primary" id="rs-prt">${EP.icon('print')} Cetak</button></div>
        <div class="card-b" style="padding-bottom:6px"><p class="muted" style="margin:0 0 8px">Disusun otomatis dari data <b>Pengisian Cascading</b> (sama dengan Pohon Kinerja): ${nProg} program, ${nSub} sub kegiatan. Pagu program dan kegiatan adalah jumlah pagu sub kegiatan di bawahnya. Klik baris untuk membuka dan mengubahnya di Pengisian Cascading.${noInd ? ` <b style="color:#b42318">${noInd} baris belum punya indikator.</b>` : ''}</p></div>
        <div class="rs-wrap"><table class="rs-tbl">${headHtml(years)}<tbody>${bodyHtml(rows, years, true)}</tbody></table></div>
      </div>`;
    view.querySelector('.rs-tbl tbody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return;
      EP.views.isianSelect(+tr.dataset.id); location.hash = '#/isian';
    });
    view.querySelector('#rs-xls').onclick = exportXlsx;
    view.querySelector('#rs-prt').onclick = printIt;
  };
})();
