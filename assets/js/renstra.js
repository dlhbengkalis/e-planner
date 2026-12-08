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

  /* ================= TABEL ENTRI RENSTRA (bisa diedit langsung) ================= */
  const R = { tab: 'kinerja', open: new Set(), init: false, q: '', scroll: 0, sel: null };
  const CHILD = { program: 'kegiatan', kegiatan: 'subkegiatan', subkegiatan: 'rencana_aksi' };
  const SCOPE = ['program', 'kegiatan', 'subkegiatan', 'rencana_aksi'];
  const JENIS = { program: 'outcome', kegiatan: 'outcome', subkegiatan: 'output', rencana_aksi: 'output' };
  const TABS = [['kinerja', 'Target Kinerja'], ['pagu', 'Pagu Anggaran'], ['info', 'Penanggung Jawab & Catatan']];
  let chain = Promise.resolve();
  const queue = (fn) => (chain = chain.then(fn, fn));

  EP.views.renstra = function (view) {
    const years = EP.years(), canEdit = EP.canEdit(), L = EP.LEVEL_LABEL, C = EP.LEVEL_COLOR;
    const progs = () => EP.flat((n) => n.level === 'program');
    if (!R.init) { R.init = true; EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => R.open.add(n.id)); }
    const dis = canEdit ? '' : ' disabled';
    view.innerHTML = `
      <div class="card">
        <div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Tabel Entri Renstra ${years[0]}–${years[years.length - 1]}</h3><div class="spacer"></div>
          <div class="search" style="min-width:200px">${EP.icon('search')}<input class="input" id="re-q" placeholder="Cari kode / uraian / indikator…" value="${esc(R.q)}"></div>
          <button class="icon-btn" id="re-open" title="Buka semua">${EP.icon('expand')}</button><button class="icon-btn" id="re-close" title="Tutup semua">${EP.icon('collapse')}</button>
          ${canEdit ? `<button class="btn sm primary" id="re-addprog">${EP.icon('plus')} Tambah Program</button>` : ''}
          <button class="btn sm" id="re-xls" title="Unduh Tabel 4.2 (format cetak)">${EP.icon('download')} Excel Tabel 4.2</button>
          <button class="btn sm" id="re-prt" title="Cetak Tabel 4.2 (format cetak)">${EP.icon('print')} Cetak Tabel 4.2</button></div>
        <div class="re-tabs" id="re-tabs">${TABS.map(([k, t]) => `<button data-tab="${k}" class="${R.tab === k ? 'on' : ''}">${t}</button>`).join('')}<span class="re-stat" id="re-stat">Perubahan tersimpan otomatis. Data sama dengan Pohon Kinerja dan Pengisian Cascading.</span></div>
        <div class="re-wrap" id="re-wrap"><table class="re-tbl" id="re-tbl"></table></div>
      </div>
      <div class="card isi-detail re-panel" id="re-panel" style="display:none"><div class="card-h" id="re-dh"></div><div class="card-b" id="re-db"></div><div class="isi-foot" id="re-ft"></div></div>`;
    view.classList.add('re-layout');
    const panel = view.querySelector('#re-panel'), wrapCard = view.firstElementChild;
    const wrap = view.querySelector('#re-wrap'), tbl = view.querySelector('#re-tbl'), stat = view.querySelector('#re-stat');

    const fmtP = (v) => (v ? Math.round(v).toLocaleString('id-ID') : '');
    const matchSet = () => {
      const q = R.q.trim().toLowerCase(), keep = new Set(); if (!q) return null;
      EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => {
        const hit = [n.kode, n.nomenklatur, n.kinerja, n.pj, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q));
        if (hit) EP.path(n).forEach((p) => keep.add(p.id));
      });
      return keep;
    };
    const head = () => {
      const a = '<th class="re-u">Uraian</th>';
      if (R.tab === 'kinerja') return `<thead><tr>${a}<th>Satuan</th><th>Baseline ${+years[0] - 1}</th>${years.map((y) => `<th>Target ${y}</th>`).join('')}${EP.hasMetode() ? '<th>Metode</th>' : ''}<th class="re-act"></th></tr></thead>`;
      if (R.tab === 'pagu') return `<thead><tr>${a}${years.map((y) => `<th>Pagu ${y}</th>`).join('')}<th>Jumlah</th><th class="re-act"></th></tr></thead>`;
      return `<thead><tr>${a}<th style="min-width:280px">Penanggung Jawab <span class="muted">(satu baris satu jabatan)</span></th><th style="min-width:280px">Catatan</th><th class="re-act"></th></tr></thead>`;
    };
    const nameOf = (n) => (EP.hasNomenklatur(n.level) ? (n.nomenklatur || '') : (n.kinerja || ''));
    const actBtns = (n) => `<td class="re-act"><button class="re-b${R.sel === n.id ? ' on' : ''}" data-edit="${n.id}" title="Buka form edit di samping kanan">${EP.icon('edit')} Edit</button></td>`;

    const nodeRow = (n, d, open, hasKids) => {
      const tog = hasKids ? `<button class="re-tog" data-tog="${n.id}">${open ? '−' : '+'}</button>` : '<span class="re-tog dot"></span>';
      const kode = EP.hasNomenklatur(n.level) ? `<input class="re-in mono re-kode" data-n="${n.id}" data-f="kode" value="${esc(n.kode || '')}" placeholder="kode"${dis}>` : '';
      const first = `<td class="re-u"><div class="re-uw" style="padding-left:${d * 18}px">${tog}<div class="re-ub"><span class="re-lv" style="color:${C[n.level]};background:${C[n.level]}1f">${L[n.level]}</span>${kode}<textarea class="re-in re-name" rows="1" data-n="${n.id}" data-f="name" placeholder="${EP.hasNomenklatur(n.level) ? 'Nomenklatur' : 'Uraian'}"${dis}>${esc(nameOf(n))}</textarea></div></div></td>`;
      let rest = '';
      if (R.tab === 'kinerja') rest = `<td colspan="${2 + years.length + (EP.hasMetode() ? 1 : 0)}" class="re-muted">${n.inds.length ? '' : '<span class="re-warn">Belum ada indikator</span>'}</td>`;
      else if (R.tab === 'pagu') {
        rest = years.map((y) => n.level === 'subkegiatan'
          ? `<td class="re-n"><input class="re-in re-num" data-n="${n.id}" data-f="pagu" data-y="${y}" inputmode="numeric" value="${fmtP(+(n.pagu && n.pagu[y]) || 0)}"${dis}></td>`
          : `<td class="re-n re-calc" data-calc="${n.id}" data-y="${y}">${n.level === 'rencana_aksi' ? '' : fmtP(n.paguTotal[y])}</td>`).join('') + `<td class="re-n re-calc re-sum" data-calc="${n.id}" data-y="sum">${n.level === 'rencana_aksi' ? '' : fmtP(years.reduce((a, y) => a + (n.paguTotal[y] || 0), 0))}</td>`;
      } else rest = `<td><textarea class="re-in" rows="1" data-n="${n.id}" data-f="pj" placeholder="mis. Kepala Bidang …"${dis}>${esc(n.pj || '')}</textarea></td><td><textarea class="re-in" rows="1" data-n="${n.id}" data-f="catatan"${dis}>${esc(n.catatan || '')}</textarea></td>`;
      return `<tr class="re-node re-${n.level}${R.sel === n.id ? ' re-sel' : ''}" data-id="${n.id}" style="--lc:${C[n.level]}">${first}${rest}${actBtns(n)}</tr>`;
    };
    const indRow = (n, i, d) => `<tr class="re-ind" data-ind="${i.id}"><td class="re-u"><div class="re-uw" style="padding-left:${d * 18 + 26}px"><span class="re-ik">Indikator</span><textarea class="re-in re-name" rows="1" data-i="${i.id}" data-f="nama"${dis}>${esc(i.nama || '')}</textarea></div></td>
      <td><input class="re-in" data-i="${i.id}" data-f="satuan" value="${esc(i.satuan || '')}" placeholder="satuan"${dis}></td>
      <td><input class="re-in re-c" data-i="${i.id}" data-f="baseline" value="${esc(i.baseline || '')}"${dis}></td>
      ${years.map((y) => `<td><input class="re-in re-c" data-i="${i.id}" data-f="t" data-y="${y}" value="${esc((i.targets && i.targets[y]) || '')}"${dis}></td>`).join('')}
      ${EP.hasMetode() ? `<td><select class="re-in" data-i="${i.id}" data-f="metode"${dis}><option value="">Otomatis</option>${['Kumulatif', 'Akhir Periode'].map((v) => `<option ${i.metode === v ? 'selected' : ''}>${v}</option>`).join('')}</select></td>` : ''}
      <td class="re-act"></td></tr>`;

    const draw = () => {
      const keep = matchSet(), out = [];
      const walk = (n, d) => {
        if (keep && !keep.has(n.id)) return;
        const kids = n.children.filter((c) => SCOPE.includes(c.level));
        const open = keep ? true : R.open.has(n.id);
        out.push(nodeRow(n, d, open, kids.length > 0 || (R.tab === 'kinerja' && n.inds.length > 0 && false)));
        if (R.tab === 'kinerja' && open) n.inds.forEach((i) => out.push(indRow(n, i, d)));
        if (open) kids.forEach((c) => walk(c, d + 1));
      };
      progs().forEach((p) => walk(p, 0));
      const cols = R.tab === 'kinerja' ? 4 + years.length : R.tab === 'pagu' ? 3 + years.length : 4;
      tbl.innerHTML = head() + `<tbody>${out.join('') || `<tr><td colspan="${cols}" class="re-empty">Belum ada program. ${canEdit ? 'Klik “Tambah Program”.' : ''}</td></tr>`}</tbody>`;
      tbl.querySelectorAll('textarea.re-in').forEach(grow);
      wrap.scrollTop = R.scroll;
    };
    const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
    const say = (m, bad) => { stat.textContent = m; stat.classList.toggle('bad', !!bad); };
    const reload = async () => { R.scroll = wrap.scrollTop; await EP.load(); draw(); };
    const updateCalc = () => {
      tbl.querySelectorAll('[data-calc]').forEach((td) => {
        const n = EP.model.byId.get(+td.dataset.calc); if (!n) return;
        const y = td.dataset.y; td.textContent = fmtP(y === 'sum' ? years.reduce((a, k) => a + (n.paguTotal[k] || 0), 0) : n.paguTotal[y]);
      });
    };
    const flash = (el, ok) => { el.classList.add(ok ? 'saved' : 'err'); setTimeout(() => el.classList.remove('saved', 'err'), 900); };
    const nodePayload = (n) => ({ id: n.id, level: n.level, parent_id: n.parent_id, kode: n.kode, nomenklatur: n.nomenklatur, kinerja: n.kinerja, pj: n.pj, pagu: n.pagu, urutan: n.urutan, catatan: n.catatan });

    tbl.addEventListener('input', (e) => {
      const t = e.target;
      if (t.tagName === 'TEXTAREA') grow(t);
      if (t.dataset.f === 'pagu') { const d = t.value.replace(/\D/g, ''); t.value = d ? Number(d).toLocaleString('id-ID') : ''; }
    });
    tbl.addEventListener('change', (e) => {
      const t = e.target, f = t.dataset.f; if (!f || !canEdit) return;
      if (t.dataset.n) {
        const n = EP.model.byId.get(+t.dataset.n); if (!n) return;
        if (f === 'kode') n.kode = t.value.trim();
        else if (f === 'name') {
          const v = t.value.trim();
          if (!v) { t.value = nameOf(n); return; }
          if (EP.hasNomenklatur(n.level)) { if (!n.kinerja || n.kinerja === n.nomenklatur || n.kinerja === '(baru)') n.kinerja = v; n.nomenklatur = v; } else n.kinerja = v;
        } else if (f === 'pagu') { n.pagu = Object.assign({}, n.pagu, { [t.dataset.y]: EP.parseNum(t.value) }); }
        else if (f === 'pj') n.pj = t.value.split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
        else if (f === 'catatan') n.catatan = t.value.trim();
        const payload = nodePayload(n);
        queue(async () => {
          try { await EP.api('node_save', payload); flash(t, true); if (R.sel === payload.id) drawPanel(); say('Tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })); }
          catch (err) { flash(t, false); say('Gagal menyimpan: ' + err.message, true); EP.toast(err.message, true); }
        });
        if (f === 'pagu' || f === 'kode') { EP.buildModel(); updateCalc(); }
      } else if (t.dataset.i) {
        const i = EP.state.ind.find((x) => x.id === +t.dataset.i); if (!i) return;
        if (f === 't') { i.targets = Object.assign({}, i.targets, { [t.dataset.y]: t.value.trim() }); }
        else if (f === 'nama') { if (!t.value.trim()) { t.value = i.nama; return; } i.nama = t.value.trim(); }
        else i[f] = t.value.trim();
        const payload = Object.assign({}, i);
        queue(async () => {
          try { await EP.api('ind_save', payload); flash(t, true); say('Tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })); }
          catch (err) { flash(t, false); say('Gagal menyimpan: ' + err.message, true); EP.toast(err.message, true); }
        });
      }
    });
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
    tbl.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tog) { const id = +b.dataset.tog; R.open.has(id) ? R.open.delete(id) : R.open.add(id); R.scroll = wrap.scrollTop; draw(); return; }
      if (b.dataset.edit) { R.sel = +b.dataset.edit; R.scroll = wrap.scrollTop; draw(); drawPanel(); }
    });
    view.querySelector('#re-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; R.tab = b.dataset.tab; view.querySelectorAll('#re-tabs [data-tab]').forEach((x) => x.classList.toggle('on', x === b)); R.scroll = 0; draw(); });
    let tm; view.querySelector('#re-q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { R.q = e.target.value; draw(); }, 200); };
    view.querySelector('#re-open').onclick = () => { EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => R.open.add(n.id)); draw(); };
    view.querySelector('#re-close').onclick = () => { R.open.clear(); draw(); };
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
    const closePanel = () => { R.sel = null; panel.style.display = 'none'; wrapCard.classList.remove('re-narrow'); view.classList.remove('re-open'); draw(); };
    const drawPanel = () => {
      const n = R.sel && EP.model.byId.get(R.sel);
      if (!n) { panel.style.display = 'none'; view.classList.remove('re-open'); return; }
      view.classList.add('re-open'); panel.style.display = '';
      const dh = view.querySelector('#re-dh'), db = view.querySelector('#re-db'), ft = view.querySelector('#re-ft'); ft.innerHTML = '';
      const kid = CHILD[n.level];
      dh.innerHTML = `<h3 style="font-size:16px;font-weight:700;color:${C[n.level]};margin:0">${L[n.level]}</h3><div class="spacer"></div>${canEdit && kid ? `<button class="btn sm primary" id="re-pk">${EP.icon('plus')} Tambah ${L[kid]}</button>` : ''}<button class="icon-btn" id="re-px" title="Tutup">${EP.icon('x')}</button>`;
      db.innerHTML = '<div id="re-form"></div>';
      EP.views.editNode(n, null, {
        target: view.querySelector('#re-form'), footTarget: ft, canEdit, onCancel: () => drawPanel(),
        onDelete: canEdit ? async () => {
          const desc = EP.flat().filter((x) => EP.path(x).includes(n)).length - 1;
          if (!confirm(`Hapus "${nameOf(n)}"${desc ? ` beserta ${desc} turunannya` : ''}? Tindakan ini tidak dapat dibatalkan.`)) return;
          try { await EP.api('node_delete', { id: n.id }); R.sel = null; await EP.refresh(); } catch (err) { EP.toast(err.message, true); }
        } : null
      });
      view.querySelector('#re-px').onclick = closePanel;
      const pk = view.querySelector('#re-pk'); if (pk) pk.onclick = () => addNode(n.id, kid);
    };
    wrap.addEventListener('scroll', () => { R.scroll = wrap.scrollTop; });
    draw(); drawPanel();
  };
})();
