/* e-planner — Menu Data: tabel data dukung (dari file Excel/Word) disimpan apa adanya per file & sheet */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const TB = 'ep_data_tabel';
  const D = { list: null, err: '', sel: null, sheet: null, q: '', limit: 300, open: new Set(), cache: new Map() };
  (EP.navReset = EP.navReset || {}).data = () => { D.q = ''; D.limit = 300; };

  /* ===================== PARSER (Excel & Word → grid) ===================== */
  // sel grid: { v: teks, c: colspan, r: rowspan, n: 1 bila angka (rata kanan) } ; sel tertutup gabungan = null
  const isNumTxt = (s) => /^-?[\d.,]+%?$/.test(String(s).trim()) && /\d/.test(s);
  const fmtNum = (v, w, z) => {
    z = String(z || '');
    if (/%/.test(z) || /%$/.test(w || '')) { const d = (String(w || '').match(/[.,](\d+)%/) || [, ''])[1].length; return (v * 100).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%'; }
    const m = String(w || '').match(/\.(\d+)/), dec = m ? m[1].length : (Number.isInteger(v) ? 0 : Math.min(4, (String(v).split('.')[1] || '').length));
    return v.toLocaleString('id-ID', { minimumFractionDigits: /0\.0/.test(z) ? dec : 0, maximumFractionDigits: dec, useGrouping: /#,##|,0/.test(z) || Math.abs(v) >= 1e5 });
  };
  const fmtDate = (d) => (d instanceof Date && !isNaN(d) ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() : '');
  const cellTxt = (c) => {
    if (!c || c.v == null || c.v === '') return '';
    if (c.t === 'd' || c.v instanceof Date) return fmtDate(c.v instanceof Date ? c.v : new Date(c.v));
    if (c.t === 'n') return fmtNum(c.v, c.w, c.z);
    if (c.t === 'b') return c.v ? 'Ya' : 'Tidak';
    if (c.t === 'e') return '';
    return String(c.w != null ? c.w : c.v).replace(/\r/g, '').trim();
  };
  const kodeOf = (s) => { const m = String(s || '').match(/(\d+(?:\.\d+)+(?:\.[a-z])?)/i); return m ? m[1] : ''; };

  // dari matriks teks + daftar gabungan → grid berbingkai (judul, kepala, isi, catatan)
  function finish(cells, merges, meta) {
    const R = cells.length, C = R ? Math.max(...cells.map((r) => r.length)) : 0;
    const cov = Array.from({ length: R }, () => Array(C).fill(0));
    const spans = new Map();
    merges.forEach((m) => {
      if (m.r0 >= R || m.c0 >= C) return;
      const r1 = Math.min(m.r1, R - 1), c1 = Math.min(m.c1, C - 1);
      spans.set(m.r0 + ',' + m.c0, { r: r1 - m.r0 + 1, c: c1 - m.c0 + 1 });
      for (let r = m.r0; r <= r1; r++) for (let c = m.c0; c <= c1; c++) if (r !== m.r0 || c !== m.c0) cov[r][c] = 1;
    });
    // pangkas baris & kolom kosong di tepi
    const used = (r, c) => !cov[r][c] && cells[r][c] && cells[r][c].v !== '';
    let rows = [...Array(R).keys()].filter((r) => [...Array(C).keys()].some((c) => used(r, c)));
    if (!rows.length) return null;
    const r0 = rows[0], r1 = rows[rows.length - 1];
    let cs = [...Array(C).keys()].filter((c) => { for (let r = r0; r <= r1; r++) if (used(r, c)) return true; return false; });
    let c0 = cs[0], c1 = cs[cs.length - 1];
    // perluas batas agar gabungan yang dimulai di dalam tetap utuh
    spans.forEach((s, k) => { const [r, c] = k.split(',').map(Number); if (r >= r0 && r <= r1 && c >= c0 && c <= c1) { c1 = Math.max(c1, Math.min(C - 1, c + s.c - 1)); } });
    const grid = [];
    for (let r = r0; r <= r1; r++) {
      const row = [];
      for (let c = c0; c <= c1; c++) {
        if (cov[r][c]) { row.push(null); continue; }
        const x = cells[r][c] || { v: '' }, s = spans.get(r + ',' + c) || { r: 1, c: 1 };
        const o = { v: x.v || '' };
        const rs = Math.min(s.r, r1 - r + 1), cspan = Math.min(s.c, c1 - c + 1);
        if (rs > 1) o.r = rs; if (cspan > 1) o.c = cspan;
        if (x.n) o.n = 1; if (x.b) o.b = 1;
        row.push(o);
      }
      grid.push(row);
    }
    // baris kosong (tanpa isi & tidak tertutup gabungan) dibuang
    for (let i = grid.length - 1; i >= 0; i--) if (grid[i].every((x) => x && x.v === '' && !x.r)) grid.splice(i, 1);
    if (!grid.length) return null;
    const anchors = (row) => row.filter((x) => x && x.v !== '');
    const full = grid[0].length;
    const isTitle = (row) => { const a = anchors(row); return a.length === 1 && row.filter((x) => x).length <= Math.max(2, Math.ceil(full / 2)) && !row.some((x) => x && x.r > 1); };
    const judul = [];
    while (grid.length && (isTitle(grid[0]) || !anchors(grid[0]).length)) { const a = anchors(grid.shift()); if (a.length) judul.push(a[0].v); }
    const foot = [];
    while (grid.length > 1 && (isTitle(grid[grid.length - 1]) || !anchors(grid[grid.length - 1]).length) && !grid[grid.length - 1].some((x) => x === null)) { const a = anchors(grid.pop()); if (a.length) foot.unshift(a[0].v); }
    if (!grid.length) return null;
    // kepala tabel: baris pertama + yang tertutup rowspan-nya, ditambah baris nomor kolom (1,2,3,…)
    let hEnd = 1; grid[0].forEach((x) => { if (x && x.r) hEnd = Math.max(hEnd, x.r); });
    for (let i = 1; i < hEnd && i < grid.length; i++) grid[i].forEach((x) => { if (x && x.r) hEnd = Math.max(hEnd, i + x.r); });
    hEnd = Math.min(hEnd, Math.max(1, grid.length - 1));
    const numRow = (row) => { const a = anchors(row); return a.length >= 3 && a.every((x) => /^\(?\d{1,2}\)?$/.test(String(x.v).trim())); };
    if (grid[hEnd] && numRow(grid[hEnd])) hEnd++;
    for (let i = 0; i < hEnd; i++) grid[i].forEach((x) => { if (x) { x.h = 1; delete x.n; } });
    return Object.assign({ judul, foot, head: hEnd, grid, nrow: grid.length - hEnd, ncol: full }, meta);
  }

  function parseXlsx(buf, fname) {
    const wb = XLSX.read(buf, { type: 'array', cellDates: true, cellNF: true, cellStyles: false });
    const out = [];
    wb.SheetNames.forEach((sn, si) => {
      const ws = wb.Sheets[sn]; if (!ws || !ws['!ref']) return;
      if (wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets[si] && wb.Workbook.Sheets[si].Hidden) return;
      const rg = XLSX.utils.decode_range(ws['!ref']);
      const cells = [];
      for (let r = 0; r <= rg.e.r; r++) {
        const row = [];
        for (let c = 0; c <= rg.e.c; c++) {
          const x = ws[XLSX.utils.encode_cell({ r, c })];
          const v = cellTxt(x);
          row.push({ v, n: x && (x.t === 'n' || (x.t === 's' && isNumTxt(v))) ? 1 : 0 });
        }
        cells.push(row);
      }
      const merges = (ws['!merges'] || []).map((m) => ({ r0: m.s.r, c0: m.s.c, r1: m.e.r, c1: m.e.c }));
      const t = finish(cells, merges, { sheet: sn });
      if (t) { t.kode = kodeOf(t.judul[0]) || kodeOf(sn); out.push(t); }
    });
    return out;
  }

  // Word (.docx): baca word/document.xml, setiap tabel + paragraf sebelum (judul) & sesudahnya (catatan)
  function parseDocx(buf, fname) {
    const cfb = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    const ix = cfb.FullPaths.findIndex((x) => /(^|\/)word\/document\.xml$/i.test(x)), ent = ix >= 0 ? cfb.FileIndex[ix] : null; if (!ent) throw new Error(fname + ': bukan dokumen Word (.docx) yang valid.');
    const xml = new TextDecoder('utf-8').decode(ent.content);
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const kids = (el, n) => [...el.childNodes].filter((x) => x.namespaceURI === W && x.localName === n);
    const txt = (el) => [...el.getElementsByTagNameNS(W, 'p')].map((p) => [...p.getElementsByTagNameNS(W, '*')].map((x) => (x.localName === 't' ? x.textContent : x.localName === 'tab' ? ' ' : x.localName === 'br' ? '\n' : '')).join('')).join('\n').trim();
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    const out = []; let pre = [];
    const blocks = [...body.childNodes].filter((x) => x.namespaceURI === W && (x.localName === 'p' || x.localName === 'tbl'));
    blocks.forEach((b, bi) => {
      if (b.localName === 'p') { const t = txt({ getElementsByTagNameNS: () => [b] }); if (t) pre.push(t); return; }
      const cells = [], merges = [], vopen = {};
      kids(b, 'tr').forEach((tr, r) => {
        const row = []; let c = 0;
        kids(tr, 'tc').forEach((tc) => {
          const pr = kids(tc, 'tcPr')[0];
          const gs = pr && kids(pr, 'gridSpan')[0], span = gs ? +gs.getAttributeNS(W, 'val') || 1 : 1;
          const vm = pr && kids(pr, 'vMerge')[0], vmv = vm ? (vm.getAttributeNS(W, 'val') || 'continue') : null;
          const v = txt(tc);
          if (vmv === 'continue' && vopen[c]) { vopen[c].r1 = r; for (let k = 0; k < span; k++) row[c + k] = { v: '' }; }
          else {
            row[c] = { v, n: isNumTxt(v) ? 1 : 0 };
            for (let k = 1; k < span; k++) row[c + k] = { v: '' };
            const m = { r0: r, c0: c, r1: r, c1: c + span - 1 };
            if (vmv === 'restart') vopen[c] = m; else delete vopen[c];
            if (span > 1 || vmv === 'restart') merges.push(m);
          }
          c += span;
        });
        cells.push(row.map((x) => x || { v: '' }));
      });
      // paragraf setelah tabel sampai tabel berikutnya = catatan
      const after = [];
      for (let j = bi + 1; j < blocks.length && blocks[j].localName === 'p'; j++) { const t = txt({ getElementsByTagNameNS: () => [blocks[j]] }); if (t) after.push(t); }
      const t = finish(cells, merges, {});
      if (t) {
        t.judul = pre.concat(t.judul); t.foot = t.foot.concat(after);
        const base = fname.replace(/\.docx$/i, '').replace(/_/g, ' ');
        t.sheet = out.length ? 'Tabel ' + (out.length + 1) : 'Tabel';
        t.kode = kodeOf(base) || kodeOf(t.judul.join(' '));
        out.push(t);
      }
      pre = [];
    });
    return out;
  }

  const cleanName = (n) => n.replace(/^[0-9a-f]{8}-/i, '').replace(/\.(xlsx|xls|docx)$/i, '').replace(/[_]+/g, ' ').replace(/\s*\.+\s*$/, '').replace(/\s+/g, ' ').trim();
  const grupOf = (n) => {
    const s = n.toUpperCase();
    if (/TALING|TATA LINGKUNGAN/.test(s)) return 'Bidang Tata Lingkungan';
    if (/PPKLH/.test(s)) return 'Bidang PPKLH';
    if (/PSLB3/.test(s)) return 'Bidang PSLB3';
    if (/TPKLH/.test(s)) return 'Bidang TPKLH';
    if (/^IKK/.test(s)) return 'IKK (LPPD)';
    if (/STATISTIK SEKTORAL|DSSD/.test(s)) return 'Statistik Sektoral';
    if (/^TABEL/.test(s)) return 'Tabel Renstra (Gambaran Pelayanan)';
    return 'Lainnya';
  };
  EP.dsParseFile = async function (file) {
    const buf = await file.arrayBuffer(), name = file.name;
    const tabs = /\.docx$/i.test(name) ? parseDocx(buf, cleanName(name)) : /\.xlsx?$/i.test(name) ? parseXlsx(buf, name) : [];
    const f = cleanName(name);
    return tabs.map((t, i) => Object.assign(t, { file: f, grup: grupOf(f), urut: i + 1 }));
  };

  /* ===================== DATA ===================== */
  async function loadList() {
    const { data, error } = await EP.sb.from(TB).select('id,grup,file,sheet,kode,judul,urut,nrow,ncol,updated_at').order('grup').order('file').order('urut');
    if (error) { D.list = null; D.err = error.message; return; }
    const GO = ['Bidang Tata Lingkungan', 'Bidang PPKLH', 'Bidang PSLB3', 'Bidang TPKLH', 'IKK (LPPD)', 'Tabel Renstra (Gambaran Pelayanan)', 'Statistik Sektoral', 'Lainnya'];
    const gi = (g) => { const i = GO.indexOf(g); return i < 0 ? 99 : i; };
    D.list = (data || []).sort((a, b) => gi(a.grup) - gi(b.grup) || a.grup.localeCompare(b.grup) || a.file.localeCompare(b.file, 'id', { numeric: true }) || a.urut - b.urut); D.err = '';
  }
  async function loadOne(id) {
    if (D.cache.has(id)) return D.cache.get(id);
    const { data, error } = await EP.sb.from(TB).select('*').eq('id', id).single();
    if (error) throw new Error(error.message);
    const t = Object.assign({}, data, data.data || {}); delete t.data; // kolom "data" berisi {judul, foot, head, grid[, blank]}
    // format kosong: kepala tabel saja + sejumlah baris isian kosong sesuai pola kolom
    if (t.blank && t.blank.rows) { const tpl = t.blank.tpl && t.blank.tpl.length ? t.blank.tpl : Array(t.ncol || 1).fill(1); for (let i = 0; i < t.blank.rows; i++) t.grid.push(tpl.map((c) => (c > 1 ? { v: '', c } : { v: '' }))); }
    D.cache.set(id, t); return t;
  }

  /* ===================== TAMPILAN ===================== */
  const CSS = `<style>
  .dt-lay{display:grid;grid-template-columns:300px minmax(0,1fr);gap:16px;align-items:start}
  .dt-side{position:sticky;top:84px;max-height:calc(100vh - 110px);display:flex;flex-direction:column}
  .dt-side .card-b{overflow:auto;padding:6px 0}
  .dt-g{padding:10px 14px 4px;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--primary)}
  .dt-f{display:flex;gap:8px;align-items:flex-start;width:100%;border:0;background:none;text-align:left;padding:7px 14px;cursor:pointer;font:inherit;font-size:13px;border-left:3px solid transparent;color:var(--ink)}
  .dt-f:hover{background:var(--m-hover)}.dt-f.on{background:var(--primary-tint);border-left-color:var(--primary);font-weight:600}
  .dt-f small{margin-left:auto;color:var(--muted);font-weight:400;white-space:nowrap}
  .dt-f svg{width:15px;height:15px;flex:none;margin-top:2px;color:var(--muted)}
  .dt-tabs{display:flex;gap:4px;flex-wrap:wrap;padding:10px 16px 0;border-bottom:1px solid var(--line-2)}
  .dt-tab{border:1px solid var(--line-2);border-bottom:0;background:#F6F7FB;border-radius:6px 6px 0 0;padding:6px 12px;font-size:12.5px;cursor:pointer;color:var(--ink-2);margin-bottom:-1px}
  .dt-tab.on{background:#fff;color:var(--primary-ink);font-weight:700;border-color:var(--line);box-shadow:inset 0 3px 0 var(--primary)}
  .dt-bar{display:flex;gap:8px;align-items:center;padding:12px 16px;flex-wrap:wrap}
  .dt-bar .input{height:32px;width:260px}
  .dt-jdl{padding:4px 16px 10px;text-align:center}.dt-jdl div{font-weight:700;font-size:14px;line-height:1.4}.dt-jdl div+div{font-weight:600;font-size:13px}
  .dt-wrap{overflow:auto;max-height:calc(100vh - 300px);margin:0 16px;border:1px solid var(--line);border-radius:6px}
  table.dt-t{border-collapse:collapse;font-size:12.5px;min-width:100%}
  .dt-t th,.dt-t td{border:1px solid #CBD2DE;padding:5px 8px;vertical-align:top;white-space:pre-line}.dt-t td{min-width:56px;max-width:420px;height:28px;box-sizing:border-box}
  .dt-t th{background:color-mix(in srgb,var(--primary) 10%,#fff);font-weight:700;text-align:center;vertical-align:middle;position:sticky;z-index:1}
  .dt-t td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  .dt-t tr.hit td{background:#FFF7D6}
  .dt-foot{padding:10px 16px 16px;font-size:12.5px;color:var(--ink-2);white-space:pre-line}
  .dt-more{text-align:center;padding:10px}
  .dt-empty{padding:40px 24px;text-align:center;color:var(--muted)}
  @media (max-width:1100px){.dt-lay{grid-template-columns:1fr}.dt-side{position:static;max-height:none}}
  </style>`;
  const ICF = (x) => /\.docx|^tabel|^ikk/i.test(x) ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/></svg>';

  const tableHtml = (t, q, limit) => {
    const ql = (q || '').trim().toLowerCase();
    const head = t.grid.slice(0, t.head), body = t.grid.slice(t.head);
    // hitung posisi lengket (sticky) baris kepala
    const tr = (row, isH, hit) => `<tr${hit ? ' class="hit"' : ''}>${row.map((x) => x ? `<${isH ? 'th' : 'td'}${x.c ? ` colspan="${x.c}"` : ''}${x.r ? ` rowspan="${x.r}"` : ''}${!isH && x.n ? ' class="n"' : ''}${x.b && !isH ? ' style="font-weight:700"' : ''}>${esc(x.v)}</${isH ? 'th' : 'td'}>` : '').join('')}</tr>`;
    let rows = body, info = '';
    if (ql) {
      // cari: tampilkan baris yang memuat kata kunci (baris dengan rowspan dipecah agar tetap utuh)
      rows = body.filter((row) => row.some((x) => x && String(x.v).toLowerCase().includes(ql)));
      rows = rows.map((row) => row.map((x) => (x && x.r ? Object.assign({}, x, { r: undefined }) : x)));
      info = `${rows.length} baris cocok`;
    }
    const shown = rows.slice(0, limit);
    // rowspan yang terpotong batas tampilan
    if (shown.length < rows.length) shown.forEach((row, i) => row.forEach((x) => { if (x && x.r && i + x.r > shown.length) x.r = shown.length - i; }));
    return { html: `<table class="dt-t"><thead>${head.map((r) => tr(r, true)).join('')}</thead><tbody>${shown.map((r) => tr(r, false, !!ql)).join('') || `<tr><td colspan="${t.ncol}" class="muted" style="text-align:center;padding:18px">${ql ? 'Tidak ada baris yang cocok.' : 'Tidak ada baris data.'}</td></tr>`}</tbody></table>`, more: rows.length - shown.length, info };
  };

  EP.dsTableHtml = tableHtml;
  EP.views.data = async function (view) {
    const ed = EP.canEdit(), adm = EP.can('admin');
    if (D.list === null) { view.innerHTML = '<div class="card card-b">Memuat data…</div>'; await loadList(); }
    // pertama kali (tabel masih kosong): isi otomatis format tabel dari file data dukung (kepala tabel + baris isian kosong)
    if (D.list && !D.list.length && ed && !D.seeded) {
      D.seeded = true; view.innerHTML = '<div class="card card-b">Menyiapkan format tabel data…</div>';
      try {
        const rows = await fetch('assets/data/data-format.json?v=1').then((r) => r.json());
        for (let i = 0; i < rows.length; i += 20) { const { error } = await EP.sb.from(TB).insert(rows.slice(i, i + 20)); if (error) throw new Error(error.message); }
        await loadList(); EP.toast(rows.length + ' format tabel data disiapkan');
      } catch (e) { EP.toast('Gagal menyiapkan format: ' + e.message, true); }
    }
    if (D.list === null) {
      view.innerHTML = `<div class="card"><div class="card-h"><h3>Data</h3></div><div class="card-b"><p>Tabel <code>${TB}</code> belum tersedia di database.</p><p class="muted">${esc(D.err)}</p></div></div>`;
      return;
    }
    const files = []; const byF = new Map();
    D.list.forEach((x) => { const k = x.grup + '|' + x.file; if (!byF.has(k)) { const o = { k, grup: x.grup, file: x.file, sheets: [] }; byF.set(k, o); files.push(o); } byF.get(k).sheets.push(x); });
    if (!D.sel || !byF.has(D.sel)) D.sel = files[0] ? files[0].k : null;
    const F = D.sel && byF.get(D.sel);
    if (F && !F.sheets.some((s) => s.id === D.sheet)) D.sheet = F.sheets[0].id;
    let g0 = '';
    const side = files.map((f) => { const h = f.grup !== g0 ? `<div class="dt-g">${esc(f.grup)}</div>` : ''; g0 = f.grup; return h + `<button class="dt-f${f.k === D.sel ? ' on' : ''}" data-f="${esc(f.k)}">${ICF(f.file)}<span>${esc(f.file)}</span><small>${f.sheets.length > 1 ? f.sheets.length + ' sheet' : (f.sheets[0].nrow || 0) + ' baris'}</small></button>`; }).join('');
    view.innerHTML = CSS + `<div class="dt-lay">
      <div class="card dt-side"><div class="card-h"><h3>Data</h3><div class="spacer"></div>${ed ? `<label class="btn sm primary" title="Impor file Excel (.xlsx) atau Word (.docx); setiap sheet/tabel menjadi satu daftar data" style="cursor:pointer">${EP.icon('upload')} Impor<input type="file" id="dt-imp" accept=".xlsx,.docx" multiple hidden></label>` : ''}</div>
        <div class="card-b">${side || '<div class="dt-empty">Belum ada data. Klik <b>Impor</b> untuk menambahkan file Excel/Word.</div>'}</div></div>
      <div class="card" id="dt-main">${F ? '<div class="card-b">Memuat tabel…</div>' : '<div class="dt-empty">Belum ada data.</div>'}</div></div>`;
    view.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { D.sel = b.dataset.f; D.sheet = null; D.q = ''; D.limit = 300; EP.views.data(view); }));
    const imp = view.querySelector('#dt-imp'); if (imp) imp.onchange = () => importFiles([...imp.files], view);
    if (F) drawMain(view, F, ed, adm);
  };

  async function drawMain(view, F, ed, adm) {
    const main = view.querySelector('#dt-main');
    let t; try { t = await loadOne(D.sheet); } catch (e) { main.innerHTML = `<div class="card-b">${esc(e.message)}</div>`; return; }
    const tabs = F.sheets.length > 1 ? `<div class="dt-tabs">${F.sheets.map((s) => `<button class="dt-tab${s.id === D.sheet ? ' on' : ''}" data-s="${s.id}" title="${esc(s.judul || '')}">${esc(s.sheet)}</button>`).join('')}</div>` : '';
    const paint = () => {
      const r = tableHtml(t, D.q, D.limit);
      main.querySelector('#dt-body').innerHTML = r.html;
      main.querySelector('#dt-more').innerHTML = r.more > 0 ? `<button class="btn sm" id="dt-more-b">Tampilkan ${Math.min(r.more, 500)} baris lagi (sisa ${r.more})</button>` : '';
      main.querySelector('#dt-info').textContent = r.info || `${t.nrow} baris data`;
      const mb = main.querySelector('#dt-more-b'); if (mb) mb.onclick = () => { D.limit += 500; paint(); };
      // kepala lengket bertingkat
      let top = 0; main.querySelectorAll('.dt-t thead tr').forEach((row) => { row.querySelectorAll('th').forEach((th) => (th.style.top = top + 'px')); top += row.getBoundingClientRect().height; });
    };
    main.innerHTML = `<div class="card-h" style="flex-wrap:wrap;gap:8px"><h3>${esc(F.file)}</h3><span class="muted" style="font-size:12.5px">${esc(F.grup)}</span><div class="spacer"></div>
        ${ed ? `<button class="btn sm" id="dt-del" title="Hapus file ini beserta seluruh sheet-nya dari menu Data">${EP.icon('trash')} Hapus</button>` : ''}</div>
      ${tabs}
      <div class="dt-bar"><div class="search">${EP.icon('search')}<input class="input" id="dt-q" placeholder="Cari di tabel ini…" value="${esc(D.q)}"></div><span class="muted" id="dt-info" style="font-size:12.5px"></span><div class="spacer" style="flex:1"></div>
        <button class="btn sm" id="dt-xls">${EP.icon('download')} Ekspor</button><button class="btn sm" id="dt-prt">${EP.icon('print')} Cetak</button></div>
      ${t.judul && t.judul.length ? `<div class="dt-jdl">${t.judul.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
      <div class="dt-wrap" id="dt-body"></div><div class="dt-more" id="dt-more"></div>
      ${t.foot && t.foot.length ? `<div class="dt-foot">${t.foot.map(esc).join('\n')}</div>` : '<div style="height:12px"></div>'}`;
    paint();
    main.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { D.sheet = +b.dataset.s; D.q = ''; D.limit = 300; drawMain(view, F, ed, adm); }));
    let qt; main.querySelector('#dt-q').oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { D.q = e.target.value; D.limit = 300; paint(); }, 200); };
    main.querySelector('#dt-xls').onclick = () => exportXlsx(t);
    main.querySelector('#dt-prt').onclick = () => printIt(t);
    const del = main.querySelector('#dt-del');
    if (del) del.onclick = async () => {
      if (!confirm(`Hapus "${F.file}" (${F.sheets.length} sheet) dari menu Data? Tidak dapat dibatalkan.`)) return;
      const { error } = await EP.sb.from(TB).delete().in('id', F.sheets.map((s) => s.id));
      if (error) return EP.toast(error.message, true);
      F.sheets.forEach((s) => D.cache.delete(s.id)); D.sel = null; await loadList(); EP.toast('Dihapus'); EP.views.data(view);
    };
  }

  const fullHtml = (t) => `<html><head><meta charset="utf-8"><title>${esc(t.file + ' — ' + t.sheet)}</title><style>body{font-family:Arial,sans-serif;font-size:10.5pt;margin:12mm}h4{text-align:center;margin:0 0 2px}table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #000;padding:3px 5px;vertical-align:top;white-space:pre-line}th{background:#EEE;text-align:center;vertical-align:middle}td.n{text-align:right}.ft{margin-top:12px;white-space:pre-line}@page{size:A4 landscape;margin:10mm}</style></head><body>
    ${(t.judul || []).map((x) => `<h4>${esc(x)}</h4>`).join('')}${tableHtml(t, '', 1e9).html.replace('class="dt-t"', '')}${t.foot && t.foot.length ? `<div class="ft">${t.foot.map(esc).join('\n')}</div>` : ''}</body></html>`;
  function printIt(t) {
    if (EP.docViewer) return EP.docViewer({ title: t.sheet === 'Tabel' ? t.file : t.file + ' — ' + t.sheet, sub: `${t.nrow} baris`, render: () => fullHtml(t), fileName: () => (t.file + ' ' + (t.sheet === 'Tabel' ? '' : t.sheet)).trim(), onXls: () => exportXlsx(t) });
    const w = window.open('', '_blank'); w.document.write(fullHtml(t)); w.document.close(); setTimeout(() => w.print(), 300);
  }
  function exportXlsx(t) {
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat.', true);
    const aoa = [], merges = []; let r0 = 0;
    (t.judul || []).forEach((x) => { aoa.push([x]); merges.push({ s: { r: r0, c: 0 }, e: { r: r0, c: Math.max(0, t.ncol - 1) } }); r0++; });
    if (r0) { aoa.push([]); r0++; }
    t.grid.forEach((row, i) => { aoa.push(row.map((x) => { if (!x) return null; const v = x.n && /^-?[\d.]+(,\d+)?$/.test(x.v) ? Number(x.v.replace(/\./g, '').replace(',', '.')) : x.v; return v; })); row.forEach((x, c) => { if (x && (x.r || x.c)) merges.push({ s: { r: r0 + i, c }, e: { r: r0 + i + (x.r || 1) - 1, c: c + (x.c || 1) - 1 } }); }); });
    if (t.foot && t.foot.length) { aoa.push([]); t.foot.forEach((x) => aoa.push([x])); }
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!merges'] = merges; ws['!cols'] = Array.from({ length: t.ncol }, () => ({ wch: 16 }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, String(t.sheet).slice(0, 31).replace(/[\\/?*[\]:]/g, '_') || 'Data');
    XLSX.writeFile(wb, (t.file + (t.sheet && t.sheet !== 'Tabel' ? ' ' + t.sheet : '')).replace(/[^\w\- .]+/g, '_') + '.xlsx');
  }

  async function importFiles(fs, view) {
    if (!fs.length) return;
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    const parsed = [], errs = [];
    for (const f of fs) { try { const tabs = await EP.dsParseFile(f); if (!tabs.length) errs.push(f.name + ': tidak ada tabel'); parsed.push(...tabs); } catch (e) { errs.push(f.name + ': ' + e.message); } }
    if (!parsed.length) return EP.toast(errs.join('; ') || 'Tidak ada tabel yang terbaca.', true);
    const fnames = [...new Set(parsed.map((t) => t.file))];
    const exist = (D.list || []).filter((x) => fnames.includes(x.file));
    const msg = `${fnames.length} file · ${parsed.length} sheet/tabel akan diimpor.` + (exist.length ? `\n\n${[...new Set(exist.map((x) => x.file))].length} file dengan nama sama sudah ada dan akan DIGANTI.` : '') + (errs.length ? '\n\nDilewati: ' + errs.join('; ') : '');
    if (!confirm(msg + '\n\nLanjutkan?')) return;
    EP.toast('Mengimpor…');
    try {
      if (exist.length) { const { error } = await EP.sb.from(TB).delete().in('id', exist.map((x) => x.id)); if (error) throw new Error(error.message); exist.forEach((x) => D.cache.delete(x.id)); }
      for (const t of parsed) {
        const { error } = await EP.sb.from(TB).insert({ grup: t.grup, file: t.file, sheet: t.sheet, kode: t.kode || null, judul: (t.judul || []).join(' · ').slice(0, 500), urut: t.urut, nrow: t.nrow, ncol: t.ncol, data: { judul: t.judul, foot: t.foot, head: t.head, grid: t.grid } });
        if (error) throw new Error(t.file + ' / ' + t.sheet + ': ' + error.message);
      }
      D.sel = parsed[0].grup + '|' + parsed[0].file; D.sheet = null; await loadList();
      EP.toast(`${parsed.length} sheet/tabel diimpor`); EP.views.data(view);
    } catch (e) { EP.toast(e.message, true); await loadList(); EP.views.data(view); }
  }
})();
