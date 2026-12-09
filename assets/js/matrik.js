/* e-planner — Matrik (Tabel 4.2 Renstra) (program, kegiatan, sub kegiatan, kerangka pendanaan) diturunkan dari data cascading */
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

  EP.matrikRows = function () {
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
    const years = EP.years(), rows = EP.matrikRows(), a = years[0], z = years[years.length - 1], NC = 8 + years.length * 2 + 4;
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
    const years = EP.years(), rows = EP.matrikRows(), s = EP.state.settings;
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

  /* ================= TABEL ENTRI RENSTRA (bisa diedit langsung) ================= */
  const R = { tab: 'kinerja', open: new Set(), init: false, q: '', lvl: '', tj: false, page: 1, scroll: 0, sel: null, ro: false };
  const PAGE = 10; // jumlah program per halaman
  const LVL_ORDER = { program: 0, kegiatan: 1, subkegiatan: 2 };
  const CHILD = { program: 'kegiatan', kegiatan: 'subkegiatan', subkegiatan: 'rencana_aksi' };
  const SCOPE = ['program', 'kegiatan', 'subkegiatan', 'rencana_aksi'];
  const TSCOPE = ['program', 'kegiatan', 'subkegiatan'];
  const JENIS = { program: 'outcome', kegiatan: 'outcome', subkegiatan: 'output', rencana_aksi: 'output' };
  const TABS = [['kinerja', 'Matrik (Kinerja & Pagu)'], ['pagu', 'Pagu Anggaran'], ['info', 'Penanggung Jawab & Catatan']];
  let chain = Promise.resolve();
  const queue = (fn) => (chain = chain.then(fn, fn));

const lines = (d, more, own, kind) => {
    let h = '';
    for (let k = 0; k < d; k++) {
      const x = 19 + k * 22;
      if (k < d - 1) { if (more[k + 1]) h += `<i class="tl v" style="left:${x}px"></i>`; }
      else if (kind === 'name') h += `<i class="tl ${more[d] ? 'v' : 'vh'}" style="left:${x}px"></i><i class="tl h" style="left:${x}px"></i>`;
      else if (more[d]) h += `<i class="tl v" style="left:${x}px"></i>`;
    }
    if (own) h += `<i class="tl ${kind === 'name' ? 'vb' : 'v'}" style="left:${19 + d * 22}px"></i>`;
    return h;
  };

  EP.views.matrik = function (view) {
    const years = EP.years(), canEdit = EP.canEdit(), L = EP.LEVEL_LABEL, C = EP.LEVEL_COLOR;
    const progs = () => EP.flat((n) => n.level === 'program');
    if (!R.init) { R.init = true; EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => R.open.add(n.id)); }
    const dis = canEdit ? '' : ' disabled';
    const opt = (v, t, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${t}</option>`;
    view.innerHTML = `
      <div class="md-stack" id="re-main">
        <div class="md-card">
          <div class="md-filter">
            <div class="md-f grow"><label for="re-q">Cari</label><input class="md-in" id="re-q" placeholder="Kode / uraian / indikator / penanggung jawab" value="${esc(R.q)}"></div>
            <div class="md-f"><label for="re-lvl">Tingkat</label><select class="md-in" id="re-lvl">${opt('', 'Semua Tingkat', R.lvl)}${opt('program', 'Program', R.lvl)}${opt('kegiatan', 'Program s.d. Kegiatan', R.lvl)}</select></div>
            <div class="md-f"><span class="lb">Tinjauan</span><label class="md-chk"><input type="checkbox" id="re-tj"${R.tj ? ' checked' : ''}> Perlu ditinjau</label></div>
          </div>
          <div class="md-btns">
            <button class="md-btn pri" id="re-apply">Terapkan</button><button class="md-btn" id="re-reset">Reset</button>
            <button class="md-btn ol" id="re-xls" title="Unduh Tabel 4.2 (format cetak)">${EP.icon('download')} Export Excel</button>
            <button class="md-btn ol" id="re-prt" title="Cetak Tabel 4.2 (format cetak)">${EP.icon('print')} Cetak Tabel 4.2</button>
            <button class="md-btn" id="re-open" title="Buka semua">${EP.icon('expand')} Buka</button><button class="md-btn" id="re-close" title="Tutup semua">${EP.icon('collapse')} Tutup</button>
            <div class="grow"></div>
            ${canEdit ? `<label class="md-btn" title="Impor sub kegiatan, indikator, kinerja, dan rencana aksi dari file RENAKSI (.xlsx)" style="cursor:pointer">${EP.icon('upload')} Impor RENAKSI<input type="file" id="re-imp" accept=".xlsx,.xls" hidden></label>` : ''}
            ${canEdit ? `<button class="md-btn pri" id="re-addprog">${EP.icon('plus')} Program</button>` : ''}
          </div>
        </div>
        <div class="md-card"><div class="md-h">Tren pagu per tahun (Matrik${EP.renjaReady() ? ' &amp; Renja' : ''})</div><div class="md-chart" id="re-chart"></div></div>
        <div class="md-card md-tbl-card" id="re-tcard">
          <div class="md-note" id="re-stat" style="padding-bottom:0">Baris hanya menampilkan kode dan nama. Klik Detail untuk melihat baseline, target per tahun, pagu, dan penanggung jawab; Edit untuk mengubahnya. Data sama dengan Pohon Kinerja dan Pengisian Cascading.</div>
          <div class="sp-wrap" id="re-wrap" style="margin-top:10px"><table class="sp-tbl sp-mx" id="re-tbl"></table></div>
          <div class="md-foot"><span id="re-count"></span><div class="md-pg"><button id="re-prev">« Sebelumnya</button><b id="re-pgn"></b><button id="re-next">Selanjutnya »</button></div></div>
        </div>
      </div>
      <div class="card isi-detail re-panel" id="re-panel" style="display:none"><div class="card-h" id="re-dh"></div><div class="card-b" id="re-db"></div><div class="isi-foot" id="re-ft"></div></div>`;
    view.classList.add('re-layout');
    const panel = view.querySelector('#re-panel'), wrapCard = view.querySelector('#re-main');
    const wrap = view.querySelector('#re-wrap'), tbl = view.querySelector('#re-tbl'), stat = view.querySelector('#re-stat');

    const fmtP = (v) => (v ? Math.round(v).toLocaleString('id-ID') : '');
    const matchSet = () => {
      const q = R.q.trim().toLowerCase(), keep = new Set(); if (!q && !R.tj) return null;
      EP.flat((n) => TSCOPE.includes(n.level)).forEach((n) => {
        const hit = (!q || [n.kode, n.nomenklatur, n.kinerja, n.pj, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q)))
          && (!R.tj || review(n));
        if (hit) EP.path(n).forEach((p) => keep.add(p.id));
      });
      return keep;
    };
    // "Perlu ditinjau": ada catatan keselarasan (kritis/peringatan), belum punya indikator, atau (program/kegiatan/sub) belum ada pagu
    const review = (n) => (EP.issuesByNode.get(n.id) || []).some((i) => i.sev !== 'saran') || !n.inds.length || (n.level === 'subkegiatan' && !years.some((y) => n.paguTotal[y]));
    const nameOf = (n) => (EP.hasNomenklatur(n.level) ? (n.nomenklatur || '') : (n.kinerja || ''));
    const fz = () => `<th class="sp-kd">Kode</th><th>Program/Kegiatan/Sub Kegiatan</th>`;
    const head = () => `<thead><tr>${fz()}<th class="sp-act"></th></tr></thead>`;
    const nodeRows = (n, d, open, hasKids, more, own) => {
      const tg = hasKids ? `<button class="sp-tg" data-tog="${n.id}" aria-label="Buka/tutup" title="${open ? 'Tutup' : 'Buka'}">${open ? '−' : '+'}</button>` : '<span class="sp-tgx"></span>';
      const kid = CHILD[n.level];
      const raN = n.children.filter((c) => c.level === 'rencana_aksi').length;
      const raBtn = n.level === 'subkegiatan' ? `<button class="sp-ab ra" data-ra="${n.id}" title="Rencana Aksi (${raN})">${EP.icon('file')}<i class="ra-n">${raN}</i></button>` : '';
      const on = (k) => (R.sel === n.id && (k === 'ro' ? R.ro : !R.ro) ? ' on' : '');
      const act = `<td class="sp-act"><div class="act-w">${canEdit
        ? `<button class="ab-t det${on('ro')}" data-detail="${n.id}" title="Detail (baseline, target, pagu, PJ)">${EP.icon('eye')}<span>Detail</span></button><button class="ab-t edt${on('ed')}" data-edit="${n.id}" title="Edit">${EP.icon('edit')}<span>Edit</span></button><button class="ab-t hps" data-del="${n.id}" title="Hapus">${EP.icon('trash')}<span>Hapus</span></button>`
        : `<button class="ab-t det${on('ro')}" data-detail="${n.id}" title="Detail (baseline, target, pagu, PJ)">${EP.icon('eye')}<span>Detail</span></button>`}${raBtn}${canEdit && kid && n.level !== 'subkegiatan' ? `<button class="sp-ab" data-add="${n.id}" title="Tambah ${L[kid]}">${EP.icon('plus')}</button>` : ''}</div></td>`;
      const sel = R.sel === n.id ? ' sel' : '';
      return `<tr class="l-${n.level}${sel}" data-id="${n.id}"><td class="sp-kd" style="padding-left:${10 + d * 22}px">${lines(d, more, own, 'name')}<div class="kd-w">${tg}<div>${EP.pill(n.level)}<div class="kd-c">${esc(EP.hasNomenklatur(n.level) ? n.kode || '' : '')}</div></div></div></td><td class="sp-u">${esc(nameOf(n))}</td>${act}</tr>`;
    };
    const maxD = () => (R.lvl ? LVL_ORDER[R.lvl] : 2);
    const chartDraw = () => {
      const pr = progs(), hasR = EP.renjaReady();
      const series = [{ name: 'Pagu Matrik (Rp)', color: '#7BA7F0', values: years.map((y) => pr.reduce((a, p) => a + (p.paguTotal[y] || 0), 0)) }];
      if (hasR) series.push({ name: 'Pagu Renja (Rp)', color: '#F5B84B', values: years.map((y) => pr.reduce((a, p) => a + EP.renjaEff(p, y), 0)) });
      EP.barChart(view.querySelector('#re-chart'), { labels: years, series, title: 'Tren pagu per tahun' });
    };
    const draw = () => {
      const keep = matchSet(), out = [], lim = maxD();
      const walk = (n, d, more) => {
        const kidsAll = n.children.filter((c) => TSCOPE.includes(c.level) && LVL_ORDER[c.level] <= lim);
        const kids = kidsAll.filter((c) => !keep || keep.has(c.id));
        const open = keep ? true : R.open.has(n.id);
        out.push(nodeRows(n, d, open, kidsAll.length > 0, more, open && kids.length > 0));
        if (open) kids.forEach((c, i) => walk(c, d + 1, more.concat(i < kids.length - 1)));
      };
      const pl = progs().filter((p) => !keep || keep.has(p.id));
      const pages = Math.max(1, Math.ceil(pl.length / PAGE)); R.page = Math.min(Math.max(1, R.page), pages);
      const pg = pl.slice((R.page - 1) * PAGE, R.page * PAGE);
      pg.forEach((p, i) => walk(p, 0, [i < pg.length - 1]));
      const cols = 3;
      const foot = '';
      tbl.innerHTML = head() + `<tbody>${out.join('') || `<tr><td colspan="${cols}" class="re-empty">${keep ? 'Tidak ada baris yang cocok dengan filter.' : 'Belum ada program.'} ${canEdit && !keep ? 'Klik “+ Program”.' : ''}</td></tr>`}</tbody>` + foot;
      wrap.scrollTop = R.scroll;
      const from = pl.length ? (R.page - 1) * PAGE + 1 : 0, to = Math.min(pl.length, R.page * PAGE);
      const nAll = EP.flat((n) => TSCOPE.includes(n.level)).length;
      view.querySelector('#re-count').textContent = `Menampilkan ${from}-${to} dari ${pl.length} program${keep ? ' (terfilter)' : ''} · total ${nAll} baris program/kegiatan/sub kegiatan`;
      view.querySelector('#re-pgn').textContent = `Halaman ${R.page} dari ${pages}`;
      view.querySelector('#re-prev').disabled = R.page <= 1; view.querySelector('#re-next').disabled = R.page >= pages;
    };
    const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
    const say = (m, bad) => { stat.textContent = m; stat.classList.toggle('bad', !!bad); };
    const reload = async () => { R.scroll = wrap.scrollTop; await EP.load(); draw(); chartDraw(); };
    const updateCalc = () => {
      tbl.querySelectorAll('[data-calc]').forEach((td) => {
        const n = EP.model.byId.get(+td.dataset.calc); if (!n) return;
        const y = td.dataset.y; td.textContent = fmtP(y === 'sum' ? years.reduce((a, k) => a + (n.paguTotal[k] || 0), 0) : n.paguTotal[y]);
      });
    };
    const flash = (el, ok) => { el.classList.add(ok ? 'saved' : 'err'); setTimeout(() => el.classList.remove('saved', 'err'), 900); };
    const nodePayload = (n) => ({ id: n.id, level: n.level, parent_id: n.parent_id, kode: n.kode, nomenklatur: n.nomenklatur, kinerja: n.kinerja, pj: n.pj, pagu: n.pagu, urutan: n.urutan, catatan: n.catatan });

    const focusNew = (sel) => { const el = tbl.querySelector(sel); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); el.select && el.select(); } };
    const addNode = async (parentId, level) => {
      const par = parentId ? EP.model.byId.get(parentId) : null;
      const sibs = par ? par.children.length : 0;
      try {
        const r = await EP.api('node_save', { level, parent_id: parentId, kode: EP.hasNomenklatur(level) && par && par.kode ? par.kode + '.' : '', nomenklatur: EP.hasNomenklatur(level) ? '(baru)' : '', kinerja: '(baru)', pj: '', pagu: {}, urutan: sibs + 1, catatan: '' });
        if (par) R.open.add(par.id);
        R.open.add(r.id);
        R.sel = r.id; await reload(); drawPanel();
      } catch (err) { EP.toast(err.message, true); }
    };
    const delNode = async (n) => {
      const desc = EP.flat().filter((x) => EP.path(x).includes(n)).length - 1;
      if (!confirm(`Hapus "${nameOf(n)}"${desc ? ` beserta ${desc} turunannya` : ''}? Tindakan ini tidak dapat dibatalkan.`)) return;
      try { await EP.api('node_delete', { id: n.id }); if (R.sel === n.id) R.sel = null; await EP.refresh(); } catch (err) { EP.toast(err.message, true); }
    };
    const openRA = (sub) => {
      const cur = () => EP.model.byId.get(sub.id), ras = () => (cur() ? cur().children.filter((c) => c.level === 'rencana_aksi') : []);
      EP.modal({
        title: 'Form Rencana Aksi', size: 'lg',
        body: `<div class="ra-head"><b>${esc(cur().kode || '')}</b> ${esc(nameOf(cur()))}</div><div id="ra-list"></div>${canEdit ? `<div class="field" style="margin-top:12px"><label>Rencana Aksi baru</label><textarea class="input" id="ra-new" rows="2" placeholder="Tulis rencana aksi…"></textarea></div><div class="err" id="ra-err"></div>` : ''}`,
        foot: `<button class="btn" data-close>Tutup</button>${canEdit ? '<button class="btn primary" id="ra-add">' + EP.icon('plus') + ' Tambah Rencana Aksi</button>' : ''}`,
        onMount: (m) => {
          const $ = (q) => m.el.querySelector(q), list = $('#ra-list');
          const paint = () => {
            const a = ras();
            list.innerHTML = a.length ? a.map((r, k) => `<div class="ra-it" data-id="${r.id}"><span class="ra-no">${k + 1}.</span><textarea class="input" rows="2" data-rt="${r.id}"${canEdit ? '' : ' readonly'}>${esc(r.kinerja || '')}</textarea>${canEdit ? `<button class="icon-btn danger" data-rd="${r.id}" title="Hapus">${EP.icon('trash')}</button>` : ''}</div>`).join('') : '<p class="muted">Belum ada rencana aksi.</p>';
          };
          const sync = async () => { R.scroll = wrap.scrollTop; await EP.load(); paint(); draw(); chartDraw(); };
          paint();
          list.addEventListener('change', (e) => {
            const t = e.target.closest('[data-rt]'); if (!t) return;
            const r = EP.model.byId.get(+t.dataset.rt); if (!r) return;
            queue(async () => { try { await EP.api('node_save', nodePayload({ ...r, kinerja: t.value.trim() || r.kinerja })); EP.toast('Tersimpan'); await sync(); } catch (err) { EP.toast(err.message, true); } });
          });
          list.addEventListener('click', (e) => {
            const b = e.target.closest('[data-rd]'); if (!b) return;
            const r = EP.model.byId.get(+b.dataset.rd); if (!r || !confirm('Hapus rencana aksi ini? Tidak dapat dibatalkan.')) return;
            queue(async () => { try { await EP.api('node_delete', { id: r.id }); await sync(); } catch (err) { EP.toast(err.message, true); } });
          });
          const add = $('#ra-add');
          if (add) add.onclick = () => {
            const txt = $('#ra-new').value.trim(); if (!txt) { $('#ra-err').textContent = 'Isi rencana aksi terlebih dahulu.'; return; }
            $('#ra-err').textContent = '';
            queue(async () => { try { await EP.api('node_save', { level: 'rencana_aksi', parent_id: sub.id, kode: '', nomenklatur: '', kinerja: txt, pj: '', pagu: {}, urutan: ras().length + 1, catatan: '' }); $('#ra-new').value = ''; await sync(); } catch (err) { $('#ra-err').textContent = err.message; } });
          };
        }
      });
    };
    tbl.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tog) { const id = +b.dataset.tog; R.open.has(id) ? R.open.delete(id) : R.open.add(id); R.scroll = wrap.scrollTop; draw(); return; }
      if (b.dataset.add) { const n = EP.model.byId.get(+b.dataset.add); if (n && CHILD[n.level]) addNode(n.id, CHILD[n.level]); return; }
      if (b.dataset.ra) { const n = EP.model.byId.get(+b.dataset.ra); if (n) openRA(n); return; }
      if (b.dataset.del) { const n = EP.model.byId.get(+b.dataset.del); if (n) delNode(n); return; }
      if (b.dataset.detail) { R.sel = +b.dataset.detail; R.ro = true; R.scroll = wrap.scrollTop; draw(); drawPanel(); return; }
      if (b.dataset.edit) { R.sel = +b.dataset.edit; R.ro = false; R.scroll = wrap.scrollTop; draw(); drawPanel(); }
    });
    const apply = () => {
      R.q = view.querySelector('#re-q').value; R.lvl = view.querySelector('#re-lvl').value;
      R.tj = view.querySelector('#re-tj').checked; R.page = 1; R.scroll = 0; draw();
    };
    view.querySelector('#re-apply').onclick = apply;
    view.querySelector('#re-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
    view.querySelector('#re-reset').onclick = () => {
      R.q = ''; R.lvl = ''; R.tj = false; R.page = 1; R.scroll = 0;
      view.querySelector('#re-q').value = ''; view.querySelector('#re-lvl').value = ''; view.querySelector('#re-tj').checked = false; draw();
    };
    view.querySelector('#re-prev').onclick = () => { R.page--; R.scroll = 0; draw(); };
    view.querySelector('#re-next').onclick = () => { R.page++; R.scroll = 0; draw(); };
    view.querySelector('#re-open').onclick = () => { EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => R.open.add(n.id)); draw(); };
    view.querySelector('#re-close').onclick = () => { R.open.clear(); draw(); };
    const imp = view.querySelector('#re-imp'); if (imp) imp.onchange = (e) => { EP.importRenaksi(e.target.files[0]); e.target.value = ''; };
    view.querySelector('#re-xls').onclick = exportXlsx;
    view.querySelector('#re-prt').onclick = printIt;
    const ap = view.querySelector('#re-addprog');
    if (ap) ap.onclick = () => {
      const sas = EP.flat((n) => n.level === 'sasaran');
      if (!sas.length) return EP.toast('Belum ada Sasaran DLH. Buat dulu di Pengisian Cascading, karena program harus berinduk pada sasaran.', true);
      if (sas.length === 1) return addNode(sas[0].id, 'program');
      EP.modal({
        title: 'Tambah Program', body: `<div class="field"><label>Induk (Sasaran DLH)</label><select class="input" id="re-sas">${sas.map((s) => `<option value="${s.id}">${esc(String(EP.title(s)).slice(0, 120))}</option>`).join('')}</select></div>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="re-sas-ok">Tambah</button>',
        onMount: (m) => { m.el.querySelector('#re-sas-ok').onclick = () => { const id = +m.el.querySelector('#re-sas').value; m.close(); addNode(id, 'program'); }; }
      });
    };
    const closePanel = () => { R.sel = null; R.ro = false; panel.style.display = 'none'; wrapCard.classList.remove('re-narrow'); view.classList.remove('re-open'); draw(); };
    const drawPanel = () => {
      const n = R.sel && EP.model.byId.get(R.sel);
      if (!n) { panel.style.display = 'none'; view.classList.remove('re-open'); return; }
      view.classList.add('re-open'); panel.style.display = '';
      const dh = view.querySelector('#re-dh'), db = view.querySelector('#re-db'), ft = view.querySelector('#re-ft'); ft.innerHTML = '';
      const kid = CHILD[n.level];
      dh.innerHTML = `<h3 style="font-size:16px;font-weight:700;color:${C[n.level]};margin:0">${L[n.level]}</h3><div class="spacer"></div><button class="btn sm re-bt green" id="re-px">← Kembali ke daftar</button>${canEdit && !R.ro && kid ? `<button class="btn sm primary re-bt" id="re-pk">${EP.icon('plus')} Tambah ${L[kid]}</button>` : ''}`;
      const delFn = async () => {
        const desc = EP.flat().filter((x) => EP.path(x).includes(n)).length - 1;
        if (!confirm(`Hapus "${nameOf(n)}"${desc ? ` beserta ${desc} turunannya` : ''}? Tindakan ini tidak dapat dibatalkan.`)) return;
        try { await EP.api('node_delete', { id: n.id }); R.sel = null; await EP.refresh(); } catch (err) { EP.toast(err.message, true); }
      };
      db.innerHTML = '<div id="re-form"></div>';
      EP.views.editNode(n, null, {
        target: view.querySelector('#re-form'), footTarget: ft, canEdit: canEdit && !R.ro, onCancel: () => drawPanel(), onSaved: () => { R.sel = null; },
        onDelete: canEdit && !R.ro ? delFn : null
      });
      view.querySelector('#re-px').onclick = closePanel;
      const pk = view.querySelector('#re-pk'); if (pk) pk.onclick = () => addNode(n.id, kid);
    };
    tbl.addEventListener('mouseover', (e) => { const tr = e.target.closest('tr[data-id]'); const id = tr ? tr.dataset.id : null; if (tbl._hv === id) return; tbl._hv = id; tbl.querySelectorAll('tr.hv').forEach((r) => r.classList.remove('hv')); if (id) tbl.querySelectorAll(`tr[data-id="${id}"]`).forEach((r) => r.classList.add('hv')); });
    tbl.addEventListener('mouseleave', () => { tbl._hv = null; tbl.querySelectorAll('tr.hv').forEach((r) => r.classList.remove('hv')); });
    wrap.addEventListener('scroll', () => { R.scroll = wrap.scrollTop; });
    draw(); chartDraw(); drawPanel();
  };
})();
