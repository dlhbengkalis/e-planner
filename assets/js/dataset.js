/* e-planner — Menu Data: tabel data dukung (dari file Excel/Word) disimpan apa adanya per file & sheet */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const TB = 'ep_data_tabel';
  const D = { list: null, y: null, err: '', grup: '', cache: new Map(), seeded: {} };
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
  const GO = ['Bidang Tata Lingkungan', 'Bidang PPKLH', 'Bidang PSLB3', 'Bidang TPKLH', 'IKK (LPPD)', 'Tabel Renstra (Gambaran Pelayanan)', 'Statistik Sektoral', 'Lainnya'];
  const gi = (g) => { const i = GO.indexOf(g); return i < 0 ? 50 : i; };
  const curY = () => String(EP.state.year || new Date().getFullYear());
  async function loadList() {
    const y = curY();
    const { data, error } = await EP.sb.from(TB).select('id,grup,file,sheet,kode,judul,urut,nrow,ncol,tahun').eq('tahun', +y).order('urut');
    if (error) { D.list = null; D.err = error.message; return; }
    D.list = (data || []).sort((a, b) => (a.urut || 0) - (b.urut || 0) || gi(a.grup) - gi(b.grup)); D.y = y; D.err = '';
  }
  // tahun pada judul mengikuti tahun data (kecuali rentang seperti "2017 - 2024")
  const yrTxt = (s, y) => String(s || '').replace(/(\btahun\s+)(20\d\d)\b(?!\s*[-–]\s*\d)/gi, (m, a) => a + y);
  // catatan asli: tanda tangan dibuang (diganti tanda tangan Kepala Dinas standar), catatan/sumber dipertahankan
  const cleanFoot = (f) => { f = f || []; const i = f.findIndex((x) => /^\s*(catatan|sumber|keterangan|ket\.|\*)/i.test(x)); return i < 0 ? [] : f.slice(i); };
  async function loadOne(id) {
    if (D.cache.has(id)) return D.cache.get(id);
    const { data, error } = await EP.sb.from(TB).select('*').eq('id', id).single();
    if (error) throw new Error(error.message);
    const t = Object.assign({}, data, data.data || {}); delete t.data;
    t.grid = (t.grid || []).map((r) => r.map((x) => (x ? Object.assign({}, x) : null)));
    if (t.blank && t.blank.rows) { const tpl = t.blank.tpl && t.blank.tpl.length ? t.blank.tpl : Array(t.ncol || 1).fill(1); for (let i = 0; i < t.blank.rows; i++) t.grid.push(tpl.map((c) => (c > 1 ? { v: '', c } : { v: '' }))); }
    t.judul = t.judul || []; t.foot = t.footEdited ? (t.foot || []) : cleanFoot(t.foot);
    D.cache.set(id, t); return t;
  }
  // tahun baru: siapkan format dari tahun terakhir yang ada (atau format bawaan), baris isian kosong
  async function seedYear(y) {
    let src = [];
    const { data: ys } = await EP.sb.from(TB).select('tahun').neq('tahun', +y).order('tahun', { ascending: false }).limit(1);
    if (ys && ys.length) {
      const { data, error } = await EP.sb.from(TB).select('grup,file,sheet,kode,judul,urut,ncol,data').eq('tahun', ys[0].tahun).order('urut');
      if (error) throw new Error(error.message);
      src = (data || []).map((r) => { const d = r.data || {}, head = d.head || 1, body = (d.grid || []).slice(head); const tpl = d.blank ? d.blank : { rows: Math.max(5, Math.min(15, body.length)), tpl: body[0] ? body[0].filter((x) => x).map((x) => x.c || 1) : [] };
        return Object.assign({}, r, { nrow: 0, data: { judul: d.judul, foot: d.foot, footEdited: d.footEdited, head, grid: (d.grid || []).slice(0, head), blank: tpl } }); });
    } else src = await fetch('assets/data/data-format.json?v=2').then((r) => r.json());
    const rows = src.map((r, i) => Object.assign({}, r, { tahun: +y, urut: i + 1, nrow: 0 }));
    for (let i = 0; i < rows.length; i += 20) { const { error } = await EP.sb.from(TB).insert(rows.slice(i, i + 20)); if (error) throw new Error(error.message); }
    return rows.length;
  }

  /* ===================== TAMPILAN ===================== */
  const CSS = `<style>
  .dt-tbl td,.dt-tbl th{padding-top:4px;padding-bottom:4px;line-height:1.35;vertical-align:middle}
  .dt-tbl .grp td{background:#EEF4FF;font-weight:700;color:#1D4ED8;letter-spacing:.04em;text-transform:uppercase;font-size:12px}
  .dt-tbl tr.drag{opacity:.4}.dt-tbl tr.over-top td{box-shadow:inset 0 3px 0 var(--primary)}.dt-tbl tr.over-bot td{box-shadow:inset 0 -3px 0 var(--primary)}
  .dt-h{cursor:grab;color:#A0A3B1;text-align:center;user-select:none;font-size:15px;letter-spacing:-2px}.dt-h:active{cursor:grabbing}
  .dt-kd{width:100%;border:1px solid transparent;background:transparent;border-radius:4px;padding:3px 6px;font:inherit;font-weight:700;color:var(--ink)}
  .dt-kd:hover{border-color:var(--line)}.dt-kd:focus{border-color:var(--primary);background:#fff;outline:none;box-shadow:0 0 0 1px var(--primary)}
  .dt-acts{display:flex;gap:4px;justify-content:flex-end}
  .dt-kl{font-weight:700;color:var(--primary);text-decoration:none;cursor:pointer}.dt-kl:hover{text-decoration:underline}
  .dt-nm{border:1px solid transparent;border-radius:4px;padding:3px 6px;margin:-3px -6px;outline:none;cursor:text}
  .dt-nm:hover{border-color:var(--line)}.dt-nm:focus{border-color:var(--primary);background:#fff;box-shadow:0 0 0 1px var(--primary)}
  .dt-bar2{display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap}
  .dt-bar2 .sk-nav{width:40px;height:40px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;font-size:18px;color:var(--ink-2)}.dt-bar2 .sk-nav:disabled{opacity:.4;cursor:default}
  .dt-bar2 select{flex:1;min-width:260px;height:40px;border:1px solid #F3B8AC;background:#FBE3DD;color:#9A3412;font-weight:700;font-size:14px;border-radius:10px;padding:0 12px}
  .dt-bar2 select option{color:#0f172a;background:#fff;font-weight:400}
  .dt-wrap2{overflow:auto;border:1px solid var(--line);border-radius:10px;max-height:calc(100vh - 330px)}
  .dt-wrap2 table.dt-t{border-collapse:separate;border-spacing:0}
  .dt-wrap2 .dt-t th,.dt-wrap2 .dt-t td{border:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
  .dt-wrap2 .dt-t th{background:#F8FAFC;color:#334155;font-size:12px;position:sticky;z-index:2}
  .dt-in{display:inline-flex;align-items:center;gap:5px;border:1px solid color-mix(in srgb,var(--primary) 45%,#fff);background:var(--primary-tint);color:var(--primary-ink);border-radius:4px;padding:3px 10px;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
  .dt-in:hover{background:var(--primary);color:#fff}.dt-in svg{width:14px;height:14px}
  .dt-pn{position:fixed;top:0;right:0;bottom:0;width:min(1180px,86vw);background:#fff;z-index:60;box-shadow:-12px 0 32px rgba(15,23,42,.22);display:flex;flex-direction:column;animation:dtIn .18s ease-out}
  @keyframes dtIn{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}
  .dt-ph{display:flex;align-items:center;gap:8px;padding:12px 18px;border-bottom:1px solid var(--line-2);border-top:4px solid var(--primary);flex-wrap:wrap}
  .dt-ph h3{margin:0;font-size:15px;color:var(--primary-ink);flex:1;min-width:200px}
  .dt-pb{flex:1;overflow:auto;padding:12px 18px 18px}
  .dt-jdl{text-align:center;margin:2px 0 10px}.dt-jdl div{font-weight:700;font-size:14px;line-height:1.4;min-height:20px}.dt-jdl div+div{font-weight:600;font-size:13px}
  .dt-mode-ed .dt-foot{outline:1px dashed #F5C77E;outline-offset:2px;background:#FFFCF2}
  .dt-jed div{border-radius:4px;outline:none;cursor:text}.dt-jed div:hover{background:#FFFCF2;box-shadow:0 0 0 1px #F5C77E}.dt-jed div:focus{background:#fff;box-shadow:0 0 0 2px var(--primary)}
  table.dt-t{border-collapse:collapse;font-size:12.5px;min-width:100%}
  .dt-t th,.dt-t td{border:1px solid #CBD2DE;padding:5px 8px;vertical-align:top;white-space:pre-line}
  .dt-t td{min-width:56px;max-width:420px;height:30px;box-sizing:border-box}
  .dt-t th{background:color-mix(in srgb,var(--primary) 10%,#fff);font-weight:700;text-align:center;vertical-align:middle}
  .dt-mode-ed .dt-t th{background:#FFF4D6;outline:1px dashed #E2A23A;outline-offset:-3px}
  .dt-t td.n{text-align:right;font-variant-numeric:tabular-nums}
  .dt-t td[contenteditable]{background:#fff;outline:none;cursor:text}
  .dt-t [contenteditable]:focus{box-shadow:inset 0 0 0 2px var(--primary);background:#FFFDF2}
  .dt-t td.x,.dt-t th.x{border:0!important;background:none!important;outline:0!important;min-width:0;width:28px;padding:2px;vertical-align:middle}
  .dt-t td.g{cursor:grab;color:#A0A3B1;text-align:center;user-select:none}
  .dt-t tr.drag{opacity:.4}.dt-t tr.over-top td{box-shadow:inset 0 3px 0 var(--primary)}.dt-t tr.over-bot td{box-shadow:inset 0 -3px 0 var(--primary)}
  .dt-foot{margin-top:12px;font-size:12.5px;color:var(--ink-2);white-space:pre-line;min-height:18px}
  .dt-ttd{margin:18px 0 0 auto;width:330px;text-align:center;font-size:12.5px;line-height:1.5}
  .dt-tools{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
  .dt-dirty{font-size:12px;color:#B45309;font-weight:600}
  .dt-ed-on{background:#FFF4D6!important;border-color:#E2A23A!important;color:#92400E!important}
  </style>`;

  const kadis = () => {
    const P = (EP.state.pegawai || []).filter((p) => p.aktif !== false), st = EP.state.settings || {};
    const p = P.find((x) => /^(plt\.?\s*)?kepala dinas/i.test(x.jabatan || '')) || {};
    const plt = /plt/i.test((p.jabatan || '') + ' ' + (p.ket || ''));
    const nip = String(p.nip || st.kepala_nip || '').replace(/\D/g, '');
    return { plt, nama: p.nama || st.kepala_nama || '', pangkat: p.pangkat || '', nip: nip.length === 18 ? `${nip.slice(0, 8)} ${nip.slice(8, 14)} ${nip.slice(14, 15)} ${nip.slice(15)}` : nip };
  };
  const ttdHtml = (y) => { const k = kadis(); return `Bengkalis, ................................ ${esc(y)}<br>${k.plt ? 'Plt. ' : ''}KEPALA DINAS LINGKUNGAN HIDUP<br>KABUPATEN BENGKALIS<br><br><br><br><b><u>${esc(k.nama || '....................................')}</u></b>${k.pangkat ? '<br>' + esc(k.pangkat) : ''}<br>NIP. ${esc(k.nip || '....................................')}`; };

  const tableHtml = (t) => {
    const head = t.grid.slice(0, t.head), body = t.grid.slice(t.head);
    const tr = (row, isH) => `<tr>${row.map((x) => x ? `<${isH ? 'th' : 'td'}${x.c > 1 ? ` colspan="${x.c}"` : ''}${x.r > 1 ? ` rowspan="${x.r}"` : ''}${!isH && (x.n || isNumTxt(x.v)) ? ' class="n"' : ''}>${esc(isH ? yrTxt(x.v, t.tahun) : x.v)}</${isH ? 'th' : 'td'}>` : '').join('')}</tr>`;
    return `<table><thead>${head.map((r) => tr(r, true)).join('')}</thead><tbody>${body.map((r) => tr(r, false)).join('')}</tbody></table>`;
  };
  EP.dsTableHtml = (t) => ({ html: tableHtml(t) });
  const docHtml = (t) => {
    const land = (t.ncol || 0) > 6;
    return `<html><head><meta charset="utf-8"><title>${esc(namaFile(t))}</title><style>@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:12mm 12mm 14mm}
      body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#000;margin:0}h4{text-align:center;margin:0 0 2px;font-size:11pt}h4+h4{font-weight:bold;font-size:10.5pt}
      table{border-collapse:collapse;width:100%;margin-top:10px;font-size:9pt}th,td{border:1px solid #000;padding:3px 5px;vertical-align:top;white-space:pre-line}th{background:#E8E8E8;text-align:center;vertical-align:middle}td.n{text-align:right}thead{display:table-header-group}tr{page-break-inside:avoid}
      td:empty::after{content:"\\00a0"}.ft{margin-top:10px;white-space:pre-line;font-size:9pt}.ttd{margin:24px 0 0 auto;width:62mm;text-align:center;line-height:1.45;page-break-inside:avoid}</style></head><body>
      ${t.judul.map((x) => `<h4>${esc(yrTxt(x, t.tahun))}</h4>`).join('')}${tableHtml(t)}${t.foot.length ? `<div class="ft">${t.foot.map(esc).join('\n')}</div>` : ''}<div class="ttd">${ttdHtml(t.tahun)}</div></body></html>`;
  };
  const namaFile = (t) => `${t.kode ? 'Tabel ' + t.kode + ' ' : ''}${namaOf({ judul: t.judul.join(' · '), sheet: t.sheet })} ${t.tahun}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  function preview(t) {
    if (EP.docViewer) return EP.docViewer({ title: (t.kode ? 'Tabel ' + t.kode : t.sheet) + ' · ' + namaOf({ judul: t.judul.join(' · '), sheet: t.sheet }).slice(0, 80), sub: `Tahun ${t.tahun} · A4 ${(t.ncol || 0) > 6 ? 'landscape' : 'portrait'}`, render: () => docHtml(t), fileName: () => namaFile(t), onXls: () => exportXlsx(t) });
    const w = window.open('', '_blank'); w.document.write(docHtml(t)); w.document.close();
  }
  function exportXlsx(t) {
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat.', true);
    const aoa = [], merges = []; let r0 = 0;
    t.judul.forEach((x) => { aoa.push([yrTxt(x, t.tahun)]); merges.push({ s: { r: r0, c: 0 }, e: { r: r0, c: Math.max(0, t.ncol - 1) } }); r0++; });
    if (r0) { aoa.push([]); r0++; }
    t.grid.forEach((row, i) => { aoa.push(row.map((x) => { if (!x) return null; return x.n && /^-?[\d.]+(,\d+)?$/.test(x.v) ? Number(x.v.replace(/\./g, '').replace(',', '.')) : x.v; })); row.forEach((x, c) => { if (x && (x.r > 1 || x.c > 1)) merges.push({ s: { r: r0 + i, c }, e: { r: r0 + i + (x.r || 1) - 1, c: c + (x.c || 1) - 1 } }); }); });
    if (t.foot.length) { aoa.push([]); t.foot.forEach((x) => aoa.push([x])); }
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!merges'] = merges; ws['!cols'] = Array.from({ length: t.ncol }, () => ({ wch: 16 }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, String(t.kode || t.sheet || 'Data').slice(0, 31).replace(/[\\/?*[\]:]/g, '_'));
    XLSX.writeFile(wb, namaFile(t) + '.xlsx');
  }

  // ===== daftar data (bergaya menu Cetak) =====
  const namaOf = (x) => { const j = String(x.judul || '').split(' · ').filter((s) => !/^tabel[\s-]*[\d.a-z]+\.?$/i.test(s.trim())); return j.join(' — ') || x.sheet; };
  EP.views.data = async function (view) {
    const ed = EP.canEdit(), y = curY();
    if (D.list === null || D.y !== y) { view.innerHTML = '<div class="card card-b">Memuat data…</div>'; await loadList(); }
    if (D.list && !D.list.length && ed && !D.seeded[y]) {
      D.seeded[y] = true; view.innerHTML = `<div class="card card-b">Menyiapkan format tabel data tahun ${esc(y)}…</div>`;
      try { const n = await seedYear(y); await loadList(); EP.toast(`${n} format tabel data tahun ${y} disiapkan`); } catch (e) { EP.toast('Gagal menyiapkan format: ' + e.message, true); }
    }
    if (D.list === null) { view.innerHTML = `<div class="card"><div class="card-h"><h3>Data</h3></div><div class="card-b"><p>Tabel data belum tersedia di database.</p><p class="muted">${esc(D.err)}</p></div></div>`; return; }
    const grups = [...new Set(D.list.map((x) => x.grup))].sort((a, b) => gi(a) - gi(b) || a.localeCompare(b));
    if (D.grup && !grups.includes(D.grup)) D.grup = '';
    const L = D.list.filter((x) => !D.grup || x.grup === D.grup);
    const nc = ed ? 4 : 3;
    view.innerHTML = CSS + `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Data Tahun ${esc(y)}</h3><div class="spacer"></div>
        <select class="input" id="dt-fg" style="width:250px;height:32px;padding:0 8px" title="Filter bidang"><option value="">Semua Bidang (${D.list.length})</option>${grups.map((g) => `<option${g === D.grup ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select>
        ${ed ? `<button class="btn sm primary" id="dt-add">${EP.icon('plus')} Tambah Data</button>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl dt-tbl"><thead><tr>${ed ? '<th style="width:28px"></th>' : ''}<th style="width:130px">No. Tabel</th><th>Nama Data</th><th style="width:${ed ? 120 : 80}px"></th></tr></thead><tbody id="dt-body">
      ${L.map((x, i) => `${!i || L[i - 1].grup !== x.grup ? `<tr class="grp" data-g="${esc(x.grup)}"><td colspan="${nc}">${esc(x.grup)}</td></tr>` : ''}<tr data-id="${x.id}"${ed ? ' draggable="true"' : ''}>${ed ? '<td class="dt-h" title="Seret untuk memindahkan">⋮⋮</td>' : ''}
        <td>${ed ? `<a href="#" class="dt-kl" data-ef="${x.id}" title="Klik untuk mengedit No. Tabel, nama data, dan bidang">${esc(x.kode || '—')}</a>` : `<b>${esc(x.kode || '')}</b>`}</td>
        <td>${esc(yrTxt(namaOf(x), y))}</td>
        <td><div class="dt-acts"><button class="icon-btn" data-pv="${x.id}" title="Pratinjau (A4)" style="color:#2F80D8">${EP.icon('eye')}</button>
          <button class="icon-btn" data-in="${x.id}" title="${ed ? 'Input data' : 'Lihat data'}" style="color:var(--primary)">${EP.icon(ed ? 'edit' : 'table')}</button>
          ${ed ? `<button class="icon-btn danger" data-del="${x.id}" title="Hapus data ini">${EP.icon('trash')}</button>` : ''}</div></td></tr>`).join('') || `<tr><td colspan="${nc}" class="muted" style="text-align:center;padding:24px">Belum ada data.</td></tr>`}
      </tbody></table></div></div>`;
    const tb = view.querySelector('#dt-body');
    view.querySelector('#dt-fg').onchange = (e) => { D.grup = e.target.value; EP.views.data(view); };
    tb.addEventListener('click', async (e) => {
      const pv = e.target.closest('[data-pv]'), inb = e.target.closest('[data-in]'), del = e.target.closest('[data-del]');
      if (pv) { try { preview(await loadOne(+pv.dataset.pv)); } catch (er) { EP.toast(er.message, true); } }
      if (inb) openInput(+inb.dataset.in, view);
      if (del) {
        const x = D.list.find((r) => r.id === +del.dataset.del);
        if (!x || !confirm(`Hapus data "${(x.kode ? 'Tabel ' + x.kode + ' ' : '') + namaOf(x)}" tahun ${y}? Tidak dapat dibatalkan.`)) return;
        const { error } = await EP.sb.from(TB).delete().eq('id', x.id); if (error) return EP.toast(error.message, true);
        D.cache.delete(x.id); D.list = D.list.filter((r) => r.id !== x.id); EP.toast('Dihapus'); EP.views.data(view);
      }
    });
    if (!ed) return;
    tb.addEventListener('click', (e) => { const a = e.target.closest('[data-ef]'); if (!a) return; e.preventDefault(); editForm(+a.dataset.ef, view, grups); });
    // seret baris untuk mengubah urutan (boleh pindah bidang: ikut bidang baris tujuan)
    let dragId = null;
    tb.addEventListener('dragstart', (e) => { const tr = e.target.closest('tr[data-id]'); if (!tr || e.target.closest('input,a')) return; dragId = +tr.dataset.id; tr.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
    tb.addEventListener('dragend', () => { dragId = null; tb.querySelectorAll('.drag,.over-top,.over-bot').forEach((x) => x.classList.remove('drag', 'over-top', 'over-bot')); });
    tb.addEventListener('dragover', (e) => { const tr = e.target.closest('tr[data-id],tr.grp'); if (!tr || dragId == null) return; e.preventDefault(); tb.querySelectorAll('.over-top,.over-bot').forEach((x) => x.classList.remove('over-top', 'over-bot')); const r = tr.getBoundingClientRect(); tr.classList.add(tr.classList.contains('grp') || e.clientY > r.top + r.height / 2 ? 'over-bot' : 'over-top'); });
    tb.addEventListener('drop', async (e) => {
      const tr = e.target.closest('tr[data-id],tr.grp'); if (!tr || dragId == null) return; e.preventDefault();
      const after = tr.classList.contains('over-bot'), src = D.list.find((r) => r.id === dragId);
      let grup, ref = null;
      if (tr.classList.contains('grp')) grup = tr.dataset.g; else { ref = D.list.find((r) => r.id === +tr.dataset.id); grup = ref.grup; }
      if (!src || ref === src) return;
      const arr = D.list.filter((r) => r !== src);
      let pos = ref ? arr.indexOf(ref) + (after ? 1 : 0) : arr.findIndex((r) => r.grup === grup);
      if (pos < 0) pos = arr.length;
      arr.splice(pos, 0, src); const chg = [];
      if (src.grup !== grup) { src.grup = grup; chg.push(src); }
      arr.forEach((r, i) => { if (r.urut !== i + 1) { r.urut = i + 1; if (!chg.includes(r)) chg.push(r); } });
      D.list = arr; EP.views.data(view);
      try { for (const r of chg) { const { error } = await EP.sb.from(TB).update({ urut: r.urut, grup: r.grup }).eq('id', r.id); if (error) throw new Error(error.message); } }
      catch (er) { EP.toast(er.message, true); await loadList(); EP.views.data(view); }
    });
    view.querySelector('#dt-add').onclick = () => addData(view, grups);
  };

  // ===== Form edit data (dibuka dari No. Tabel): No. Tabel, nama data, bidang =====
  function editForm(id, view, grups) {
    const x = D.list.find((r) => r.id === id); if (!x) return; const y = curY();
    EP.modal({
      title: 'Edit Data' + (x.kode ? ' · Tabel ' + x.kode : ''), size: 'sm',
      body: `<div class="field"><label>No. Tabel</label><input class="input" id="ef-kd" value="${esc(x.kode || '')}" placeholder="mis. 10.3.1"></div>
        <div class="field"><label>Nama Data</label><textarea class="input" id="ef-nm" rows="3">${esc(yrTxt(namaOf(x), y))}</textarea></div>
        <div class="field"><label>Bidang</label><input class="input" id="ef-gr" list="ef-grl" value="${esc(x.grup || '')}"><datalist id="ef-grl">${grups.map((g) => `<option value="${esc(g)}"></option>`).join('')}</datalist></div><div class="err" id="ef-e"></div>`,
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ef-ok">Simpan</button>',
      onMount: (m) => {
        const q = (s2) => m.el.querySelector(s2);
        q('#ef-ok').onclick = async () => {
          const b = q('#ef-ok'); b.disabled = true;
          try {
            const kd = q('#ef-kd').value.trim().replace(/^tabel\s*/i, ''), nm = q('#ef-nm').value.replace(/\s+/g, ' ').trim(), gr = q('#ef-gr').value.trim() || x.grup;
            if (!nm) throw new Error('Nama data wajib diisi.');
            const upd = { kode: kd || null, grup: gr };
            if (nm !== yrTxt(namaOf(x), y)) {
              const t = await loadOne(id), keep = t.judul.filter((s2) => /^tabel[\s-]*[\d.a-z]+\.?$/i.test(s2.trim()));
              const judul = keep.concat(nm.split(/\s+—\s+/).map((s2) => s2.trim()).filter(Boolean));
              const { data: row, error: e1 } = await EP.sb.from(TB).select('data').eq('id', id).single(); if (e1) throw new Error(e1.message);
              upd.judul = judul.join(' · ').slice(0, 500); upd.data = Object.assign({}, row.data, { judul });
            }
            const { error } = await EP.sb.from(TB).update(upd).eq('id', id); if (error) throw new Error(error.message);
            x.kode = upd.kode || ''; x.grup = gr; if (upd.judul) x.judul = upd.judul; D.cache.delete(id);
            m.close(); EP.toast('Data disimpan'); EP.views.data(view);
          } catch (er) { q('#ef-e').textContent = er.message; b.disabled = false; }
        };
      }
    });
  }

  // ===== Tambah Data: tabel baru (kolom ditulis per baris) =====
  function addData(view, grups) {
    const y = curY();
    EP.modal({
      title: 'Tambah Data', body: `<div class="field"><label>No. Tabel</label><input class="input" id="ad-kd" placeholder="mis. 10.3.7"></div>
        <div class="field"><label>Nama Data / Judul Tabel</label><textarea class="input" id="ad-nm" rows="2" placeholder="mis. Rekap Bank Sampah Tahun ${esc(y)}"></textarea></div>
        <div class="field"><label>Bidang</label><input class="input" id="ad-g" list="ad-gl" value="${esc(D.grup || grups[0] || '')}"><datalist id="ad-gl">${grups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist></div>
        <div class="field"><label>Kolom tabel (satu kolom per baris)</label><textarea class="input" id="ad-col" rows="6">No.\nKecamatan\nUraian\nJumlah\nKeterangan</textarea></div>
        <div class="field"><label>Jumlah baris isian awal</label><input class="input" id="ad-r" type="number" min="1" max="200" value="10" style="width:120px"></div><div class="err" id="ad-e"></div>`,
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ad-ok">Tambah</button>',
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        $('#ad-ok').onclick = async () => {
          const nm = $('#ad-nm').value.trim(), cols = $('#ad-col').value.split('\n').map((x) => x.trim()).filter(Boolean), kd = $('#ad-kd').value.trim().replace(/^tabel\s*/i, '');
          if (!nm) { $('#ad-e').textContent = 'Nama data wajib diisi.'; return; }
          if (!cols.length) { $('#ad-e').textContent = 'Tulis minimal satu kolom.'; return; }
          const judul = (kd ? ['Tabel ' + kd] : []).concat(nm.split('\n').map((x) => x.trim()).filter(Boolean));
          const rows = Math.max(1, Math.min(200, +$('#ad-r').value || 10)), grup = $('#ad-g').value.trim() || 'Lainnya';
          const urut = (D.list || []).reduce((a, r) => Math.max(a, r.urut || 0), 0) + 1;
          const { error } = await EP.sb.from(TB).insert({ tahun: +y, grup, file: grup, sheet: kd || nm.slice(0, 40), kode: kd || null, judul: judul.join(' · ').slice(0, 500), urut, nrow: 0, ncol: cols.length,
            data: { judul, foot: [], footEdited: true, head: 1, grid: [cols.map((v) => ({ v }))], blank: { rows, tpl: cols.map(() => 1) } } });
          if (error) { $('#ad-e').textContent = error.message; return; }
          m.close(); D.grup = ''; await loadList(); EP.toast('Data ditambahkan'); EP.views.data(view);
        };
      }
    });
  }

  // ===== jendela input di kanan (isi data & edit tabel) =====
  const flatBody = (t) => t.grid.slice(t.head).map((row) => { const out = []; let c = 0; while (c < t.ncol) { const x = row[c]; if (x) { out.push({ v: x.v || '', c: x.c > 1 ? x.c : undefined }); c += x.c || 1; } else { out.push({ v: '' }); c++; } } return out; });
  async function openInput(id, view) {
    const ed = EP.canEdit();
    let t; try { t = await loadOne(id); } catch (e) { return EP.toast(e.message, true); }
    t = JSON.parse(JSON.stringify(t)); // salinan kerja
    let head = t.grid.slice(0, t.head), body = flatBody(t);
    const tplOf = () => (body[0] ? body[0].map((x) => ({ v: '', c: x.c })) : Array.from({ length: t.ncol }, () => ({ v: '' })));
    if (!body.length) body = [tplOf()];
    let edMode = false, dirty = false;
    // tampilan input di halaman (seperti input Realisasi): ‹ pilihan data › + tabel isian
    const L = (D.list || []).filter((x) => !D.grup || x.grup === D.grup), ix = L.findIndex((x) => x.id === id);
    const pn = document.createElement('div'); pn.className = 'card'; pn.style.padding = '16px 18px';
    pn.innerHTML = CSS + `<div class="dt-bar2"><button class="btn sm" id="dt-x" title="Kembali ke daftar data">← Kembali</button>
        <button class="sk-nav" id="dt-prev"${ix <= 0 ? ' disabled' : ''} title="Data sebelumnya">‹</button>
        <select id="dt-pick">${L.map((x) => `<option value="${x.id}"${x.id === id ? ' selected' : ''}>${esc((x.kode ? x.kode + ' · ' : '') + yrTxt(namaOf(x), t.tahun)).slice(0, 160)}</option>`).join('')}</select>
        <button class="sk-nav" id="dt-next"${ix < 0 || ix >= L.length - 1 ? ' disabled' : ''} title="Data berikutnya">›</button></div>
      <div class="dt-ph" style="border:0;padding:0 0 10px"><h3 id="dt-ttl"></h3><span class="dt-dirty" id="dt-dirty"></span><span class="muted" id="dt-cnt" style="font-size:12.5px"></span>
        ${ed ? `<button class="btn sm" id="dt-edt" title="Ubah kepala kolom, catatan, tambah/hapus kolom">${EP.icon('edit')} Edit Tabel</button>` : ''}
        <button class="btn sm" id="dt-pv">${EP.icon('eye')} Pratinjau</button><button class="btn sm" id="dt-xls">${EP.icon('download')} Ekspor</button>
        ${ed ? `<button class="btn sm primary" id="dt-sv">Simpan</button>` : ''}</div>
      <div id="dt-pb"></div>`;
    view.innerHTML = ''; view.appendChild(pn); window.scrollTo(0, 0);
    const pb = pn.querySelector('#dt-pb');
    const leave = (fn) => { if (dirty) { readBack(); if (!confirm('Perubahan belum disimpan. Tinggalkan tanpa menyimpan?')) return false; } fn(); return true; };
    pn.querySelector('#dt-pick').onchange = (e) => { if (!leave(() => openInput(+e.target.value, view))) e.target.value = id; };
    pn.querySelector('#dt-prev').onclick = () => leave(() => openInput(L[ix - 1].id, view));
    pn.querySelector('#dt-next').onclick = () => leave(() => openInput(L[ix + 1].id, view));
    const readBack = () => {
      pb.querySelectorAll('tbody tr[data-r]').forEach((tr) => { const r = body[+tr.dataset.r]; tr.querySelectorAll('td[data-j]').forEach((td) => { r[+td.dataset.j].v = td.innerText.replace(/\n+$/, '').trim(); }); });
      if (ed) t.judul = [...pb.querySelectorAll('.dt-jdl [data-jl]')].map((d) => d.innerText.trim()).filter(Boolean);
      if (edMode) {
        pb.querySelectorAll('thead th[data-h]').forEach((th) => { const [i, j] = th.dataset.h.split(',').map(Number); head[i][j].v = th.innerText.replace(/\n+$/, '').trim(); });
        const f = pb.querySelector('.dt-foot'); if (f) { t.foot = f.innerText.split('\n').map((x) => x.trimEnd()).filter((x, i, a) => x || (i && a[i - 1])); t.footEdited = true; }
      }
    };
    const paint = () => {
      pn.querySelector('#dt-ttl').textContent = `${t.kode ? 'Tabel ' + t.kode : t.sheet} · Tahun ${t.tahun}`;
      pn.classList.toggle('dt-mode-ed', edMode);
      const ce = ed ? ' contenteditable="true"' : '';
      const th = (row, i) => `<tr>${ed ? '<th class="x"></th>' : ''}${row.map((x, j) => x ? `<th${x.c > 1 ? ` colspan="${x.c}"` : ''}${x.r > 1 ? ` rowspan="${x.r}"` : ''}${edMode ? ` data-h="${i},${j}" contenteditable="true"` : ''}>${esc(edMode ? x.v : yrTxt(x.v, t.tahun))}</th>` : '').join('')}${ed ? '<th class="x"></th>' : ''}</tr>`;
      pb.innerHTML = `<div class="dt-jdl${ed ? ' dt-jed' : ''}" title="${ed ? 'Klik judul untuk mengubah' : ''}">${(t.judul.length ? t.judul : ed ? [''] : []).map((x) => `<div data-jl${ed ? ' contenteditable="true"' : ''}>${esc(yrTxt(x, t.tahun))}</div>`).join('')}</div>
        ${edMode ? `<div class="muted" style="font-size:12px;margin:-4px 0 8px;text-align:center">Mode edit tabel: klik kepala kolom / catatan untuk mengubah, tambah atau hapus kolom.</div>` : ''}
        <div class="dt-wrap2"><table class="dt-t"><thead>${head.map(th).join('')}</thead><tbody>${body.map((row, i) => `<tr data-r="${i}"${ed ? ' draggable="true"' : ''}>${ed ? '<td class="x g" title="Seret untuk memindahkan baris">⋮⋮</td>' : ''}${row.map((x, j) => `<td data-j="${j}"${x.c > 1 ? ` colspan="${x.c}"` : ''}${isNumTxt(x.v) ? ' class="n"' : ''}${ce}>${esc(x.v)}</td>`).join('')}${ed ? `<td class="x"><button class="icon-btn danger" data-dr="${i}" title="Hapus baris">${EP.icon('trash')}</button></td>` : ''}</tr>`).join('')}</tbody></table></div>
        ${ed ? `<div class="dt-tools"><button class="btn sm" id="dt-addr">${EP.icon('plus')} Tambah Baris</button>${edMode ? `<button class="btn sm" id="dt-addc">${EP.icon('plus')} Tambah Kolom</button><button class="btn sm" id="dt-delc">${EP.icon('trash')} Hapus Kolom Terakhir</button>` : ''}</div>` : ''}
        ${t.foot.length || edMode ? `<div class="dt-foot"${edMode ? ' contenteditable="true" title="Catatan di bawah tabel"' : ''}>${esc(t.foot.join('\n'))}</div>` : ''}
        <div class="dt-ttd">${ttdHtml(t.tahun)}</div>`;
      pn.querySelector('#dt-cnt').textContent = body.length + ' baris';
      let top = 0; pb.querySelectorAll('.dt-wrap2 thead tr').forEach((tr) => { tr.querySelectorAll('th').forEach((th) => (th.style.top = top + 'px')); top += tr.getBoundingClientRect().height; });
      const eb = pn.querySelector('#dt-edt'); if (eb) { eb.classList.toggle('dt-ed-on', edMode); eb.innerHTML = `${EP.icon('edit')} ${edMode ? 'Selesai Edit Tabel' : 'Edit Tabel'}`; }
    };
    paint();
    const mark = () => { dirty = true; pn.querySelector('#dt-dirty').textContent = '● belum disimpan'; };
    pn.querySelector('#dt-x').onclick = () => leave(() => EP.views.data(view));
    const snap = () => { readBack(); return Object.assign({}, t, { grid: head.concat(body.map((r) => r.map((x) => ({ v: x.v, c: x.c })))) }); };
    pn.querySelector('#dt-pv').onclick = () => preview(snap());
    pn.querySelector('#dt-xls').onclick = () => exportXlsx(snap());
    if (!ed) return;
    pb.addEventListener('input', mark);
    pb.addEventListener('paste', (e) => { if (!e.target.closest('[contenteditable]')) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
    pb.addEventListener('keydown', (e) => {
      const jl = e.target.closest('[data-jl]');
      if (jl && e.key === 'Enter') { e.preventDefault(); readBack(); const i = [...pb.querySelectorAll('[data-jl]')].indexOf(jl); t.judul.splice(i + 1, 0, ''); paint(); const n = pb.querySelectorAll('[data-jl]')[i + 1]; if (n) n.focus(); return; }
      if (jl && e.key === 'Backspace' && !jl.innerText.trim() && t.judul.length > 1) { e.preventDefault(); readBack(); const i = [...pb.querySelectorAll('[data-jl]')].indexOf(jl); t.judul.splice(i, 1); paint(); return; }
    });
    pb.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && e.target.closest('td[data-j],th[data-h]')) { e.preventDefault(); const td = e.target.closest('td,th'), tr = td.parentElement, nx = tr.nextElementSibling; if (nx) { const k = [...tr.children].indexOf(td), t2 = nx.children[k]; if (t2 && t2.isContentEditable) t2.focus(); } } });
    pb.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dr]');
      if (b) { readBack(); body.splice(+b.dataset.dr, 1); if (!body.length) body.push(tplOf()); mark(); paint(); return; }
      if (e.target.closest('#dt-addr')) { readBack(); body.push(tplOf()); mark(); paint(); const last = pb.querySelector('tbody tr:last-child td[contenteditable]'); if (last) last.focus(); return; }
      if (e.target.closest('#dt-addc')) {
        readBack(); const H = head.length;
        head.forEach((row, i) => row.push(i === 0 ? Object.assign({ v: 'Kolom ' + (t.ncol + 1) }, H > 1 ? { r: H } : {}) : null));
        body.forEach((row) => row.push({ v: '' })); t.ncol++; mark(); paint(); return;
      }
      if (e.target.closest('#dt-delc')) {
        if (t.ncol <= 1) return; readBack();
        const L = t.ncol - 1;
        head.forEach((row) => { const x = row[L]; if (x) { if (x.c > 1) { x.c--; row.splice(L, 1); } else row.splice(L, 1); } else { let k = L - 1; while (k >= 0 && !row[k]) k--; if (k >= 0 && row[k].c > 1 && k + row[k].c - 1 >= L) row[k].c--; row.splice(L, 1); } });
        body.forEach((row) => { const x = row[row.length - 1]; if (x.c > 1) x.c--; else row.pop(); });
        t.ncol--; mark(); paint();
      }
    });
    // seret baris isian
    let dr = null;
    pb.addEventListener('dragstart', (e) => { const tr = e.target.closest('tbody tr[data-r]'); if (!tr) return; if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur(); readBack(); dr = +tr.dataset.r; tr.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
    pb.addEventListener('dragend', () => { dr = null; pb.querySelectorAll('.drag,.over-top,.over-bot').forEach((x) => x.classList.remove('drag', 'over-top', 'over-bot')); });
    pb.addEventListener('dragover', (e) => { const tr = e.target.closest('tbody tr[data-r]'); if (!tr || dr == null) return; e.preventDefault(); pb.querySelectorAll('.over-top,.over-bot').forEach((x) => x.classList.remove('over-top', 'over-bot')); const r = tr.getBoundingClientRect(); tr.classList.add(e.clientY > r.top + r.height / 2 ? 'over-bot' : 'over-top'); });
    pb.addEventListener('drop', (e) => { const tr = e.target.closest('tbody tr[data-r]'); if (!tr || dr == null) return; e.preventDefault(); const to = +tr.dataset.r + (tr.classList.contains('over-bot') ? 1 : 0); const [row] = body.splice(dr, 1); body.splice(to > dr ? to - 1 : to, 0, row); dr = null; mark(); paint(); });
    pn.querySelector('#dt-edt').onclick = () => { readBack(); edMode = !edMode; paint(); };
    pn.querySelector('#dt-sv').onclick = async () => {
      readBack();
      const b = pn.querySelector('#dt-sv'); b.disabled = true;
      const rows = body.filter((r) => r.some((x) => x.v !== ''));
      const grid = head.concat(rows.map((r) => r.map((x) => { const o = { v: x.v }; if (x.c > 1) o.c = x.c; if (isNumTxt(x.v)) o.n = 1; return o; })));
      const data = { judul: t.judul, foot: t.foot, footEdited: true, head: head.length, grid };
      if (!rows.length) data.blank = { rows: Math.max(1, body.length), tpl: tplOf().map((x) => x.c || 1) };
      const { error } = await EP.sb.from(TB).update({ data, nrow: rows.length, ncol: t.ncol, judul: t.judul.join(' · ').slice(0, 500), updated_at: new Date().toISOString() }).eq('id', t.id);
      b.disabled = false;
      if (error) return EP.toast(error.message, true);
      D.cache.delete(t.id); dirty = false; pn.querySelector('#dt-dirty').textContent = '';
      const li = (D.list || []).find((x) => x.id === t.id); if (li) { li.nrow = rows.length; li.judul = t.judul.join(' · '); }
      EP.toast('Tersimpan (' + rows.length + ' baris)');
      pn.querySelector('#dt-cnt').textContent = body.length + ' baris';
    };
  }
})();
