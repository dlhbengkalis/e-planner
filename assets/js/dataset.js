/* e-planner — Menu Data: tabel data dukung (dari file Excel/Word) disimpan apa adanya per file & sheet */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const TB = 'ep_data_tabel';
  const D = { list: null, err: '', sel: null, sheet: null, q: '', limit: 300, open: new Set(), cache: new Map() };
  (EP.navReset = EP.navReset || {}).data = () => { document.querySelectorAll('.dt-pn').forEach((x) => x.remove()); };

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
  .dt-tbl td,.dt-tbl th{padding-top:4px;padding-bottom:4px;line-height:1.35;vertical-align:middle}
  .dt-tbl .grp td{background:#EEF4FF;font-weight:700;color:#1D4ED8;letter-spacing:.04em;text-transform:uppercase;font-size:12px}
  .dt-tbl .ver{font-size:11px;color:var(--muted)}
  .dt-in{display:inline-flex;align-items:center;gap:5px;border:1px solid color-mix(in srgb,var(--primary) 45%,#fff);background:var(--primary-tint);color:var(--primary-ink);border-radius:4px;padding:3px 10px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
  .dt-in:hover{background:var(--primary);color:#fff}.dt-in svg{width:14px;height:14px}
  .dt-pn{position:fixed;top:0;right:0;bottom:0;width:min(1180px,86vw);background:#fff;z-index:60;box-shadow:-12px 0 32px rgba(15,23,42,.22);display:flex;flex-direction:column;animation:dtIn .18s ease-out}
  @keyframes dtIn{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}
  .dt-ph{display:flex;align-items:center;gap:8px;padding:12px 18px;border-bottom:1px solid var(--line-2);border-top:4px solid var(--primary);flex-wrap:wrap}
  .dt-ph h3{margin:0;font-size:15px;color:var(--primary-ink);flex:1;min-width:200px}
  .dt-pb{flex:1;overflow:auto;padding:12px 18px 18px}
  .dt-jdl{text-align:center;margin:2px 0 10px}.dt-jdl div{font-weight:700;font-size:14px;line-height:1.4}.dt-jdl div+div{font-weight:600;font-size:13px}
  table.dt-t{border-collapse:collapse;font-size:12.5px;min-width:100%}
  .dt-t th,.dt-t td{border:1px solid #CBD2DE;padding:5px 8px;vertical-align:top;white-space:pre-line}
  .dt-t td{min-width:56px;max-width:420px;height:30px;box-sizing:border-box}
  .dt-t th{background:color-mix(in srgb,var(--primary) 10%,#fff);font-weight:700;text-align:center;vertical-align:middle}
  .dt-t td.n{text-align:right;font-variant-numeric:tabular-nums}
  .dt-t td[contenteditable]{background:#fff;outline:none;cursor:text}
  .dt-t td[contenteditable]:focus{box-shadow:inset 0 0 0 2px var(--primary);background:#FFFDF2}
  .dt-t td.x{border:0;background:none!important;min-width:0;width:30px;padding:2px;vertical-align:middle}
  .dt-foot{margin-top:12px;font-size:12.5px;color:var(--ink-2);white-space:pre-line}
  .dt-add{margin-top:10px}
  .dt-dirty{font-size:12px;color:#B45309;font-weight:600}
  </style>`;

  const tableHtml = (t, q, limit) => {
    const head = t.grid.slice(0, t.head), body = t.grid.slice(t.head).slice(0, limit);
    const tr = (row, isH) => `<tr>${row.map((x) => x ? `<${isH ? 'th' : 'td'}${x.c ? ` colspan="${x.c}"` : ''}${x.r ? ` rowspan="${x.r}"` : ''}${!isH && (x.n || isNumTxt(x.v)) ? ' class="n"' : ''}>${esc(x.v)}</${isH ? 'th' : 'td'}>` : '').join('')}</tr>`;
    return { html: `<table class="dt-t"><thead>${head.map((r) => tr(r, true)).join('')}</thead><tbody>${body.map((r) => tr(r, false)).join('')}</tbody></table>`, more: 0, info: '' };
  };
  EP.dsTableHtml = tableHtml;

  // baris isi → baris datar untuk diinput (gabungan vertikal dilepas, gabungan horizontal dipertahankan)
  const flatBody = (t) => t.grid.slice(t.head).map((row) => { const out = []; let c = 0; while (c < t.ncol) { const x = row[c]; if (x) { out.push({ v: x.v || '', c: x.c > 1 ? x.c : undefined }); c += x.c || 1; } else { out.push({ v: '' }); c++; } } return out; });
  const rowTpl = (t, body) => (body[0] ? body[0].map((x) => ({ v: '', c: x.c })) : Array.from({ length: t.ncol }, () => ({ v: '' })));

  // ===== daftar data (bergaya menu Cetak): satu baris per sheet =====
  const namaOf = (x) => { const j = String(x.judul || '').split(' · ').filter((s) => !/^tabel[\s-]*[\d.a-z]+\.?$/i.test(s.trim())); return j.join(' — ') || x.sheet; };
  EP.views.data = async function (view) {
    const ed = EP.canEdit();
    if (D.list === null) { view.innerHTML = '<div class="card card-b">Memuat data…</div>'; await loadList(); }
    if (D.list && !D.list.length && ed && !D.seeded) {
      D.seeded = true; view.innerHTML = '<div class="card card-b">Menyiapkan format tabel data…</div>';
      try {
        const rows = await fetch('assets/data/data-format.json?v=1').then((r) => r.json());
        for (let i = 0; i < rows.length; i += 20) { const { error } = await EP.sb.from(TB).insert(rows.slice(i, i + 20)); if (error) throw new Error(error.message); }
        await loadList(); EP.toast(rows.length + ' format tabel data disiapkan');
      } catch (e) { EP.toast('Gagal menyiapkan format: ' + e.message, true); }
    }
    if (D.list === null) { view.innerHTML = `<div class="card"><div class="card-h"><h3>Data</h3></div><div class="card-b"><p>Tabel <code>${TB}</code> belum tersedia di database.</p><p class="muted">${esc(D.err)}</p></div></div>`; return; }
    const L = D.list;
    view.innerHTML = CSS + `<div class="card"><div class="card-h"><h3>Data</h3><div class="spacer"></div>
        ${ed ? `<label class="btn sm" title="Impor file Excel (.xlsx) atau Word (.docx) berisi data; sheet dengan nama file sama akan diganti" style="cursor:pointer">${EP.icon('upload')} Impor File<input type="file" id="dt-imp" accept=".xlsx,.docx" multiple hidden></label>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl dt-tbl"><thead><tr><th style="width:44px">No</th><th>Nama Data</th><th>Keterangan</th><th style="width:70px;text-align:right">Baris</th><th style="width:90px"></th></tr></thead><tbody>
      ${L.map((x, i) => `${!i || L[i - 1].grup !== x.grup ? `<tr class="grp"><td colspan="5">${esc(x.grup)}</td></tr>` : ''}<tr><td class="c">${i + 1}</td>
        <td><b>${esc(x.kode ? 'Tabel ' + x.kode : x.sheet)}</b> <span style="font-weight:400">${esc(namaOf(x))}</span></td>
        <td class="muted" style="font-size:12.5px">${esc(x.file)}${x.sheet && x.sheet !== 'Tabel' ? ' · sheet ' + esc(x.sheet) : ''}</td>
        <td style="text-align:right">${x.nrow || 0}</td>
        <td style="text-align:right"><button class="dt-in" data-in="${x.id}" title="${ed ? 'Input data' : 'Lihat data'}">${EP.icon(ed ? 'edit' : 'eye')} ${ed ? 'Input' : 'Lihat'}</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:24px">Belum ada data.</td></tr>'}
      </tbody></table></div></div>`;
    view.querySelectorAll('[data-in]').forEach((b) => (b.onclick = () => openInput(+b.dataset.in, view)));
    const imp = view.querySelector('#dt-imp'); if (imp) imp.onchange = () => importFiles([...imp.files], view);
  };

  // ===== jendela input di kanan =====
  async function openInput(id, view) {
    const ed = EP.canEdit();
    document.querySelectorAll('.dt-pn').forEach((x) => x.remove());
    let t; try { t = await loadOne(id); } catch (e) { return EP.toast(e.message, true); }
    const head = t.grid.slice(0, t.head);
    let body = flatBody(t); const tpl = rowTpl(t, body);
    if (!body.length) body = [tpl.map((x) => ({ ...x }))];
    const pn = document.createElement('aside'); pn.className = 'dt-pn';
    if (!document.getElementById('dt-css')) { const st = document.createElement('div'); st.id = 'dt-css'; st.innerHTML = CSS; document.head.appendChild(st.firstElementChild); }
    let dirty = false;
    const paint = () => {
      const th = (row) => `<tr>${row.map((x) => x ? `<th${x.c ? ` colspan="${x.c}"` : ''}${x.r ? ` rowspan="${x.r}"` : ''}>${esc(x.v)}</th>` : '').join('')}${ed ? '<th class="x" style="border:0;background:none"></th>' : ''}</tr>`;
      pn.querySelector('#dt-grid').innerHTML = `<table class="dt-t"><thead>${head.map(th).join('')}</thead><tbody>${body.map((row, i) => `<tr data-r="${i}">${row.map((x, j) => `<td data-j="${j}"${x.c ? ` colspan="${x.c}"` : ''}${isNumTxt(x.v) ? ' class="n"' : ''}${ed ? ' contenteditable="true"' : ''}>${esc(x.v)}</td>`).join('')}${ed ? `<td class="x"><button class="icon-btn danger" data-del="${i}" title="Hapus baris">${EP.icon('trash')}</button></td>` : ''}</tr>`).join('')}</tbody></table>`;
      pn.querySelector('#dt-cnt').textContent = body.length + ' baris';
    };
    const readBack = () => pn.querySelectorAll('#dt-grid tbody tr[data-r]').forEach((tr) => { const r = body[+tr.dataset.r]; tr.querySelectorAll('td[data-j]').forEach((td) => { r[+td.dataset.j].v = td.innerText.replace(/\n$/, '').trim(); }); });
    pn.innerHTML = `<div class="dt-ph"><h3>${esc(t.kode ? 'Tabel ' + t.kode : t.sheet)} · ${esc(t.file)}</h3><span class="dt-dirty" id="dt-dirty"></span><span class="muted" id="dt-cnt" style="font-size:12.5px"></span>
        ${ed ? `<button class="btn sm" id="dt-addr">${EP.icon('plus')} Tambah Baris</button>` : ''}
        <button class="btn sm" id="dt-xls">${EP.icon('download')} Ekspor</button><button class="btn sm" id="dt-prt">${EP.icon('print')} Cetak</button>
        ${ed ? `<button class="btn sm primary" id="dt-sv">Simpan</button>` : ''}<button class="icon-btn" id="dt-x" title="Tutup" aria-label="Tutup">✕</button></div>
      <div class="dt-pb">${(t.judul || []).length ? `<div class="dt-jdl">${t.judul.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
        <div id="dt-grid" style="overflow:auto"></div>
        ${ed ? `<button class="btn sm dt-add" id="dt-addr2">${EP.icon('plus')} Tambah Baris</button>` : ''}
        ${(t.foot || []).length ? `<div class="dt-foot">${t.foot.map(esc).join('\n')}</div>` : ''}</div>`;
    document.body.appendChild(pn); paint();
    const mark = () => { dirty = true; pn.querySelector('#dt-dirty').textContent = '● belum disimpan'; };
    const close = () => { if (dirty) { readBack(); if (!confirm('Perubahan belum disimpan. Tutup tanpa menyimpan?')) return; } pn.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.dv')) close(); };
    document.addEventListener('keydown', onKey);
    pn.querySelector('#dt-x').onclick = close;
    const snap = () => Object.assign({}, t, { grid: head.concat(body.map((r) => r.map((x) => ({ v: x.v, c: x.c })))) });
    pn.querySelector('#dt-xls').onclick = () => { readBack(); exportXlsx(snap()); };
    pn.querySelector('#dt-prt').onclick = () => { readBack(); printIt(snap()); };
    if (!ed) return;
    pn.querySelector('#dt-grid').addEventListener('input', mark);
    pn.querySelector('#dt-grid').addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
    pn.querySelector('#dt-grid').addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (!b) return; readBack(); body.splice(+b.dataset.del, 1); mark(); paint(); });
    const addRow = () => { readBack(); body.push(tpl.map((x) => ({ v: '', c: x.c }))); mark(); paint(); const last = pn.querySelector('#dt-grid tbody tr:last-child td[contenteditable]'); if (last) last.focus(); };
    pn.querySelector('#dt-addr').onclick = addRow; pn.querySelector('#dt-addr2').onclick = addRow;
    pn.querySelector('#dt-sv').onclick = async () => {
      readBack();
      const b = pn.querySelector('#dt-sv'); b.disabled = true;
      const rows = body.filter((r) => r.some((x) => x.v !== ''));
      const grid = head.concat(rows.map((r) => r.map((x) => { const o = { v: x.v }; if (x.c > 1) o.c = x.c; if (isNumTxt(x.v)) o.n = 1; return o; })));
      const data = { judul: t.judul, foot: t.foot, head: t.head, grid };
      const { error } = await EP.sb.from(TB).update({ data, nrow: rows.length, updated_at: new Date().toISOString() }).eq('id', t.id);
      b.disabled = false;
      if (error) return EP.toast(error.message, true);
      D.cache.delete(t.id); dirty = false; pn.querySelector('#dt-dirty').textContent = '';
      const li = D.list.find((x) => x.id === t.id); if (li) li.nrow = rows.length;
      EP.toast('Tersimpan (' + rows.length + ' baris)');
      const c = view.querySelector(`[data-in="${t.id}"]`); if (c) c.closest('tr').children[3].textContent = rows.length;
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
