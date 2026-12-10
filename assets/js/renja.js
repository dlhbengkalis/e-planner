/* e-planner — Renja: rencana kerja tahunan (program, kegiatan, sub kegiatan, pagu APBD) sinkron dengan struktur Matrik */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const SCOPE = ['program', 'kegiatan', 'subkegiatan'];
  const CHILD = { sasaran: 'program', program: 'kegiatan', kegiatan: 'subkegiatan' };
  const fmt = (v) => (v ? Math.round(v).toLocaleString('id-ID') : '');
  const num = (s) => Number(String(s == null ? '' : s).replace(/\D/g, '')) || 0;

  /* ---------- Fungsi bersama (dipakai juga menu PK) ---------- */
  EP.renjaReady = () => !!(EP.state.nodes[0] && 'pagu_renja' in EP.state.nodes[0]);
  EP.isLeaf = (n) => n.level === 'subkegiatan' || !n.children.some((c) => SCOPE.includes(c.level));
  // Nilai Renja yang diisi eksplisit (null bila belum diisi)
  EP.renjaVal = (n, y) => { const r = n.pagu_renja; return r && r[y] != null && r[y] !== '' ? +r[y] : null; };
  // Pagu Renja efektif satu node: terisi -> Renja, kosong -> pagu Matrik (acuan); node induk = jumlah turunan
  EP.renjaEff = (n, y) => {
    if (EP.isLeaf(n)) { const v = EP.renjaVal(n, y); return v != null ? v : +(n.pagu && n.pagu[y]) || 0; }
    return n.children.filter((c) => SCOPE.includes(c.level)).reduce((a, c) => a + EP.renjaEff(c, y), 0);
  };
  EP.renjaFallback = (n, y) => EP.isLeaf(n) && EP.renjaVal(n, y) == null && !!(+(n.pagu && n.pagu[y]));

  const withUnit = (v, sat) => (String(v == null ? '' : v).trim() === '' ? '' : String(v).trim() + (sat ? ' ' + sat : ''));
  const kodeOf = (n) => (EP.hasNomenklatur(n.level) ? n.kode || '' : '');
  const nameOf = (n) => (EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja || '' : n.kinerja || '');
  const nodePayload = (n, extra) => Object.assign({ id: n.id, level: n.level, parent_id: n.parent_id, kode: n.kode, nomenklatur: n.nomenklatur, kinerja: n.kinerja, pj: n.pj, pagu: n.pagu, urutan: n.urutan, catatan: n.catatan }, extra || {});
  const nextYear = (y) => { const z = String(+y + 1); return EP.years().includes(z) ? z : null; };

  EP.renjaRows = function (y) {
    const y2 = nextYear(y), rows = [];
    const progs = EP.flat((n) => n.level === 'program');
    const walk = (n) => {
      rows.push({
        n, lv: n.level, kode: kodeOf(n), uraian: n.level === 'program' ? String(nameOf(n)).toUpperCase() : nameOf(n),
        inds: n.inds.map((i) => ({ nama: i.nama, t1: withUnit((i.targets || {})[y], i.satuan), t2: y2 ? withUnit((i.targets || {})[y2], i.satuan) : '' })),
        lokasi: n.lokasi || '', sumber: n.sumber_dana || (EP.isLeaf(n) ? 'APBD' : ''), p1: EP.renjaEff(n, y), p2: y2 ? EP.renjaEff(n, y2) : 0, acuan: n.paguTotal[y] || 0
      });
      n.children.filter((c) => SCOPE.includes(c.level)).forEach(walk);
    };
    progs.forEach(walk);
    return rows;
  };

  const RENJA_SQL_HINT = 'supabase/migrasi_pk_renja.sql';
  let SQL_TEXT = null;
  const sqlBox = async (view, judul) => {
    if (SQL_TEXT == null) { try { SQL_TEXT = await (await fetch('supabase/migrasi_pk_renja.sql?v=' + Date.now())).text(); } catch (_) { SQL_TEXT = '-- Gagal memuat SQL. Salin dari repo: ' + RENJA_SQL_HINT; } }
    view.innerHTML = `<div class="card"><div class="card-h"><h3>${judul}</h3></div><div class="card-b">
      <p>Kolom/tabel pendukung belum ada di database. Jalankan SQL berikut <b>sekali</b> di <b>Supabase → SQL Editor</b> (file yang sama: <code>${RENJA_SQL_HINT}</code>), lalu muat ulang halaman ini (Ctrl+F5).</p>
      <pre style="background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;overflow:auto;font-size:12px;max-height:380px">${esc(SQL_TEXT)}</pre>
      <button class="btn sm" id="sq-copy">${EP.icon('file')} Salin SQL</button></div></div>`;
    view.querySelector('#sq-copy').onclick = () => navigator.clipboard.writeText(SQL_TEXT).then(() => EP.toast('SQL disalin'));
  };
  EP.sqlBox = sqlBox;

  const judul = (y) => {
    const s = EP.state.settings, y2 = nextYear(y);
    return ['TABEL T-C.31', `RUMUSAN RENCANA PROGRAM, KEGIATAN, DAN SUB KEGIATAN PERANGKAT DAERAH TAHUN ${y}${y2 ? ` DAN PRAKIRAAN MAJU TAHUN ${y2}` : ''}`, String(s.nama_instansi || '').toUpperCase(), String(s.nama_pemda || '').toUpperCase()].filter(Boolean);
  };

  function printIt(y) {
    const rows = EP.renjaRows(y), y2 = nextYear(y), s = EP.state.settings;
    const w = window.open('', '_blank'); if (!w) return EP.toast('Pop-up diblokir browser.', true);
    const inst = String(s.nama_instansi || '').toUpperCase();
    const body = rows.map((r) => {
      const n = Math.max(1, r.inds.length), cls = 'rj-' + r.lv; let out = '';
      for (let k = 0; k < n; k++) {
        const i = r.inds[k];
        out += `<tr class="${cls}">` + (k === 0 ? `<td rowspan="${n}" class="c">${esc(r.kode)}</td><td rowspan="${n}">${esc(r.uraian)}</td>` : '') + `<td>${i ? esc(i.nama) : ''}</td>` + (k === 0 ? `<td rowspan="${n}">${esc(r.lokasi)}</td>` : '') + `<td class="c">${i ? esc(i.t1) : ''}</td>` + (k === 0 ? `<td rowspan="${n}" class="r">${fmt(r.p1)}</td><td rowspan="${n}" class="c">${esc(r.sumber)}</td>` : '') + (y2 ? `<td class="c">${i ? esc(i.t2) : ''}</td>` + (k === 0 ? `<td rowspan="${n}" class="r">${fmt(r.p2)}</td>` : '') : '') + '</tr>';
      }
      return out;
    }).join('');
    const tot1 = rows.filter((r) => r.lv === 'program').reduce((a, r) => a + r.p1, 0), tot2 = rows.filter((r) => r.lv === 'program').reduce((a, r) => a + r.p2, 0);
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Renja ${y}</title><style>
      @page{size:A3 landscape;margin:12mm}body{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#000}
      h4{margin:0;text-align:center;font-size:12px;line-height:1.5}table{border-collapse:collapse;width:100%;margin-top:10px}
      th,td{border:1px solid #000;padding:3px 4px;vertical-align:top}th{background:#f2f2f2;text-align:center;vertical-align:middle}
      .c{text-align:center}.r{text-align:right;white-space:nowrap}.rj-program td{font-weight:700;background:#e5e5e5}.rj-kegiatan td{font-weight:700;background:#f2f2f2}
      tr{page-break-inside:avoid}.ttd{margin:24px 0 0 70%;text-align:center;line-height:1.5}</style></head><body>
      ${judul(y).map((t) => `<h4>${esc(t)}</h4>`).join('')}
      <table><thead><tr><th rowspan="3">Kode</th><th rowspan="3">Program / Kegiatan / Sub Kegiatan</th><th rowspan="3">Indikator Kinerja Program / Kegiatan / Sub Kegiatan</th><th rowspan="3">Lokasi</th><th colspan="3">Rencana Tahun ${y}</th>${y2 ? `<th colspan="2">Prakiraan Maju Tahun ${y2}</th>` : ''}</tr>
      <tr><th rowspan="2">Target Capaian Kinerja</th><th rowspan="2">Kebutuhan Dana / Pagu Indikatif (Rp)</th><th rowspan="2">Sumber Dana</th>${y2 ? '<th rowspan="2">Target Capaian Kinerja</th><th rowspan="2">Kebutuhan Dana / Pagu Indikatif (Rp)</th>' : ''}</tr><tr></tr></thead>
      <tbody>${body}<tr><td colspan="5" class="r"><b>JUMLAH</b></td><td class="r"><b>${fmt(tot1)}</b></td><td></td>${y2 ? `<td></td><td class="r"><b>${fmt(tot2)}</b></td>` : ''}</tr></tbody></table>
      <div class="ttd">Bengkalis, ......................................<br>KEPALA ${esc(inst)}<br><br><br><br><b><u>${esc(s.kepala_nama || '')}</u></b><br>${s.kepala_nip ? 'NIP. ' + esc(s.kepala_nip) : ''}</div>
      <script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
    w.document.close();
  }

  function exportXlsx(y) {
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    const rows = EP.renjaRows(y), y2 = nextYear(y);
    const head = ['Kode', 'Program / Kegiatan / Sub Kegiatan', 'Indikator Kinerja', 'Lokasi', `Target ${y}`, `Pagu Renja ${y} (Rp)`, 'Sumber Dana', `Pagu Matrik ${y} (Rp, acuan)`].concat(y2 ? [`Target ${y2}`, `Pagu ${y2} (Rp)`] : []);
    const aoa = judul(y).map((t) => [t]); aoa.push([], head);
    rows.forEach((r) => {
      const n = Math.max(1, r.inds.length);
      for (let k = 0; k < n; k++) {
        const i = r.inds[k];
        aoa.push([k ? '' : r.kode, k ? '' : r.uraian, i ? i.nama : '', k ? '' : r.lokasi, i ? i.t1 : '', k ? '' : Math.round(r.p1) || '', k ? '' : r.sumber, k ? '' : Math.round(r.acuan) || ''].concat(y2 ? [i ? i.t2 : '', k ? '' : Math.round(r.p2) || ''] : []));
      }
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [18, 60, 55, 20, 16, 18, 12, 20, 16, 18].map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Renja ' + y);
    XLSX.writeFile(wb, `Renja_${y}_${EP.stamp()}.xlsx`);
  }

  /* ================= MENU RENJA ================= */
  const R = { open: new Set(), init: false, q: '', lvl: '', tj: false, page: 1, scroll: 0 };
  const PAGE = 10; // jumlah program per halaman
  const LVL_ORDER = { program: 0, kegiatan: 1, subkegiatan: 2 };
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

  EP.views.renja = async function (view) {
    if (!EP.renjaReady()) return sqlBox(view, 'Renja');
    const y = EP.state.year, y2 = nextYear(y), canEdit = EP.canEdit(), L = EP.LEVEL_LABEL, C = EP.LEVEL_COLOR;
    if (!R.init) { R.init = true; EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => R.open.add(n.id)); }
    const dis = canEdit ? '' : ' disabled';
    const opt = (v, t, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${t}</option>`;
    view.innerHTML = `<div class="md-stack">
      <div class="md-card">
        <div class="md-filter">
          <div class="md-f"><label for="rj-y">Tahun</label><select class="md-in" id="rj-y">${EP.years().map((x) => opt(x, x, y)).join('')}</select></div>
          <div class="md-f grow"><label for="rj-q">Cari</label><input class="md-in" id="rj-q" placeholder="Kode / uraian / indikator" value="${esc(R.q)}"></div>
          <div class="md-f"><label for="rj-lvl">Tingkat</label><select class="md-in" id="rj-lvl">${opt('', 'Semua Tingkat', R.lvl)}${opt('program', 'Program', R.lvl)}${opt('kegiatan', 'Program s.d. Kegiatan', R.lvl)}</select></div>
          <div class="md-f"><span class="lb">Tinjauan</span><label class="md-chk"><input type="checkbox" id="rj-tj"${R.tj ? ' checked' : ''}> Pagu beda dengan Matrik</label></div>
        </div>
        <div class="md-btns">
          <button class="md-btn pri" id="rj-apply">Terapkan</button><button class="md-btn" id="rj-reset">Reset</button>
          <button class="md-btn ol" id="rj-xls">${EP.icon('download')} Export Excel</button><button class="md-btn ol" id="rj-prt">${EP.icon('print')} Cetak Renja</button>
          <button class="md-btn" id="rj-open" title="Buka semua">${EP.icon('expand')} Buka</button><button class="md-btn" id="rj-close" title="Tutup semua">${EP.icon('collapse')} Tutup</button>
          <div class="grow"></div>
          ${canEdit ? `<button class="md-btn" id="rj-copy" title="Isi pagu Renja yang masih kosong dengan pagu Matrik">${EP.icon('download')} Salin pagu Matrik</button>` : ''}
          ${canEdit ? `<button class="md-btn pri" id="rj-addprog">${EP.icon('plus')} Program</button>` : ''}
        </div>
      </div>
      <div class="md-card md-tbl-card">
        <div class="md-note" id="rj-stat" style="padding-bottom:0">Renja ${y}${y2 ? ` · prakiraan maju ${y2}` : ''}. Struktur, indikator, dan target sama dengan Matrik/Cascading (satu data). Pagu Renja diisi per sub kegiatan dan menjadi dasar PK; kolom Matrik hanya acuan.</div>
        <div class="sp-wrap" id="rj-wrap" style="margin-top:10px"><table class="sp-tbl sp-mx" id="rj-tbl"></table></div>
        <div class="md-foot"><span id="rj-count"></span><div class="md-pg"><button id="rj-prev">« Sebelumnya</button><b id="rj-pgn"></b><button id="rj-next">Selanjutnya »</button></div></div>
      </div></div>
      <div class="card isi-detail re-panel" id="rj-panel" style="display:none"></div>`;
    view.classList.add('re-layout');
    const wrap = view.querySelector('#rj-wrap'), tbl = view.querySelector('#rj-tbl'), stat = view.querySelector('#rj-stat');
    const say = (m, bad) => { stat.textContent = m; stat.classList.toggle('bad', !!bad); };

    const matchSet = () => {
      const q = R.q.trim().toLowerCase(); if (!q && !R.tj) return null; const keep = new Set();
      const diff = (n) => EP.isLeaf(n) ? (EP.renjaFallback(n, y) || EP.renjaEff(n, y) !== (n.paguTotal[y] || 0)) : false;
      EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => {
        const hit = (!q || [n.kode, n.nomenklatur, n.kinerja, ...n.inds.map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q))) && (!R.tj || diff(n));
        if (hit) EP.path(n).forEach((p) => keep.add(p.id));
      });
      return keep;
    };
    const head = () => `<thead><tr><th class="sp-kd">Kode</th><th>Program/Kegiatan/Sub Kegiatan</th><th class="n">Pagu Renja ${y} (Rp)</th><th class="sp-act"></th></tr></thead>`;
    const rowHtml = (n, d, open, hasKids, more, own) => {
      const leaf = EP.isLeaf(n), kid = CHILD[n.level], dis2 = dis;
      const tg = hasKids ? `<button class="sp-tg" data-tog="${n.id}" aria-label="Buka/tutup" title="${open ? 'Tutup' : 'Buka'}">${open ? '−' : '+'}</button>` : '<span class="sp-tgx"></span>';
      const inds = n.inds.length ? n.inds : [null];
      const acts = `<td class="sp-act"><div class="act-w">${canEdit && kid ? `<button class="sp-ab" data-add="${n.id}" title="Tambah ${L[kid]}">${EP.icon('plus')}</button>` : ''}</div></td>`;
      const sel = R.sel === n.id ? ' sel' : '';
      return `<tr class="l-${n.level}${sel}" data-id="${n.id}"><td class="sp-kd" style="padding-left:${10 + d * 22}px">${lines(d, more, own, 'name')}<div class="kd-w">${tg}<div>${EP.pill(n.level)}<div class="kd-c" title="${esc(n.kode || '')}">${esc(EP.kodeShort(n))}</div></div></div></td><td class="sp-u">${esc(nameOf(n))}</td><td class="n" data-sum="${n.id}|p1">${fmt(EP.renjaEff(n, y))}</td>${acts}</tr>`;
    };
    const chartDraw = () => {
      if (!view.querySelector('#rj-chart')) return;
      const pr = EP.flat((n) => n.level === 'program');
      const series = [{ name: `Pagu Matrik ${y} (acuan)`, color: '#7BA7F0', values: pr.map((p) => p.paguTotal[y] || 0) }, { name: `Pagu Renja ${y}`, color: '#2FB88A', values: pr.map((p) => EP.renjaEff(p, y)) }];
      if (y2) series.push({ name: `Prakiraan maju ${y2}`, color: '#F5B84B', values: pr.map((p) => EP.renjaEff(p, y2)) });
      EP.barChart(view.querySelector('#rj-chart'), { labels: pr.map((p) => p.kode || String(nameOf(p)).replace(/^Program\s+/i, '')), tips: pr.map((p) => (p.kode ? p.kode + ' ' : '') + nameOf(p)), series, title: 'Pagu per program' });
    };
    const draw = () => {
      const keep = matchSet(), out = [], lim = R.lvl ? LVL_ORDER[R.lvl] : 2;
      const walk = (n, d, more) => {
        const kidsAll = n.children.filter((c) => SCOPE.includes(c.level) && LVL_ORDER[c.level] <= lim);
        const kids = kidsAll.filter((c) => !keep || keep.has(c.id));
        const open = keep ? true : R.open.has(n.id);
        out.push(rowHtml(n, d, open, kidsAll.length > 0, more, open && kids.length > 0));
        if (open) kids.forEach((c, i) => walk(c, d + 1, more.concat(i < kids.length - 1)));
      };
      const pl = EP.flat((n) => n.level === 'program').filter((p) => !keep || keep.has(p.id));
      const pages = Math.max(1, Math.ceil(pl.length / PAGE)); R.page = Math.min(Math.max(1, R.page), pages);
      const pg = pl.slice((R.page - 1) * PAGE, R.page * PAGE);
      pg.forEach((p, i) => walk(p, 0, [i < pg.length - 1]));
      const progs = EP.flat((n) => n.level === 'program');
      const t1 = progs.reduce((a, p) => a + EP.renjaEff(p, y), 0), ta = progs.reduce((a, p) => a + (p.paguTotal[y] || 0), 0), t2 = y2 ? progs.reduce((a, p) => a + EP.renjaEff(p, y2), 0) : 0;
      const tot = `<tfoot><tr><td colspan="2">Jumlah</td><td class="n" id="rj-t1">${fmt(t1)}</td><td></td></tr></tfoot>`;
      tbl.innerHTML = head() + `<tbody>${out.join('') || `<tr><td colspan="4" class="re-empty">${keep ? 'Tidak ada baris yang cocok dengan filter.' : 'Belum ada program.'}</td></tr>`}</tbody>` + (out.length ? tot : '');
      wrap.scrollTop = R.scroll;
      const from = pl.length ? (R.page - 1) * PAGE + 1 : 0, to = Math.min(pl.length, R.page * PAGE);
      view.querySelector('#rj-count').textContent = `Menampilkan ${from}-${to} dari ${pl.length} program${keep ? ' (terfilter)' : ''}`;
      view.querySelector('#rj-pgn').textContent = `Halaman ${R.page} dari ${pages}`;
      view.querySelector('#rj-prev').disabled = R.page <= 1; view.querySelector('#rj-next').disabled = R.page >= pages;
    };
    const recalc = () => {
      tbl.querySelectorAll('[data-sum]').forEach((td) => {
        const [id, k] = td.dataset.sum.split('|'), n = EP.model.byId.get(+id); if (!n) return;
        if (k === 'p1') td.textContent = fmt(EP.renjaEff(n, y)); else if (k === 'p2') td.textContent = fmt(EP.renjaEff(n, y2));
        else if (k === 'd') { const dif = EP.renjaEff(n, y) - (n.paguTotal[y] || 0); td.textContent = dif ? (dif > 0 ? '+' : '−') + fmt(Math.abs(dif)) : ''; td.style.color = dif > 0 ? '#b42318' : '#0E7A4F'; }
      });
      const progs = EP.flat((n) => n.level === 'program'), t1 = progs.reduce((a, p) => a + EP.renjaEff(p, y), 0), ta = progs.reduce((a, p) => a + (p.paguTotal[y] || 0), 0);
      const s1 = tbl.querySelector('#rj-t1'), s2 = tbl.querySelector('#rj-t2'), sd = tbl.querySelector('#rj-td');
      chartDraw(); if (s1) s1.textContent = fmt(t1); if (s2) s2.textContent = fmt(progs.reduce((a, p) => a + EP.renjaEff(p, y2), 0)); if (sd) sd.textContent = t1 - ta ? fmt(Math.abs(t1 - ta)) : '';
    };
    tbl.addEventListener('mouseover', (e) => { const tr = e.target.closest('tr[data-id]'); const id = tr ? tr.dataset.id : null; if (tbl._hv === id) return; tbl._hv = id; tbl.querySelectorAll('tr.hv').forEach((r) => r.classList.remove('hv')); if (id) tbl.querySelectorAll(`tr[data-id="${id}"]`).forEach((r) => r.classList.add('hv')); });
    tbl.addEventListener('mouseleave', () => { tbl._hv = null; tbl.querySelectorAll('tr.hv').forEach((r) => r.classList.remove('hv')); });
    const flash = (el, ok) => { el.classList.add(ok ? 'saved' : 'err'); setTimeout(() => el.classList.remove('saved', 'err'), 900); };

    tbl.addEventListener('focusin', (e) => { if (e.target.matches('.re-num')) e.target.select(); });
    tbl.addEventListener('input', (e) => { const t = e.target; if (t.matches('.re-num')) { const d = num(t.value); t.value = d ? d.toLocaleString('id-ID') : ''; } });
    tbl.addEventListener('change', (e) => {
      const t = e.target; if (!t.matches('.re-in')) return;
      const n = EP.model.byId.get(+t.dataset.id), k = t.dataset.k; if (!n) return;
      queue(async () => {
        try {
          let extra;
          if (k === 'p1' || k === 'p2') { const yy = k === 'p1' ? y : y2, pr = Object.assign({}, n.pagu_renja); if (t.value.trim() === '') delete pr[yy]; else pr[yy] = num(t.value); extra = { pagu_renja: pr }; }
          else extra = { [k]: t.value };
          await EP.api('node_save', nodePayload(n, extra));
          if (extra.pagu_renja) n.pagu_renja = extra.pagu_renja; else n[k] = t.value.trim() || null;
          flash(t, true); recalc(); say('Tersimpan.');
        } catch (err) { flash(t, false); say(err.message, true); }
      });
    });
    tbl.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) { if (e.target.closest('a,input,select,textarea')) return; const tr = e.target.closest('.md-pill') && e.target.closest('tr[data-id]'); const n0 = tr && EP.model.byId.get(+tr.dataset.id); if (n0) { R.sel = n0.id; R.scroll = wrap.scrollTop; draw(); drawPanel(); } return; }
      if (b.dataset.tog) { const id = +b.dataset.tog; R.open.has(id) ? R.open.delete(id) : R.open.add(id); R.scroll = wrap.scrollTop; draw(); return; }
      const n = EP.model.byId.get(+(b.dataset.detail || b.dataset.edit || b.dataset.add || b.dataset.del)); if (!n) return;
      if (b.dataset.detail) return EP.views.editNode(n, null, { canEdit: false });
      if (b.dataset.edit) return EP.views.editNode(n, null, { canEdit, onDelete: canEdit ? () => delRow(n) : null });
      if (b.dataset.del) return delRow(n);
      if (b.dataset.add) return addRow(n);
    });
    const delRow = async (n) => {
      const desc = EP.flat().filter((x) => EP.path(x).includes(n)).length - 1;
      if (!confirm(`Hapus "${nameOf(n)}"${desc ? ` beserta ${desc} turunannya` : ''}? Ini juga menghapusnya dari Matrik. Tidak dapat dibatalkan.`)) return;
      try { await EP.api('node_delete', { id: n.id }); const mr = document.querySelector('#modal-root'); if (mr) mr.innerHTML = ''; EP.toast('Dihapus'); await EP.refresh(); } catch (err) { EP.toast(err.message, true); }
    };
    const addRow = (par) => {
      const lv = CHILD[par.level], pk = par.level !== 'sasaran' && par.kode ? par.kode + '.' : '';
      const have = new Set(par.children.map((c) => c.kode));
      const cand = (EP.state.master || []).filter((m) => m.level === lv && (!pk || m.kode.startsWith(pk)) && !have.has(m.kode)).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
      EP.modal({
        title: `Tambah ${L[lv]} di ${esc(String(nameOf(par)).slice(0, 80))}`,
        body: `${cand.length ? `<div class="field"><label>Pilih dari Master</label><select class="input" id="ad-m"><option value="">— ketik manual di bawah —</option>${cand.map((m, i) => `<option value="${i}">${esc(m.kode + ' – ' + m.nomenklatur)}</option>`).join('')}</select></div>` : ''}
          <div class="field"><label>Kode</label><input class="input mono" id="ad-k" value="${esc(pk)}"></div>
          <div class="field"><label>Nomenklatur</label><textarea class="input" id="ad-n" rows="2"></textarea></div>
          <div class="err" id="ad-e"></div><p class="muted" style="font-size:12.5px">Baris baru otomatis muncul juga di Matrik dan Cascading. Indikator, target, dan pagu diisi setelahnya.</p>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ad-ok">Tambah</button>',
        onMount: (m) => {
          const $ = (s) => m.el.querySelector(s);
          if ($('#ad-m')) $('#ad-m').onchange = () => { const v = $('#ad-m').value; if (v === '') return; $('#ad-k').value = cand[+v].kode; $('#ad-n').value = cand[+v].nomenklatur; };
          $('#ad-ok').onclick = async () => {
            const kode = $('#ad-k').value.trim(), nom = $('#ad-n').value.trim();
            if (!kode || !nom) { $('#ad-e').textContent = 'Kode dan nomenklatur wajib diisi.'; return; }
            try {
              const mm = (EP.state.master || []).find((x) => x.level === lv && x.kode === kode);
              const r = await EP.api('node_save', { level: lv, parent_id: par.id, kode, nomenklatur: nom, kinerja: nom, pj: mm && mm.pj ? mm.pj : '', pagu: {}, urutan: par.children.length + 1, catatan: '' });
              if (mm) for (let k = 0; k < (mm.inds || []).length; k++) { const i = mm.inds[k]; await EP.api('ind_save', { node_id: r.id, nama: i.nama, satuan: i.satuan || '', jenis: i.jenis || null, formula: i.formula || '', baseline: '', targets: {}, urutan: k + 1 }); }
              R.open.add(par.id); R.open.add(r.id); m.close(); EP.toast('Baris ditambahkan'); await EP.refresh();
            } catch (err) { $('#ad-e').textContent = err.message; }
          };
        }
      });
    };
    const ap = view.querySelector('#rj-addprog');
    if (ap) ap.onclick = () => {
      const sas = EP.flat((n) => n.level === 'sasaran');
      if (!sas.length) return EP.toast('Belum ada Sasaran DLH. Buat dulu di Pengisian Cascading, karena program harus berinduk pada sasaran.', true);
      if (sas.length === 1) return addRow(sas[0]);
      EP.modal({
        title: 'Tambah Program', body: `<div class="field"><label>Induk (Sasaran DLH)</label><select class="input" id="rj-sas">${sas.map((x) => `<option value="${x.id}">${esc(String(EP.title(x)).slice(0, 120))}</option>`).join('')}</select></div>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="rj-sas-ok">Lanjut</button>',
        onMount: (m) => { m.el.querySelector('#rj-sas-ok').onclick = () => { const id = +m.el.querySelector('#rj-sas').value; m.close(); addRow(EP.model.byId.get(id)); }; }
      });
    };
    const apply = () => { R.q = view.querySelector('#rj-q').value; R.lvl = view.querySelector('#rj-lvl').value; R.tj = view.querySelector('#rj-tj').checked; R.page = 1; R.scroll = 0; draw(); };
    view.querySelector('#rj-apply').onclick = apply;
    view.querySelector('#rj-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
    view.querySelector('#rj-reset').onclick = () => { R.q = ''; R.lvl = ''; R.tj = false; R.page = 1; R.scroll = 0; view.querySelector('#rj-q').value = ''; view.querySelector('#rj-lvl').value = ''; view.querySelector('#rj-tj').checked = false; draw(); };
    view.querySelector('#rj-prev').onclick = () => { R.page--; R.scroll = 0; draw(); };
    view.querySelector('#rj-next').onclick = () => { R.page++; R.scroll = 0; draw(); };
    view.querySelector('#rj-y').onchange = (e) => { EP.state.year = e.target.value; const ys = document.querySelector('#year-sel'); if (ys) ys.value = e.target.value; EP.buildModel(); EP.route(); };
    view.querySelector('#rj-open').onclick = () => { EP.flat((n) => SCOPE.includes(n.level)).forEach((n) => R.open.add(n.id)); draw(); };
    view.querySelector('#rj-close').onclick = () => { R.open.clear(); draw(); };
    view.querySelector('#rj-xls').onclick = () => exportXlsx(y);
    view.querySelector('#rj-prt').onclick = () => printIt(y);
    const cp = view.querySelector('#rj-copy');
    if (cp) cp.onclick = async () => {
      const subs = EP.flat((n) => EP.isLeaf(n) && SCOPE.includes(n.level)), yrs = [y].concat(y2 ? [y2] : []);
      const todo = subs.filter((n) => yrs.some((yy) => EP.renjaVal(n, yy) == null && +(n.pagu && n.pagu[yy])));
      if (!todo.length) return EP.toast('Tidak ada pagu Renja kosong yang bisa diisi dari pagu Matrik.');
      if (!confirm(`Isi pagu Renja yang masih kosong (tahun ${yrs.join(' & ')}) dari pagu Matrik pada ${todo.length} baris? Nilai yang sudah diisi tidak diubah.`)) return;
      cp.disabled = true;
      try {
        for (const n of todo) { const pr = Object.assign({}, n.pagu_renja); yrs.forEach((yy) => { if (EP.renjaVal(n, yy) == null && +(n.pagu && n.pagu[yy])) pr[yy] = +n.pagu[yy]; }); await EP.api('node_save', nodePayload(n, { pagu_renja: pr })); }
        EP.toast(`${todo.length} baris diisi`); await EP.refresh();
      } catch (err) { EP.toast(err.message, true); cp.disabled = false; }
    };
    wrap.addEventListener('scroll', () => { R.scroll = wrap.scrollTop; });
    const closePanel = () => { R.sel = null; drawPanel(); draw(); };
    const drawPanel = () => {
      const panel = view.querySelector('#rj-panel'), n = R.sel && EP.model.byId.get(R.sel);
      if (!n) { panel.style.display = 'none'; view.classList.remove('re-open'); return; }
      const leaf = EP.isLeaf(n), ed = canEdit, ys = [y].concat(y2 ? [y2] : []);
      view.classList.add('re-open'); panel.style.display = '';
      const inds = n.inds.length ? n.inds.map((i) => `<tr><td>${esc(i.nama)}</td>${ys.map((yy) => `<td class="c">${esc(withUnit((i.targets || {})[yy], i.satuan))}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${1 + ys.length}" class="muted">Belum ada indikator</td></tr>`;
      const fld = (id, label, val, extra) => `<div class="field"><label>${label}</label><input class="input ${extra || ''}" id="${id}" value="${esc(val)}"${ed ? '' : ' disabled'}></div>`;
      panel.innerHTML = `<div class="card-h"><h3 style="font-size:16px;font-weight:700;color:${C[n.level]};margin:0">${L[n.level]}</h3><div class="spacer"></div><button class="btn sm re-bt green" id="rjp-x">← Kembali ke daftar</button></div>
        <div class="card-b"><div class="ra-head"><b>${esc(kodeOf(n))}</b> ${esc(nameOf(n))}</div>
          <table class="rjp-t"><thead><tr><th>Indikator Kinerja</th>${ys.map((yy) => `<th class="c">Target ${yy}</th>`).join('')}</tr></thead><tbody>${inds}</tbody></table>
          <div class="rjp-g">${ys.map((yy) => `<div class="field"><label>Pagu Matrik ${yy} (acuan)</label><input class="input" value="${fmt(n.paguTotal[yy] || 0)}" disabled></div>`).join('')}
            ${ys.map((yy, k) => leaf ? fld('rjp-p' + k, `Pagu Renja ${yy} (Rp)`, EP.renjaVal(n, yy) != null ? fmt(EP.renjaVal(n, yy)) : '', 're-num') : `<div class="field"><label>Pagu Renja ${yy} (jumlah turunan)</label><input class="input" value="${fmt(EP.renjaEff(n, yy))}" disabled></div>`).join('')}</div>
          ${leaf ? `<div class="rjp-g">${fld('rjp-lok', 'Lokasi', n.lokasi || '')}${fld('rjp-sum', 'Sumber Dana', n.sumber_dana || '')}</div>${EP.renjaFallback(n, y) ? '<p class="re-warn" style="font-weight:500">Pagu Renja kosong → PK memakai pagu Matrik.</p>' : ''}` : '<p class="muted" style="font-size:12.5px">Pagu program dan kegiatan adalah jumlah sub kegiatan di bawahnya; isi pagu pada sub kegiatan.</p>'}
          <div class="err" id="rjp-err"></div></div>
        <div class="isi-foot"><span style="flex:1"></span>${ed ? '<button class="btn" id="rjp-mx" title="Ubah indikator, target, nomenklatur, rencana aksi; juga tempat tombol Hapus">Edit Matrik…</button>' : ''}${ed && leaf ? '<button class="btn primary" id="rjp-sv">Simpan</button>' : ''}</div>`;
      panel.querySelector('#rjp-x').onclick = closePanel;
      panel.querySelectorAll('.re-num').forEach((i) => i.addEventListener('input', () => { const d = num(i.value); i.value = d ? d.toLocaleString('id-ID') : ''; }));
      const mx = panel.querySelector('#rjp-mx'); if (mx) mx.onclick = () => EP.views.editNode(n, null, { canEdit, onDelete: () => delRow(n) });
      const sv = panel.querySelector('#rjp-sv');
      if (sv) sv.onclick = () => queue(async () => {
        const er = panel.querySelector('#rjp-err'); er.textContent = ''; sv.disabled = true;
        try {
          const pr = Object.assign({}, n.pagu_renja);
          ys.forEach((yy, k) => { const v = panel.querySelector('#rjp-p' + k).value.trim(); if (v === '') delete pr[yy]; else pr[yy] = num(v); });
          await EP.api('node_save', nodePayload(n, { pagu_renja: pr, lokasi: panel.querySelector('#rjp-lok').value, sumber_dana: panel.querySelector('#rjp-sum').value }));
          EP.toast('Tersimpan'); await EP.refresh();
        } catch (e2) { er.textContent = e2.message; sv.disabled = false; }
      });
    };
    draw(); chartDraw(); drawPanel();
  };
})();
