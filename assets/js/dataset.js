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
    if (/PPKLH/.test(s)) return 'Bidang Pengendalian Pencemaran dan Kerusakan Lingkungan Hidup';
    if (/PSLB3/.test(s)) return 'Bidang Pengelolaan Sampah dan Limbah B3';
    if (/TPKLH/.test(s)) return 'Bidang Penaatan dan Peningkatan Kapasitas Lingkungan Hidup';
    if (/^IKK/.test(s)) return 'DATA IKK';
    if (/STATISTIK SEKTORAL|DSSD/.test(s)) return 'Statistik Sektoral';
    if (/^TABEL/.test(s)) return 'DATA UMUM';
    return 'Lainnya';
  };
  EP.dsParseFile = async function (file) {
    const buf = await file.arrayBuffer(), name = file.name;
    const tabs = /\.docx$/i.test(name) ? parseDocx(buf, cleanName(name)) : /\.xlsx?$/i.test(name) ? parseXlsx(buf, name) : [];
    const f = cleanName(name);
    return tabs.map((t, i) => Object.assign(t, { file: f, grup: grupOf(f), urut: i + 1 }));
  };

  /* ===================== DATA ===================== */
  const GO = ['DATA IKK', 'DATA UMUM', 'Bidang Tata Lingkungan', 'Bidang Pengendalian Pencemaran dan Kerusakan Lingkungan Hidup', 'Bidang Pengelolaan Sampah dan Limbah B3', 'Bidang Penaatan dan Peningkatan Kapasitas Lingkungan Hidup', 'Statistik Sektoral', 'Lainnya'];
  const gi = (g) => { const i = GO.indexOf(g); return i < 0 ? 50 : i; };
  const curY = () => String(EP.state.year || new Date().getFullYear());
  // Tabel sama untuk semua tahun: daftar & format diambil dari tahun induk; isian disimpan per tahun (kunci = file|sheet)
  const keyOf = (x) => x.file + '|' + x.sheet;
  const masterY = () => String((EP.state.settings || {}).data_master || (EP.state.settings || {}).tahun_aktif || curY());
  async function loadList() {
    const M = masterY();
    const [r1, r2] = await Promise.all([
      EP.sb.from(TB).select('id,grup,file,sheet,kode,judul,urut,nrow,ncol,tahun,fg:data->>fgrp').eq('tahun', +M).order('urut'),
      EP.sb.from(TB).select('id,tahun,file,sheet,nrow')]);
    if (r1.error) { D.list = null; D.err = r1.error.message; return; }
    D.list = (r1.data || []).sort((a, b) => gi(a.grup) - gi(b.grup) || (a.urut || 0) - (b.urut || 0)); D.y = M; D.err = '';
    D.yrs = {}; (r2.data || []).forEach((r) => { ((D.yrs[keyOf(r)] = D.yrs[keyOf(r)] || {}))[String(r.tahun)] = { id: r.id, nrow: r.nrow || 0 }; });
  }
  const FMT = ['judul', 'foot', 'footEdited', 'colW', 'orient', 'ttd', 'ttdPos', 'ttdAlign', 'ttdX', 'ttdY', 'fsJ', 'fsT', 'fsS', 'mode', 'fgrp'];
  // id baris tabel untuk tahun y; bila belum ada, dibuat dari format tabel induk (isian kosong)
  async function rowFor(mid, y) {
    const m = (D.list || []).find((x) => x.id === mid); if (!m) throw new Error('Tabel tidak ditemukan.');
    const k = keyOf(m), have = (D.yrs[k] || {})[y]; if (have) return have.id;
    const { data: src, error: e1 } = await EP.sb.from(TB).select('data,ncol').eq('id', mid).single(); if (e1) throw new Error(e1.message);
    const d = src.data || {}, head = d.head || 1, hd = (d.grid || []).slice(0, head), body = (d.grid || []).slice(head), data = { head, grid: hd };
    FMT.forEach((f) => { if (d[f] != null) data[f] = d[f]; });
    data.blank = { rows: Math.max(5, Math.min(15, d.blank ? d.blank.rows : body.length)), tpl: leafTpl(hd, src.ncol || m.ncol || 1) };
    const { data: ins, error } = await EP.sb.from(TB).insert({ tahun: +y, grup: m.grup, file: m.file, sheet: m.sheet, kode: m.kode, judul: m.judul, urut: m.urut, nrow: 0, ncol: src.ncol || m.ncol, data }).select('id').single();
    if (error) throw new Error(error.message);
    ((D.yrs[k] = D.yrs[k] || {}))[y] = { id: ins.id, nrow: 0 }; return ins.id;
  }
  // semua id baris (semua tahun) milik tabel yang sama
  const idsOf = (x) => { const m = D.yrs[keyOf(x)] || {}; const ids = Object.values(m).map((v) => v.id); if (!ids.includes(x.id)) ids.push(x.id); return ids; };
  // format (judul, kepala tabel, catatan, lebar kolom, pengaturan cetak) disamakan ke tahun lain; isian tahun lain tetap
  async function propagateFmt(t, head, ncol) {
    const others = idsOf(t).filter((id) => id !== t.id); if (!others.length) return;
    const { data: rows, error } = await EP.sb.from(TB).select('id,data').in('id', others); if (error) throw new Error(error.message);
    for (const r of rows || []) {
      const o = r.data || {}, body = (o.grid || []).slice(o.head || 1), nd = Object.assign({}, o, { head: head.length, grid: head.concat(body) });
      FMT.forEach((f) => { if (t[f] != null) nd[f] = t[f]; else delete nd[f]; });
      if (o.blank) nd.blank = { rows: o.blank.rows, tpl: leafTpl(head, ncol) };
      const { error: e2 } = await EP.sb.from(TB).update({ data: nd, ncol }).eq('id', r.id); if (e2) throw new Error(e2.message);
      D.cache.delete(r.id);
    }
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
        return Object.assign({}, r, { nrow: 0, data: { judul: d.judul, foot: d.foot, footEdited: d.footEdited, colW: d.colW, orient: d.orient, ttd: d.ttd, ttdPos: d.ttdPos, ttdAlign: d.ttdAlign, ttdX: d.ttdX, ttdY: d.ttdY, fsJ: d.fsJ, fsT: d.fsT, fsS: d.fsS, mode: d.mode, fgrp: d.fgrp, head, grid: (d.grid || []).slice(0, head), blank: tpl } }); });
    } else src = await fetch('assets/data/data-format.json?v=3').then((r) => r.json());
    const rows = src.map((r, i) => Object.assign({}, r, { tahun: +y, urut: i + 1, nrow: 0 }));
    for (let i = 0; i < rows.length; i += 20) { const { error } = await EP.sb.from(TB).insert(rows.slice(i, i + 20)); if (error) throw new Error(error.message); }
    return rows.length;
  }

  /* ===================== TAMPILAN ===================== */
  const CSS = `<style>
  .dt-tbl td,.dt-tbl th{padding-top:2px;padding-bottom:2px;line-height:1.3;vertical-align:middle}
  .dt-tbl td .icon-btn{width:24px;height:24px;border-radius:6px}.dt-tbl td .icon-btn svg{width:15px;height:15px}
  .dt-tbl .grp td{padding-top:4px;padding-bottom:4px}
  .dt-tbl .grp td{background:#EEF4FF;font-weight:700;color:#1D4ED8;letter-spacing:.04em;text-transform:uppercase;font-size:12px}
  .dt-tbl tr.dt-last td{background:#FEF9C3;transition:background .6s}
  .dt-tbl th,.dt-tbl td,.dt-tbl tbody tr td:first-child,.dt-tbl thead th:first-child{border:0!important;box-shadow:none!important}
  .dt-tbl tr.drag{opacity:.4}.dt-tbl tr.over-top td{box-shadow:inset 0 3px 0 var(--primary)!important}.dt-tbl tr.over-bot td{box-shadow:inset 0 -3px 0 var(--primary)!important}
  .dt-h{cursor:grab;color:#A0A3B1;text-align:center;user-select:none;font-size:15px;letter-spacing:-2px}.dt-h:active{cursor:grabbing}
  .dt-kd{width:100%;border:1px solid transparent;background:transparent;border-radius:4px;padding:3px 6px;font:inherit;font-weight:700;color:var(--ink)}
  .dt-kd:hover{border-color:var(--line)}.dt-kd:focus{border-color:var(--primary);background:#fff;outline:none;box-shadow:0 0 0 1px var(--primary)}
  .dt-acts{display:flex;gap:4px;justify-content:flex-end}
  .dt-fgk{margin-left:4px;white-space:nowrap;font-weight:700;color:var(--primary)}
  .dt-fgc{display:inline-block;margin-left:8px;padding:0 8px;border-radius:99px;background:#EEF4FF;color:#1D4ED8;font-size:11px;font-weight:600;line-height:18px;vertical-align:1px}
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
  .dt-jed [data-jl]{border-radius:4px;outline:none;cursor:text}.dt-jed [data-jl]:hover{background:#FFFCF2;box-shadow:0 0 0 1px #F5C77E}.dt-jed [data-jl]:focus{background:#fff;box-shadow:0 0 0 2px var(--primary)}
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
  .dt-ttd{margin:18px 0 0 auto;width:330px;text-align:center;font-size:12.5px;line-height:1.15}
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

  const isNoRow = (row) => { const a = (row || []).filter((x) => x && String(x.v).trim()); return a.length >= 2 && a.every((x) => /^\(?\d{1,2}\)?$/.test(String(x.v).trim())); };
  const tableHtml = (t) => {
    const head = t.grid.slice(0, t.head), body = t.grid.slice(t.head);
    const tr = (row, isH) => `<tr${isH && isNoRow(row) ? ' class="no"' : ''}>${row.map((x, j) => x ? `<${isH ? 'th' : 'td'}${isH ? ` data-ce="${j + (x.c || 1) - 1}"` : ''}${x.c > 1 ? ` colspan="${x.c}"` : ''}${x.r > 1 ? ` rowspan="${x.r}"` : ''}${!isH && (x.n || isNumTxt(x.v)) ? ' class="n"' : ''}>${esc(isH ? yrTxt(x.v, t.tahun) : x.v)}</${isH ? 'th' : 'td'}>` : '').join('')}</tr>`;
    const cw = Array.isArray(t.colW) && t.colW.length === t.ncol ? t.colW : null, tot = cw ? cw.reduce((a, b) => a + b, 0) : 0;
    return `<table${cw ? ' style="table-layout:fixed"' : ''}>${cw ? `<colgroup>${cw.map((w) => `<col style="width:${(w / tot * 100).toFixed(2)}%">`).join('')}</colgroup>` : ''}<thead>${head.map((r) => tr(r, true)).join('')}</thead><tbody>${body.map((r) => tr(r, false)).join('')}</tbody></table>`;
  };
  EP.dsTableHtml = (t) => ({ html: tableHtml(t) });
  // pengaturan cetak per tabel: orientasi, teks & posisi tanda tangan
  const orientOf = (t) => (t.orient === 'portrait' || t.orient === 'landscape' ? t.orient : (t.ncol || 0) > 6 ? 'landscape' : 'portrait');
  const TTD_POS = { kiri: '0 auto 0 0', tengah: '0 auto', kanan: '0 0 0 auto' };
  const TTD_AL = ['left', 'center', 'right'];
  const num = (v) => (isFinite(+v) ? +v : 0);
  // teks tanda tangan hasil edit: hanya format sederhana (tebal, garis bawah, miring, baris baru)
  const cleanTtd = (html) => {
    const src = new DOMParser().parseFromString('<div>' + String(html || '') + '</div>', 'text/html').body.firstChild, out = document.createElement('div');
    const walk = (from, to) => from.childNodes.forEach((n) => {
      if (n.nodeType === 3) return to.appendChild(document.createTextNode(n.textContent));
      if (n.nodeType !== 1 || n.hasAttribute('data-x')) return;
      const tg = n.tagName.toLowerCase();
      if (tg === 'br') return to.appendChild(document.createElement('br'));
      if (tg === 'div' || tg === 'p') { if (to.lastChild && to.lastChild.nodeName !== 'BR') to.appendChild(document.createElement('br')); walk(n, to); return; }
      const k = { b: 'b', strong: 'b', u: 'u', i: 'i', em: 'i' }[tg];
      if (k) { const e = document.createElement(k); to.appendChild(e); walk(n, e); } else walk(n, to);
    });
    walk(src, out); return out.innerHTML;
  };
  // tinggi baris data: satu pengaturan untuk semua tabel (ep_settings.data_rowh)
  const rowHG = () => num((EP.state.settings || {}).data_rowh);
  async function setRowH(v) {
    v = v ? String(v) : ''; EP.state.settings = EP.state.settings || {}; EP.state.settings.data_rowh = v;
    const { error } = await EP.sb.from('ep_settings').upsert([{ k: 'data_rowh', v }]); if (error) EP.toast('Tinggi baris gagal disimpan: ' + error.message, true);
  }
  const docHtml = (t) => {
    const land = orientOf(t) === 'landscape', pos = TTD_POS[t.ttdPos] || TTD_POS.kanan, fsJ = num(t.fsJ) || 11, fsT = num(t.fsT) || 9, fsS = num(t.fsS) || 10;
    return `<html><head><meta charset="utf-8"><title>${esc(namaFile(t))}</title><style>@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:12mm 12mm 14mm}
      body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#000;margin:0}h4{text-align:center;margin:0;line-height:1.2;font-size:${fsJ}pt}h4:first-of-type{margin-bottom:3px}h4+h4{font-weight:bold;font-size:${fsJ - 0.5}pt}
      table{border-collapse:collapse;width:100%;margin-top:10px;font-size:${fsT}pt}th,td{border:1px solid #000;padding:3px 5px;vertical-align:top;white-space:pre-line}th{background:#E8E8E8;text-align:center;vertical-align:middle;padding-top:.5em;padding-bottom:.5em;line-height:1.25}tr.no th{padding-top:1px;padding-bottom:1px;line-height:1.1;font-size:.9em}td.n{text-align:right}thead{display:table-header-group}tr{page-break-inside:avoid}
      .sp{height:22px}${rowHG() ? `tbody td{height:${rowHG()}mm;vertical-align:middle}` : ''}@media screen{tbody td.rh{cursor:row-resize}body.rh-on{cursor:row-resize;user-select:none}}tr,h4{page-break-after:auto}h4{page-break-after:avoid}.kop{display:block;width:calc(100% + 12mm);max-width:none;height:auto;margin:-6mm -6mm 12px}td:empty::after{content:"\\00a0"}.ft{margin-top:10px;white-space:pre-line;font-size:${fsT}pt}.ttd{font-size:${fsS}pt;margin:${pos};margin-top:calc(24px + ${num(t.ttdY)}mm);position:relative;left:${num(t.ttdX)}mm;width:max-content;min-width:62mm;max-width:100%;text-align:${TTD_AL.includes(t.ttdAlign) ? t.ttdAlign : 'center'};line-height:1.15;page-break-inside:avoid}
      @media screen{.ttd.mv{cursor:move;border-radius:4px}.ttd.mv:hover{outline:2px dashed #93C5FD;outline-offset:4px}.ttd.drag{outline:2px solid #2F80D8;outline-offset:4px;background:#F5F9FF;user-select:none}.ttd[contenteditable]{outline:2px dashed #2F80D8;outline-offset:4px;background:#F5F9FF;cursor:text}.ttd[contenteditable]:focus{outline-style:solid}}</style></head><body>
      ${land ? '' : `<img class="kop" src="${esc(new URL('assets/img/kop-dlh.png', location.href).href)}" alt="Kop Dinas Lingkungan Hidup Kabupaten Bengkalis">`}${(t.parts || [t]).map((p, i) => `${i ? '<div class="sp"></div>' : ''}${(p.judul || []).map((x) => `<h4>${esc(yrTxt(x, p.tahun))}</h4>`).join('')}${tableHtml(p)}${(p.foot || []).length ? `<div class="ft">${p.foot.map(esc).join('\n')}</div>` : ''}`).join('')}<div class="ttd">${t.ttd ? cleanTtd(t.ttd).replace(/(\.{3,}\s*)20\d\d\b/, '$1' + t.tahun) : ttdHtml(t.tahun)}</div></body></html>`;
  };
  // simpan pengaturan cetak langsung ke database (tanpa menyentuh isian tabel yang belum disimpan)
  async function savePrefs(id, patch, t) {
    const ids = t && t.file ? idsOf(t) : [id];
    for (const i of ids) {
      const { data: row, error: e1 } = await EP.sb.from(TB).select('data').eq('id', i).single(); if (e1) throw new Error(e1.message);
      const data = Object.assign({}, row.data, patch); Object.keys(patch).forEach((k) => { if (patch[k] == null) delete data[k]; });
      const { error } = await EP.sb.from(TB).update({ data }).eq('id', i); if (error) throw new Error(error.message);
      D.cache.delete(i);
    }
  }
  const namaFile = (t) => t.fname ? String(t.fname).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) : `${t.kode ? 'Tabel ' + t.kode + ' ' : ''}${namaOf({ judul: t.judul.join(' · '), sheet: t.sheet })} ${t.tahun}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  function preview(t, onPrefs) {
    if (!EP.docViewer) { const w = window.open('', '_blank'); w.document.write(docHtml(t)); w.document.close(); return; }
    const ed = EP.canEdit(), sub = () => `Tahun ${t.tahun} · A4 ${orientOf(t) === 'landscape' ? 'mendatar' : 'tegak'}`;
    const ctl = `<label>Kertas <select id="dvo-or"><option value="portrait">Tegak</option><option value="landscape">Mendatar</option></select></label>
      <label>Teks judul <select id="dvo-fj">${[9, 10, 11, 12, 13, 14, 16, 18].map((v) => `<option value="${v}">${v} pt</option>`).join('')}</select></label>
      <label>Tinggi baris <select id="dvo-rh"><option value="0">Otomatis</option>${[5, 6, 7, 8, 9, 10, 12, 14, 16, 20].map((v) => `<option value="${v}">${v} mm</option>`).join('')}</select></label>
      <label>Teks tabel <select id="dvo-ft">${[6, 7, 7.5, 8, 8.5, 9, 9.5, 10, 11, 12].map((v) => `<option value="${v}">${v} pt</option>`).join('')}</select></label>`;
    let editing = false, typed = false, tmr = 0, api;
    const persist = async (patch) => {
      Object.assign(t, patch); Object.keys(patch).forEach((k) => { if (patch[k] == null) delete t[k]; });
      if (onPrefs) onPrefs(patch);
      if (!ed || !t.id) return;
      try { await savePrefs(t.id, patch, t); } catch (e) { EP.toast('Pengaturan cetak gagal disimpan: ' + e.message, true); }
    };
    const AL_IC = { left: '<path d="M3 6h18M3 10h12M3 14h18M3 18h12"/>', center: '<path d="M3 6h18M6 10h12M3 14h18M6 18h12"/>', right: '<path d="M3 6h18M9 10h12M3 14h18M9 18h12"/>' };
    const svg = (p2) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${p2}</svg>`;
    const hook = () => {
      const d = api.el.querySelector('#dv-if').contentDocument, el = d && d.querySelector('.ttd'); if (!el || !ed) return;
      el.classList.toggle('mv', !editing); el.title = editing ? '' : 'Seret untuk menggeser · klik 2x untuk mengedit teks';
      if (editing) { el.contentEditable = 'true'; el.focus(); } else el.removeAttribute('contenteditable');
      if (el._mv) return; el._mv = 1;
      // bilah kecil di atas blok: pegangan geser + rata teks (tidak ikut tercetak / tersimpan)
      if (!d.getElementById('ttd-tb-css')) { const st = d.createElement('style'); st.id = 'ttd-tb-css'; st.textContent = `.ttd-tb{position:absolute;top:-34px;left:50%;transform:translateX(-50%);display:none;gap:2px;background:#fff;border:1px solid #CBD5E1;border-radius:8px;padding:3px;box-shadow:0 2px 8px rgba(15,23,42,.15);font:12px Arial;white-space:nowrap;z-index:5}
        .ttd:hover .ttd-tb,.ttd[contenteditable] .ttd-tb,.ttd.drag .ttd-tb{display:flex}.ttd-tb b{display:grid;place-items:center;width:26px;height:24px;border-radius:5px;color:#334155;cursor:pointer;font-weight:400}
        .ttd-tb b:hover{background:#EEF4FF;color:#1D4ED8}.ttd-tb b.on{background:#DBEAFE;color:#1D4ED8}.ttd-tb b.h{cursor:move;width:auto;padding:0 8px;gap:4px;display:flex;align-items:center}@media print{.ttd-tb{display:none!important}}`; d.head.appendChild(st); }
      const tb = d.createElement('span'); tb.className = 'ttd-tb'; tb.setAttribute('data-x', '1'); tb.contentEditable = 'false';
      const al = () => (TTD_AL.includes(t.ttdAlign) ? t.ttdAlign : 'center');
      tb.innerHTML = `<b class="h" data-a="drag" title="Seret untuk menggeser">${svg('<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>')} Geser</b>` + ['left', 'center', 'right'].map((k) => `<b data-a="${k}" class="${al() === k ? 'on' : ''}" title="Rata ${{ left: 'kiri', center: 'tengah', right: 'kanan' }[k]}">${svg(AL_IC[k])}</b>`).join('') + `<b data-a="fs-" title="Perkecil teks tanda tangan" style="font-weight:700">A−</b><b class="h" data-a="fsv" style="cursor:default;padding:0 4px;color:#64748B">${num(t.fsS) || 10} pt</b><b data-a="fs+" title="Perbesar teks tanda tangan" style="font-weight:700;font-size:14px">A+</b>` + `<b class="h" data-a="reset" title="Kembalikan teks tanda tangan bawaan (dari data Pegawai)" style="cursor:pointer">Default</b>`;
      el.appendChild(tb);
      tb.addEventListener('mousedown', (e) => { const b = e.target.closest('b[data-a]'); if (!b || b.dataset.a === 'drag') return; e.preventDefault(); e.stopPropagation();
        if (b.dataset.a === 'fsv') return;
        if (b.dataset.a === 'fs-' || b.dataset.a === 'fs+') { const cur = num(t.fsS) || 10, nv = Math.max(7, Math.min(16, cur + (b.dataset.a === 'fs+' ? 0.5 : -0.5))); if (nv === cur) return; el.style.fontSize = nv + 'pt'; tb.style.fontSize = '12px'; const fv = tb.querySelector('[data-a="fsv"]'); if (fv) fv.textContent = nv + ' pt'; persist({ fsS: nv }); return; }
        if (b.dataset.a === 'reset') { clearTimeout(tmr); typed = false; editing = false; persist({ ttd: null }); reload(); return; }
        el.style.textAlign = b.dataset.a; tb.querySelectorAll('b[data-a]').forEach((x) => x.classList.toggle('on', x === b)); const sel = api.el.querySelector('#dvo-al'); if (sel) sel.value = b.dataset.a; persist({ ttdAlign: b.dataset.a }); });
      // geser ke segala arah (posisi tersimpan dalam mm); saat mengedit teks, geser lewat pegangan "Geser"
      el.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const viaHandle = !!e.target.closest('b[data-a="drag"]'); if (editing && !viaHandle) return; if (e.target.closest('.ttd-tb') && !viaHandle) return;
        e.preventDefault();
        const zm = parseFloat(d.body.style.zoom) || 1, mm = 96 / 25.4, x0 = e.clientX, y0 = e.clientY, X0 = num(t.ttdX), Y0 = num(t.ttdY);
        const pg = el.closest('.pg') || d.body, r0 = el.getBoundingClientRect(), pr = pg.getBoundingClientRect(), pad = (parseFloat(d.defaultView.getComputedStyle(pg).paddingLeft) || 0) * zm;
        const minDx = (pr.left + pad - r0.left) / zm / mm, maxDx = (pr.right - pad - r0.right) / zm / mm;
        let X = X0, Y = Y0; el.classList.add('drag');
        const mv = (ev) => {
          const dx = Math.max(Math.min(minDx, 0), Math.min(Math.max(maxDx, 0), (ev.clientX - x0) / zm / mm)), dy = (ev.clientY - y0) / zm / mm;
          X = Math.round((X0 + dx) * 2) / 2; Y = Math.max(-40, Math.round((Y0 + dy) * 2) / 2);
          el.style.left = X + 'mm'; el.style.marginTop = `calc(24px + ${Y}mm)`;
        };
        const up = () => { d.removeEventListener('mousemove', mv); d.removeEventListener('mouseup', up); el.classList.remove('drag'); if (X !== X0 || Y !== Y0) persist({ ttdX: Math.round(X * 10) / 10, ttdY: Math.round(Y * 10) / 10 }); };
        d.addEventListener('mousemove', mv); d.addEventListener('mouseup', up);
      });
      // klik 2x = edit teks; klik di luar / Esc = selesai (tersimpan otomatis)
      el.addEventListener('dblclick', (e) => { if (editing || e.target.closest('.ttd-tb')) return; editing = true; hook(); const r = d.caretRangeFromPoint && d.caretRangeFromPoint(e.clientX, e.clientY); if (r) { const sl = d.getSelection(); sl.removeAllRanges(); sl.addRange(r); } });
      const finish = () => { if (!editing) return; if (typed) { clearTimeout(tmr); typed = false; const h = cleanTtd(el.innerHTML); if (h !== (t.ttd || '')) persist({ ttd: h }); } editing = false; hook(); };
      el.addEventListener('focusout', (e) => { if (e.relatedTarget && el.contains(e.relatedTarget)) return; setTimeout(() => { if (d.activeElement !== el) finish(); }, 0); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); el.blur(); finish(); } });
      el.addEventListener('input', () => { typed = true; clearTimeout(tmr); tmr = setTimeout(() => { const h = cleanTtd(el.innerHTML); if (h !== (t.ttd || '')) persist({ ttd: h }); }, 700); });
    };
    // lebar kolom di pratinjau: seret garis tepi kanan kepala kolom (lebar total tabel tetap selebar halaman)
    const colHook = () => {
      const d = api.el.querySelector('#dv-if').contentDocument; if (!d || !ed || d._cw || t.parts) return; d._cw = 1;
      const st = d.createElement('style'); st.textContent = '@media screen{th[data-ce]{position:relative}.cw-h{position:absolute;top:0;right:-4px;width:8px;height:100%;cursor:col-resize;z-index:3}.cw-h:hover,.cw-h.on{background:rgba(47,128,216,.35)}body.cw-on{cursor:col-resize;user-select:none}}@media print{.cw-h{display:none}}';
      d.head.appendChild(st);
      d.querySelectorAll('th[data-ce]').forEach((th) => { const k = +th.dataset.ce; if (k >= t.ncol - 1) return; const h = d.createElement('span'); h.className = 'cw-h'; h.dataset.k = k; h.title = 'Seret untuk mengubah lebar kolom'; th.appendChild(h); });
      const measure = (tbl) => {
        const tb = tbl.tBodies[0] || tbl.createTBody(), r = tb.insertRow(0);
        for (let c = 0; c < t.ncol; c++) { const td = r.insertCell(); td.style.cssText = 'padding:0;border:0;height:0'; }
        const w = [...r.cells].map((c) => c.getBoundingClientRect().width); r.remove(); return w;
      };
      d.addEventListener('mousedown', (e) => {
        const h = e.target.closest('.cw-h'); if (!h || e.button !== 0) return; e.preventDefault(); e.stopPropagation();
        const k = +h.dataset.k, tbl = h.closest('table'), zm = parseFloat(d.body.style.zoom) || 1, x0 = e.clientX;
        const W0 = Array.isArray(t.colW) && t.colW.length === t.ncol ? t.colW.slice() : measure(tbl);
        const sum = W0.reduce((a, b) => a + b, 0), pxW = tbl.getBoundingClientRect().width, f = sum / pxW, minW = 40 * f;
        let W = W0.slice(); h.classList.add('on'); d.body.classList.add('cw-on');
        const apply = () => d.querySelectorAll('table').forEach((tb) => {
          if (!tb.querySelector('th[data-ce]')) return; tb.style.tableLayout = 'fixed';
          let cg = tb.querySelector(':scope > colgroup'); if (!cg) { cg = d.createElement('colgroup'); W.forEach(() => cg.appendChild(d.createElement('col'))); tb.insertBefore(cg, tb.firstChild); }
          [...cg.children].forEach((c, i) => { c.style.width = (W[i] / sum * 100).toFixed(2) + '%'; });
        });
        const mv = (ev) => { const dx = (ev.clientX - x0) * f; let a = W0[k] + dx, b = W0[k + 1] - dx; if (a < minW) { b -= minW - a; a = minW; } if (b < minW) { a -= minW - b; b = minW; } W = W0.slice(); W[k] = a; W[k + 1] = b; apply(); };
        const up = () => { d.removeEventListener('mousemove', mv); d.removeEventListener('mouseup', up); h.classList.remove('on'); d.body.classList.remove('cw-on'); if (W[k] !== W0[k]) persist({ colW: W.map((x) => Math.round(x * 10) / 10) }); };
        d.addEventListener('mousemove', mv); d.addEventListener('mouseup', up);
      }, true);
    };
    // tinggi baris data: seret garis bawah baris di pratinjau (berlaku untuk semua baris data)
    const rowHook = () => {
      const d = api.el.querySelector('#dv-if').contentDocument; if (!d || !ed || d._rh) return; d._rh = 1;
      const mm = 96 / 25.4, near = (e, td) => { const r = td.getBoundingClientRect(); return r.bottom - e.clientY <= 4 * (parseFloat(d.body.style.zoom) || 1); };
      d.addEventListener('mousemove', (e) => { if (d.body.classList.contains('rh-on')) return; const td = e.target.closest && e.target.closest('tbody td'); d.querySelectorAll('td.rh').forEach((x) => x !== td && x.classList.remove('rh')); if (td) td.classList.toggle('rh', near(e, td)); });
      d.addEventListener('mousedown', (e) => {
        const td = e.target.closest && e.target.closest('tbody td'); if (!td || e.button !== 0 || !near(e, td)) return; e.preventDefault(); e.stopPropagation();
        const zm = parseFloat(d.body.style.zoom) || 1, y0 = e.clientY, h0 = td.parentElement.getBoundingClientRect().height / zm / mm;
        let H = h0; d.body.classList.add('rh-on');
        let st = d.getElementById('rh-live'); if (!st) { st = d.createElement('style'); st.id = 'rh-live'; d.head.appendChild(st); }
        const mv = (ev) => { H = Math.max(4, Math.min(40, Math.round((h0 + (ev.clientY - y0) / zm / mm) * 2) / 2)); st.textContent = `tbody td{height:${H}mm;vertical-align:middle}`; };
        const up = () => { d.removeEventListener('mousemove', mv); d.removeEventListener('mouseup', up); d.body.classList.remove('rh-on'); if (Math.abs(H - h0) >= 0.5) { setRowH(H); if (api._rhSel) api._rhSel(); } };
        d.addEventListener('mousemove', mv); d.addEventListener('mouseup', up);
      }, true);
    };
    const reload = () => { api.set(docHtml(t)); api.sub(sub()); };
    api = EP.docViewer({ title: t.parts ? t.fname : (t.kode ? 'Tabel ' + t.kode : t.sheet) + ' · ' + namaOf({ judul: t.judul.join(' · '), sheet: t.sheet }).slice(0, 80), sub: sub(), controls: ctl, render: () => docHtml(t), fileName: () => namaFile(t), onXls: (d, raw, name, mg) => exportXlsx(t, mg),
      onMount: (a) => {
        const $ = (q) => a.el.querySelector(q);
        a.el.querySelector('#dv-if').addEventListener('load', () => { hook(); colHook(); rowHook(); });
        $('#dvo-or').value = orientOf(t);
        $('#dvo-or').onchange = (e) => { persist({ orient: e.target.value }); reload(); };
        $('#dvo-fj').value = String(num(t.fsJ) || 11); $('#dvo-ft').value = String(num(t.fsT) || 9);
        $('#dvo-fj').onchange = (e) => { persist({ fsJ: +e.target.value }); reload(); };
        $('#dvo-ft').onchange = (e) => { persist({ fsT: +e.target.value }); reload(); };
        const rhSel = () => { const v = rowHG(), o = $('#dvo-rh'); if (v && ![...o.options].some((x) => +x.value === v)) o.insertAdjacentHTML('beforeend', `<option value="${v}">${v} mm</option>`); o.value = String(v || 0); };
        rhSel(); a._rhSel = rhSel;
        $('#dvo-rh').onchange = async (e) => { await setRowH(+e.target.value || 0); reload(); };
        if (!ed) return;
      } });
    return api;
  }
  // Ekspor Excel = tampilan cetak/PDF (kop, judul, ukuran teks, lebar kolom, garis, catatan, tanda tangan & posisinya)
  function exportXlsx(t, mg) {
    if (EP.htmlToXlsx) return EP.htmlToXlsx(mg ? mg(docHtml(t)) : docHtml(t), namaFile(t));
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
    const ed = EP.canEdit(), y = masterY();
    if (D.list === null || D.y !== y) { view.innerHTML = '<div class="card card-b">Memuat data…</div>'; await loadList(); }
    if (D.list && !D.list.length && ed && !D.seeded[y]) {
      D.seeded[y] = true; view.innerHTML = `<div class="card card-b">Menyiapkan format tabel data tahun ${esc(y)}…</div>`;
      try { const n = await seedYear(y); await loadList(); EP.toast(`${n} format tabel data tahun ${y} disiapkan`); } catch (e) { EP.toast('Gagal menyiapkan format: ' + e.message, true); }
    }
    if (D.list === null) { view.innerHTML = `<div class="card"><div class="card-h"><h3>Data</h3></div><div class="card-b"><p>Tabel data belum tersedia di database.</p><p class="muted">${esc(D.err)}</p></div></div>`; return; }
    const grups = [...new Set(D.list.map((x) => x.grup))].sort((a, b) => gi(a) - gi(b) || a.localeCompare(b));
    if (D.grup && !grups.includes(D.grup)) D.grup = '';
    const L = D.list.filter((x) => (!D.grup || x.grup === D.grup) && !(x.fg && fgMembers(x).length > 1 && fgMembers(x)[0].id !== x.id));
    const nc = ed ? 4 : 3;
    view.innerHTML = CSS + `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Data Tahun ${esc(curY())}</h3><div class="spacer"></div>
        <select class="input" id="dt-fg" style="width:250px;height:32px;padding:0 8px" title="Filter bidang"><option value="">Semua Bidang (${D.list.length})</option>${grups.map((g) => `<option${g === D.grup ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select>
        ${ed ? `<button class="btn sm" id="dt-imp" title="Isi tabel dari file Excel/Word data dukung">${EP.icon('upload')} Impor File</button><button class="btn sm primary" id="dt-add">${EP.icon('plus')} Tambah Data</button>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl dt-tbl"><thead><tr>${ed ? '<th style="width:28px"></th>' : ''}<th style="width:130px">No. Tabel</th><th>Nama Data</th><th style="width:84px"></th></tr></thead><tbody id="dt-body">
      ${L.map((x, i) => `${!i || L[i - 1].grup !== x.grup ? `<tr class="grp" data-g="${esc(x.grup)}"><td colspan="${nc}">${esc(x.grup)}</td></tr>` : ''}<tr data-id="${x.id}"${ed ? ' draggable="true"' : ''}>${ed ? '<td class="dt-h" title="Seret untuk memindahkan">⋮⋮</td>' : ''}
        <td><a href="#" class="dt-kl" data-pv="${x.id}" title="Pratinjau">${esc(kdOf(x) || '—')}</a></td>
        <td>${fgMembers(x).length > 1 ? `${esc(x.fg)}<span class="dt-fgc" title="${esc(fgMembers(x).map((m) => (m.kode ? m.kode + ' ' : '') + yrTxt(namaOf(m), y)).join('\n'))}">${fgMembers(x).length} tabel · 1 sheet</span>` : esc(yrTxt(namaOf(x), y))}</td>
        <td><div class="dt-acts">${ed ? `<button class="icon-btn" data-in="${x.id}" title="Buka tabel input data" style="color:var(--primary)">${EP.icon('table')}</button><button class="icon-btn" data-ef="${x.id}" title="Ubah nama tabel (No. Tabel, nama data, bidang)" style="color:var(--primary)">${EP.icon('edit')}</button>` : `<button class="icon-btn" data-in="${x.id}" title="Lihat data" style="color:var(--primary)">${EP.icon('table')}</button>`}</div></td></tr>`).join('') || `<tr><td colspan="${nc}" class="muted" style="text-align:center;padding:24px">Belum ada data.</td></tr>`}
      </tbody></table></div></div>`;
    const tb = view.querySelector('#dt-body');
    // kembali dari form input: arahkan ke baris tabel yang terakhir dibuka
    if (D.lastId) {
      const tr = tb.querySelector(`tr[data-id="${D.lastId}"]`); D.lastId = null;
      if (tr) requestAnimationFrame(() => { tr.scrollIntoView({ block: 'center' }); tr.classList.add('dt-last'); const bt = tr.querySelector('[data-in],[data-ef]'); if (bt) bt.focus({ preventScroll: true }); setTimeout(() => tr.classList.remove('dt-last'), 2500); });
    }
    view.querySelector('#dt-fg').onchange = (e) => { D.grup = e.target.value; EP.views.data(view); };
    tb.addEventListener('click', async (e) => {
      const pv = e.target.closest('[data-pv]'), inb = e.target.closest('[data-in]'), del = e.target.closest('[data-del]');
      if (pv) { e.preventDefault(); try { preview(await loadOne(+pv.dataset.pv)); } catch (er) { EP.toast(er.message, true); } }
      if (inb) { e.preventDefault(); openAny(+inb.dataset.in, view, curY()); }
      if (del) {
        const x = D.list.find((r) => r.id === +del.dataset.del);
        if (!x || !(await dtAsk({ kind: 'danger', title: 'Hapus data?', msg: `"${(x.kode ? 'Tabel ' + x.kode + ' ' : '') + namaOf(x)}" tahun ${y} akan dihapus dan tidak dapat dibatalkan.`, buttons: [{ v: 1, label: 'Hapus', cls: 'red' }] }))) return;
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
      try { for (const r of chg) { const { error } = await EP.sb.from(TB).update({ urut: r.urut, grup: r.grup }).in('id', idsOf(r)); if (error) throw new Error(error.message); } }
      catch (er) { EP.toast(er.message, true); await loadList(); EP.views.data(view); }
    });
    view.querySelector('#dt-add').onclick = () => addData(view, grups);
    view.querySelector('#dt-imp').onclick = () => importFiles(view);
  };

  // ===== Impor File: isi tabel dari file data dukung (Excel/Word) sesuai aturan pemetaan =====
  // aturan: assets/data/impor-datadukung-*.json → { tahun, rules:[{ src, tab, keep|new, kode, judul }] }
  const RULE_FILES = ['assets/data/impor-datadukung-2025.json'];
  const normName = (n) => String(n).toLowerCase().replace(/\.(xlsx|xls|docx)$/i, '').replace(/^[0-9a-f]{8}-/, '').replace(/[^a-z0-9]/g, '');
  const cleanLines = (L) => {
    L = (L || []).filter((l) => !/DINAS LINGKUNGAN HIDUPJalan/.test(l)); const out = [];
    for (let i = 0; i < L.length; i++) {
      const l = String(L[i]).trim();
      if (/KEPALA DINAS/i.test(l)) { i++; while (i < L.length && (/^(KABUPATEN BENGKALIS|AGUS SUSANTO|PEMBINA|NIP\.)/i.test(String(L[i]).trim()) || !String(L[i]).trim())) i++; i--; continue; }
      if (/^Bengkalis,\s/.test(l)) continue;
      out.push(L[i]);
    }
    return out;
  };
  const impFoot = (t) => { const f = cleanLines(t.foot), out = []; for (const l of f) { if (/^\s*Tabel\s/.test(l)) break; out.push(l); } const i = out.findIndex((l) => /^\s*(catatan|sumber|keterangan|ket\.|\*)/i.test(l)); return i < 0 ? [] : out.slice(i); };
  const impTable = (t) => {
    const g = t.grid; let hd = t.head;
    const a = (r) => (r || []).filter((x) => x && String(x.v).trim());
    const isNo = (r) => { const v = a(r); return v.length >= 2 && v.every((x) => /^\(?\d{1,2}(\s*=.*)?\)?$/.test(String(x.v).trim()) || /^\(\d.*\)$/.test(String(x.v).trim())); };
    if (g.length > hd && isNo(g[hd])) hd++;
    const cp = (x) => { if (!x) return null; const o = { v: x.v || '' }; if (x.c > 1) o.c = x.c; if (x.r > 1) o.r = x.r; if (x.n) o.n = 1; return o; };
    const head = g.slice(0, hd).map((r) => r.map(cp));
    const sig = /KEPALA DINAS|NIP\.\s*19|^Bengkalis,\s/i;
    const body = g.slice(hd).filter((r) => !r.some((x) => x && sig.test(String(x.v)))).map((r) => r.map(cp));
    while (body.length && !a(body[body.length - 1]).length) body.pop();
    return { head, body, ncol: t.ncol, nrow: body.filter((r) => a(r).length).length, foot: impFoot(t) };
  };
  EP._dsImp = { impTable, normName };
  async function importFiles(view) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.xlsx,.xls,.docx';
    inp.onchange = async () => {
      const files = [...inp.files]; if (!files.length) return;
      let R = []; for (const u of RULE_FILES) { try { const j = await fetch(u + '?v=' + Date.now()).then((r) => r.json()); R = R.concat(j.rules.map((r) => Object.assign({ tahun: j.tahun }, r))); } catch (e) { /* abaikan */ } }
      EP.toast('Membaca ' + files.length + ' file…');
      const parsed = [];
      for (const f of files) { try { parsed.push({ name: f.name, n: normName(f.name), tabs: await EP.dsParseFile(f) }); } catch (e) { parsed.push({ name: f.name, n: normName(f.name), tabs: [], err: e.message }); } }
      // pasangkan aturan ↔ tabel (satu file sumber per aturan; file dengan nama sama diabaikan)
      const jobs = [], used = new Set();
      R.forEach((r) => {
        const src = normName(r.src), f = parsed.find((p) => p.n.endsWith(src)); if (!f) return;
        const t = typeof r.tab === 'number' ? f.tabs[r.tab] : f.tabs.find((x) => x.sheet === r.tab); if (!t) return;
        used.add(f.name); jobs.push({ r, t, file: f.name });
      });
      const skip = parsed.filter((p) => !used.has(p.name)).map((p) => p.name);
      if (!jobs.length) return dtAsk({ title: 'Tidak ada tabel yang cocok', msg: 'File yang dipilih tidak sesuai dengan aturan impor data dukung.', buttons: [] });
      const ok = await dtAsk({ title: 'Impor ' + jobs.length + ' tabel?', msg: `${jobs.length} tabel dari ${used.size} file akan diisikan ke tahun ${jobs[0].r.tahun}. Format tabel (judul & kepala kolom) disamakan untuk semua tahun; isian tahun lain dikosongkan.${skip.length ? ' File diabaikan: ' + skip.join(', ') + '.' : ''}`, buttons: [{ v: 1, label: 'Impor', cls: 'primary' }] });
      if (!ok) return;
      view.innerHTML = '<div class="card card-b" id="dt-impp">Mengimpor…</div>';
      const prog = (m) => { const e = document.getElementById('dt-impp'); if (e) e.textContent = m; };
      const M = masterY(), fail = [];
      for (let i = 0; i < jobs.length; i++) {
        const { r, t } = jobs[i]; prog(`Mengimpor ${i + 1} / ${jobs.length} …`);
        try {
          const T = impTable(t), Y = +r.tahun;
          let m;
          if (r.keep) { m = (D.list || []).find((x) => x.id === r.keep); if (!m) throw new Error('tabel tujuan tidak ditemukan'); }
          else {
            const { data: ex } = await EP.sb.from(TB).select('id,grup,file,sheet,kode,judul,urut').eq('tahun', +M).eq('file', r.new.file).eq('sheet', r.new.sheet);
            m = ex && ex[0];
            if (!m) {
              const { data: mx } = await EP.sb.from(TB).select('urut').eq('tahun', +M).eq('grup', r.new.grup).order('urut', { ascending: false }).limit(1);
              const row = { tahun: +M, grup: r.new.grup, file: r.new.file, sheet: r.new.sheet, kode: r.kode || null, judul: r.new.judul, urut: ((mx && mx[0] && mx[0].urut) || 0) + 1, nrow: 0, ncol: T.ncol, data: {} };
              const { data: ins, error } = await EP.sb.from(TB).insert(row).select('id,grup,file,sheet,kode,judul,urut').single(); if (error) throw new Error(error.message); m = ins;
            }
          }
          const fmt = { judul: r.judul, foot: T.foot, footEdited: true, head: T.head.length, grid: T.head };
          const blank = { rows: Math.max(5, Math.min(15, T.body.length)), tpl: leafTpl(T.head, T.ncol) };
          let { data: rows, error: e1 } = await EP.sb.from(TB).select('id,tahun,ncol,data').eq('file', m.file).eq('sheet', m.sheet); if (e1) throw new Error(e1.message);
          if (!rows.some((x) => x.tahun === Y)) {
            const { data: ins, error } = await EP.sb.from(TB).insert({ tahun: Y, grup: m.grup, file: m.file, sheet: m.sheet, kode: r.kode || m.kode, judul: m.judul, urut: m.urut, nrow: 0, ncol: T.ncol, data: {} }).select('id,tahun,ncol,data').single();
            if (error) throw new Error(error.message); rows.push(ins);
          }
          for (const x of rows) {
            const keep = Object.assign({}, x.data || {}); ['grid', 'head', 'judul', 'foot', 'footEdited', 'blank'].forEach((k) => delete keep[k]); if (x.ncol !== T.ncol) delete keep.colW;
            const isY = x.tahun === Y && T.body.length;
            const data = Object.assign(keep, fmt, isY ? { grid: T.head.concat(T.body) } : { blank });
            const upd = { data, nrow: isY ? T.nrow : 0, ncol: T.ncol, grup: m.grup, updated_at: new Date().toISOString() }; if (r.kode) upd.kode = r.kode;
            const { error } = await EP.sb.from(TB).update(upd).eq('id', x.id); if (error) throw new Error(error.message);
            D.cache.delete(x.id);
          }
        } catch (e) { fail.push((r.kode || r.tab) + ': ' + e.message); }
      }
      D.list = null; await EP.views.data(view);
      dtAsk({ title: fail.length ? 'Impor selesai dengan catatan' : 'Impor selesai', msg: `${jobs.length - fail.length} dari ${jobs.length} tabel berhasil diimpor.${fail.length ? ' Gagal: ' + fail.join('; ') : ''}`, kind: fail.length ? 'warn' : 'warn', buttons: [] });
    };
    inp.click();
  }

  // ===== Form edit data (dibuka dari No. Tabel): No. Tabel, nama data, bidang =====
  function editForm(id, view, grups) {
    const x = D.list.find((r) => r.id === id); if (!x) return; const y = curY();
    EP.modal({
      title: 'Edit Data' + (x.kode ? ' · Tabel ' + x.kode : ''), size: 'sm',
      body: `<div class="field"><label>No. Tabel</label><input class="input" id="ef-kd" value="${esc(x.kode || '')}" placeholder="mis. 10.3.1"></div>
        <div class="field"><label>Nama Data</label><textarea class="input" id="ef-nm" rows="3">${esc(yrTxt(namaOf(x), y))}</textarea></div>
        <div class="field"><label>Bidang</label><input class="input" id="ef-gr" list="ef-grl" value="${esc(x.grup || '')}"><datalist id="ef-grl">${grups.map((g) => `<option value="${esc(g)}"></option>`).join('')}</datalist></div><div class="err" id="ef-e"></div>`,
      foot: '<button class="btn" id="ef-del" style="color:#DC2626;margin-right:auto">' + EP.icon('trash') + ' Hapus</button><button class="btn" data-close>Batal</button><button class="btn primary" id="ef-ok">Simpan</button>',
      onMount: (m) => {
        const q = (s2) => m.el.querySelector(s2);
        q('#ef-del').onclick = async () => {
          const cy = curY(), h = (D.yrs[keyOf(x)] || {})[cy], nm = (x.kode ? 'Tabel ' + x.kode + ' ' : '') + yrTxt(namaOf(x), cy);
          const v = await dtAsk({ kind: 'danger', title: 'Hapus data?', msg: h && h.nrow > 0 ? `"${nm}". Kosongkan isian tahun ${cy} saja, atau hapus tabel ini dari semua tahun? Tindakan ini tidak dapat dibatalkan.` : `"${nm}" akan dihapus dari semua tahun. Tindakan ini tidak dapat dibatalkan.`,
            buttons: (h && h.nrow > 0 ? [{ v: 'yr', label: `Kosongkan ${cy}` }] : []).concat([{ v: 'all', label: 'Hapus tabel (semua tahun)', cls: 'red' }]) });
          if (!v) return;
          try {
            if (v === 'yr') {
              const { data: rw, error: e1 } = await EP.sb.from(TB).select('data,ncol').eq('id', h.id).single(); if (e1) throw new Error(e1.message);
              const d = rw.data || {}, hd = (d.grid || []).slice(0, d.head || 1), body = (d.grid || []).slice(d.head || 1);
              const data = Object.assign({}, d, { grid: hd, blank: { rows: Math.max(5, Math.min(15, body.length)), tpl: leafTpl(hd, rw.ncol || x.ncol || 1) } });
              const { error } = await EP.sb.from(TB).update({ data, nrow: 0 }).eq('id', h.id); if (error) throw new Error(error.message);
              h.nrow = 0; D.cache.delete(h.id); m.close(); EP.toast(`Isian tahun ${cy} dikosongkan`); return;
            }
            const ids = idsOf(x); const { error } = await EP.sb.from(TB).delete().in('id', ids); if (error) throw new Error(error.message);
            ids.forEach((i) => D.cache.delete(i)); delete D.yrs[keyOf(x)]; D.list = D.list.filter((r) => r.id !== x.id);
            m.close(); EP.toast('Tabel dihapus dari semua tahun'); EP.views.data(view);
          } catch (er) { q('#ef-e').textContent = er.message; }
        };
        q('#ef-ok').onclick = async () => {
          const b = q('#ef-ok'); b.disabled = true;
          try {
            const kd = q('#ef-kd').value.trim().replace(/^tabel\s*/i, ''), nm = q('#ef-nm').value.replace(/\s+/g, ' ').trim(), gr = q('#ef-gr').value.trim() || x.grup;
            if (!nm) throw new Error('Nama data wajib diisi.');
            const upd = { kode: kd || null, grup: gr };
            if (nm !== yrTxt(namaOf(x), y)) upd.judul = nm.slice(0, 500); // hanya nama di daftar; judul tabel pada form tidak berubah
            const { error } = await EP.sb.from(TB).update(upd).in('id', idsOf(x)); if (error) throw new Error(error.message);
            idsOf(x).forEach((i) => D.cache.delete(i));
            x.kode = upd.kode || ''; x.grup = gr; if (upd.judul) x.judul = upd.judul;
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
          const { error } = await EP.sb.from(TB).insert({ tahun: +masterY(), grup, file: grup, sheet: kd || nm.slice(0, 40), kode: kd || null, judul: judul.join(' · ').slice(0, 500), urut, nrow: 0, ncol: cols.length,
            data: { judul, foot: [], footEdited: true, head: 1, grid: [cols.map((v) => ({ v }))], blank: { rows, tpl: cols.map(() => 1) } } });
          if (error) { $('#ad-e').textContent = error.message; return; }
          m.close(); D.grup = ''; await loadList(); EP.toast('Data ditambahkan'); EP.views.data(view);
        };
      }
    });
  }


  // ===== dialog konfirmasi di tengah layar (tema input data) =====
  const ASK_CSS = `<style id="dti-ask-css">
  .dti-ov{position:fixed;inset:0;background:rgba(15,23,42,.38);backdrop-filter:blur(2px);z-index:200;display:grid;place-items:center;padding:20px;animation:dtiF .15s ease-out}
  .dti-dlg{position:relative;width:min(540px,100%);background:#fff;border-radius:16px;box-shadow:0 20px 50px rgba(15,23,42,.25);padding:44px 26px 22px;text-align:center;animation:dtiP .18s ease-out}
  .dti-dlg .ic{position:absolute;top:-26px;left:50%;transform:translateX(-50%);width:52px;height:52px;border-radius:50%;background:#fff;box-shadow:0 2px 10px rgba(15,23,42,.14);display:grid;place-items:center}
  .dti-dlg .ic svg{width:22px;height:22px}.dti-dlg .ic.warn{color:#D97706}.dti-dlg .ic.danger{color:#DC2626}
  .dti-dlg h4{margin:0 0 6px;font-size:16px;color:#1E293B}.dti-dlg p{margin:0;font-size:13px;color:#475569;line-height:1.5}
  .dti-dlg .bt{display:flex;gap:8px;justify-content:center;margin-top:20px;flex-wrap:wrap}
  .dti-dlg .btn{height:38px;border-radius:8px;font-weight:600;min-width:96px;justify-content:center}
  .dti-dlg .btn.red{background:#DC2626;border-color:#DC2626;color:#fff}.dti-dlg .btn.red:hover{background:#B91C1C}
  @keyframes dtiF{from{opacity:0}}@keyframes dtiP{from{opacity:0;transform:translateY(8px) scale(.97)}}
  </style>`;
  const WARN = '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>';
  // buttons: [{ v, label, cls }] → Promise nilai tombol (null bila dibatalkan)
  const dtAsk = ({ title, msg, kind = 'warn', buttons, cancel }) => new Promise((res) => {
    if (!document.getElementById('dti-ask-css')) document.head.insertAdjacentHTML('beforeend', ASK_CSS);
    const ov = document.createElement('div'); ov.className = 'dti-ov';
    ov.innerHTML = `<div class="dti-dlg" role="dialog" aria-modal="true"><div class="ic ${kind}">${kind === 'danger' ? EP.icon('trash') : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${WARN}</svg>`}</div>
      <h4>${esc(title)}</h4><p>${esc(msg)}</p><div class="bt"><button class="btn" data-v="">${esc(cancel || (buttons.length ? 'Batal' : 'Tutup'))}</button>${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-v="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
    const done = (v) => { document.removeEventListener('keydown', key, true); ov.remove(); res(v); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(null); } };
    ov.addEventListener('click', (e) => { if (e.target === ov) return done(null); const b = e.target.closest('[data-v]'); if (b) done(b.dataset.v === '' ? null : buttons[+b.dataset.v].v); });
    document.addEventListener('keydown', key, true); document.body.appendChild(ov);
    const last = ov.querySelectorAll('.bt .btn'); last[last.length - 1].focus();
  });
  EP.dtAsk = dtAsk;

  // ===== halaman input data (lembar dokumen + panel aksi di kanan) =====
  const CSS_IN = `<style>
  .dti{background:none;border-radius:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:22px;align-items:start}
  @media (max-width:1100px){.dti{grid-template-columns:1fr}.dti-side{position:static!important;order:-1}}
  .dti-top{display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap}
  .dti-top .btn{height:34px;border-radius:8px;font-weight:600}
  .dti-top .dti-yr{margin-left:6px}
  .dti-top .crumb{font-size:12.5px;color:var(--ink-3,#64748B)}
  .dti-doc{position:relative;background:#fff;border-radius:14px;box-shadow:0 1px 2px rgba(15,23,42,.05),0 8px 24px rgba(15,23,42,.06);padding:40px 22px 26px;margin-top:22px;min-width:0}
  .dti-badge{position:absolute;top:-24px;left:50%;transform:translateX(-50%);width:48px;height:48px;border-radius:50%;background:#fff;box-shadow:0 2px 10px rgba(15,23,42,.12);display:grid;place-items:center;color:#94A3B8}
  .dti-badge svg{width:20px;height:20px}
  .dti-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
  .dti-bar .grp{font-size:12.5px;font-weight:600;color:#475569;margin-right:4px}
  .dti-bar .btn{height:34px;border-radius:8px;font-weight:600}
  .dti-yr{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:99px;font-size:12.5px;font-weight:700;border:1px solid #CBD2DD;background:#F1F5F9;color:#475569}
  .dti-yr i{width:8px;height:8px;border-radius:50%;background:#94A3B8}
  .dti-yr.ok{background:#DCFCE7;border-color:#86EFAC;color:#166534}.dti-yr.ok i{background:#16A34A}
  .dti-yr span{font-weight:500;opacity:.85}
  .dti-yr{cursor:pointer;padding-right:6px}.dti-yr select{border:0;background:transparent;font:inherit;font-weight:700;color:inherit;cursor:pointer;outline:none;padding:0 2px;height:28px}
  .dti-yr select option{color:#0f172a;font-weight:400}
  .dti-links{justify-content:flex-start;align-items:center}
  .dtf1{margin:8px 0 6px}
  .dtf-sh{display:flex;align-items:center;justify-content:space-between;margin:0 0 14px}
  .dtf-sh b{font-size:15px;color:#0F172A}
  .dtf-add{background:none;border:0;padding:0;font:inherit;font-size:12.5px;font-weight:600;color:var(--primary);cursor:pointer}.dtf-add:hover{text-decoration:underline}
  .dtf-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 26px}
  .dtf-g3{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 18px}
  @media (max-width:760px){.dtf-grid,.dtf-g3{grid-template-columns:1fr}}
  .dtf-g{grid-column:1/-1;font-size:14px;font-weight:700;color:#0F172A;margin:6px 0 -6px}
  .dtf-sep{margin:0 0 -10px}
  .dtf-f{display:flex;flex-direction:column;gap:8px;font-size:12.5px;font-weight:500;color:#334155}
  .dtf-f > span{padding-left:6px}
  .dtf-f.w{grid-column:1/-1}
  .dtf-f input,.dtf-f textarea{border:1px solid transparent;background:#EEF1F6;border-radius:14px;height:46px;padding:0 18px;font:inherit;font-size:13.5px;font-weight:400;color:#0F172A;outline:none;transition:background .12s,border-color .12s,box-shadow .12s}
  .dtf-f textarea{height:auto;min-height:96px;padding:14px 18px;resize:vertical}
  .dtf-f input::placeholder,.dtf-f textarea::placeholder{color:#A9B2C0}
  .dtf-f input:focus,.dtf-f textarea:focus{background:#fff;border-color:var(--primary);box-shadow:0 0 0 3px rgba(0,110,255,.12)}
  .dtf-f [readonly]{cursor:default}
  .dtf-edit{background:#EEF1F6;border-radius:18px;padding:18px 18px 14px;margin:0 -6px 12px}
  .dtf-edit .dtf-f input,.dtf-edit .dtf-f textarea{background:#fff}
  .dtf-act{display:flex;justify-content:flex-end;align-items:center;gap:16px;margin-top:14px}
  .dtf-cancel{background:none;border:0;font:inherit;font-size:13px;color:#475569;cursor:pointer}
  .dtf-save{border:0;background:var(--primary);color:#fff;font:inherit;font-size:13px;font-weight:600;border-radius:999px;padding:9px 30px;cursor:pointer;box-shadow:0 6px 14px rgba(0,110,255,.28)}
  .dtf-save:hover{filter:brightness(.95)}
  .dtf-row{display:flex;gap:10px;align-items:stretch;margin-bottom:10px}
  .dtf-sum{flex:1;background:#F1F4F8;border-radius:14px;padding:14px 22px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 24px}
  .dtf-sum > div{display:flex;flex-direction:column;gap:3px;min-width:0}.dtf-sum > div.w{grid-column:1/-1}
  .dtf-sum small{font-size:11.5px;color:#94A3B8}
  .dtf-sum b{font-size:13.5px;font-weight:500;color:#0F172A;white-space:pre-line;overflow-wrap:anywhere}
  .dtf-ic{display:flex;flex-direction:column;justify-content:center;gap:4px;background:#F1F4F8;border-radius:12px;padding:6px 3px}
  .dtf-ic .icon-btn{color:#94A3B8}.dtf-ic .icon-btn:hover{color:var(--primary)}
  .dti-links .sp{flex:1}.dti-links .cnt{font-size:12.5px;color:#64748B}.dti-links .dti-tg{gap:8px}
  .dti-meta span b{color:#0F172A}
  .dti-h{text-align:center;margin:6px 0 4px;font-size:22px;font-weight:700;color:#334155;letter-spacing:-.01em}
  .dti-h em{font-style:normal;color:#94A3B8;font-weight:600}
  .dti .dt-jdl{margin:4px 0 0}.dti .dt-jdl div{font-size:13px;font-weight:600;color:#475569}.dti .dt-jdl div:first-child{font-size:13.5px;color:#1E293B}
  .dti .dt-t tr.no th{padding-top:1px;padding-bottom:1px;line-height:1.1}
  .dt-jrow{position:relative;width:100%;margin:0}.dt-jrow [data-jl]{padding:1px 6px;min-height:20px}.dt-jrow [data-jl]:empty::before{content:attr(data-ph);color:#A6AFBD;font-weight:500}
  .dt-jb{position:absolute;right:0;top:-26px;display:none;gap:2px;z-index:4;background:#fff;border-radius:8px;padding:2px;box-shadow:0 2px 8px rgba(15,23,42,.15)}.dt-jrow:hover .dt-jb,.dt-jrow:focus-within .dt-jb{display:flex}
  .dt-jb button{width:22px;height:22px;border-radius:6px;border:1px solid #CBD5E1;background:#fff;color:#334155;font:600 14px/1 inherit;cursor:pointer;padding:0}.dt-jb button:hover{background:#EEF4FF;color:var(--primary);border-color:var(--primary)}.dt-jb button[data-jd]:hover{background:#FDECEC;color:#DC2626;border-color:#F5A3A3}
  .dti-hr{border:0;border-top:1px solid #E5E9F0;margin:20px 0}
  .dti-lbl{font-size:12px;font-weight:600;color:#334155;margin:0 0 8px}
  .dti-wrap{overflow-x:auto;margin:0 -6px}
  .dti table.dt-t{border-collapse:separate;border-spacing:6px;font-size:12.5px;min-width:100%}
  .dti .dt-t th,.dti .dt-t td{border:0!important}
  .dti .dt-t th{background:#fff;color:#475569;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:.5em 8px;line-height:1.25;position:sticky;z-index:2;box-shadow:0 1px 0 #E5E9F0}
  .dti .dt-t td{background:#F4F6F9;border-radius:6px;padding:7px 10px;height:34px;color:#0F172A;transition:background .12s,box-shadow .12s}
  .dti .dt-t td[contenteditable]:hover{background:#EDF1F6}
  .dti .dt-t td[contenteditable]:empty::before{content:attr(data-ph);color:#A6AFBD}
  .dti .dt-t [contenteditable]:focus{background:#fff;box-shadow:0 0 0 1.5px var(--primary),0 0 0 4px rgba(0,110,255,.12)}
  .dti .dt-t td.x,.dti .dt-t th.x{background:none!important;box-shadow:none!important;width:26px;padding:0;text-align:center}
  .dti .dt-t td.g{color:#B6BDC9;cursor:grab;font-size:13px;letter-spacing:-2px}
  .dti .dt-t .icon-btn{color:#A6AFBD}.dti .dt-t .icon-btn:hover{color:#DC2626}
  .dti-mode .dt-t th{text-transform:none;letter-spacing:0;font-size:12px;background:#FFF7E0;box-shadow:inset 0 0 0 1px #F0C46B;border-radius:6px}
  .dti-links{display:flex;gap:18px;flex-wrap:wrap;margin:8px 0 0}
  .dti-link{background:none;border:0;padding:0;font:inherit;font-size:13px;font-weight:600;color:var(--primary);cursor:pointer;display:inline-flex;align-items:center;gap:5px}
  .dti-link svg{width:14px;height:14px}.dti-link:hover{text-decoration:underline}.dti-link.danger{color:#DC2626}
  .dti .dt-foot{margin:0;background:#F4F6F9;border-radius:8px;padding:10px 12px;font-size:12.5px;color:#334155;min-height:40px}
  .dti .dt-foot[contenteditable]:focus{outline:none;background:#fff;box-shadow:0 0 0 1.5px var(--primary)}
  .dti .dt-foot:empty::before{content:'Catatan / sumber data (opsional)';color:#A6AFBD}
  .dti .dt-t th{position:sticky}
  .dti-rz{position:absolute;top:0;right:-5px;width:9px;height:100%;cursor:col-resize;z-index:3}
  .dti-rz::after{content:'';position:absolute;top:20%;bottom:20%;left:4px;width:2px;border-radius:2px;background:transparent}
  .dti .dt-t th:hover .dti-rz::after,.dti-rz.on::after{background:var(--primary)}
  .dti table.dt-t.fx{table-layout:fixed;min-width:0}
  .dti .dt-t td,.dti .dt-t th{overflow-wrap:anywhere}
  .dti-sz td{padding:0!important;height:0!important;background:none!important}
  body.dti-rzing{cursor:col-resize!important;user-select:none}
  .dti-side{position:sticky;top:14px;display:flex;flex-direction:column;gap:10px;margin-top:22px}
  .dti-side .btn{justify-content:center;height:40px;border-radius:8px;font-weight:600}
  .dti-side .btn.primary{height:42px;box-shadow:0 4px 12px rgba(0,110,255,.25)}
  .dti-side .row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .dti-side .row2 .btn{background:#fff;border-color:#fff;box-shadow:0 1px 2px rgba(15,23,42,.06)}
  .dti-sec{border-top:1px solid #DCE1E9;padding-top:14px;margin-top:6px;display:flex;flex-direction:column;gap:10px}
  .dti-f label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:5px}
  .dti-f .v{background:#fff;border-radius:8px;padding:9px 12px;font-size:13px;color:#0F172A;box-shadow:0 1px 2px rgba(15,23,42,.05);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .dti-tg{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;font-weight:600;color:#334155;cursor:pointer;user-select:none}
  .dti-tg input{display:none}
  .dti-tg i{width:32px;height:18px;border-radius:99px;background:#CBD2DD;position:relative;transition:background .15s;flex:none}
  .dti-tg i::after{content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.2);transition:transform .15s}
  .dti-tg input:checked+i{background:var(--primary)}.dti-tg input:checked+i::after{transform:translateX(14px)}
  .dti-st{font-size:12px;color:#64748B;text-align:center;min-height:16px}.dti-st.dirty{color:#B45309;font-weight:600}
  /* tabel isian bergaris tipis (kepala abu-abu muda, garis kolom & baris halus, baris belang) */
  .dti-wrap{margin:0;border:1px solid #E5E7EB;border-radius:10px;overflow:auto;background:#fff}
  .dti table.dt-t{border-collapse:collapse;border-spacing:0}
  .dti .dt-t th,.dti .dt-t td{border:0!important;border-right:1px solid #ECEEF2!important;border-bottom:1px solid #ECEEF2!important;border-radius:0!important}
  .dti .dt-t tr > :last-child{border-right:0!important}.dti .dt-t tbody tr:last-child td{border-bottom:0!important}
  .dti .dt-t th{background:#F9FAFB;color:#6B7280;font-size:12.5px;font-weight:500;text-transform:none;letter-spacing:0;padding:9px 12px;box-shadow:none}
  .dti .dt-t td{background:#fff;padding:8px 12px;height:36px;color:#111827}
  .dti .dt-t tbody tr:nth-child(even) td{background:#FAFAFB}
  .dti .dt-t tbody tr:hover td{background:#F3F6FA}
  .dti .dt-t td[contenteditable]:hover{background:#F3F6FA}
  .dti .dt-t [contenteditable]:focus{background:#fff!important;box-shadow:inset 0 0 0 2px var(--primary)}
  .dti .dt-t td.x,.dti .dt-t th.x{border-right:0!important}
  .dti-mode .dt-t th{background:#FFF7E0;box-shadow:none}
  .dti .dt-t thead th{position:relative!important;top:auto!important}
  .dti .dt-t tr.no th{padding:3px 12px;font-size:11.5px;color:#9CA3AF}
  </style>`;
  const flatBody = (t) => t.grid.slice(t.head).map((row) => { const out = []; let c = 0; while (c < t.ncol) { const x = row[c]; if (x) { out.push({ v: x.v || '', c: x.c > 1 ? x.c : undefined }); c += x.c || 1; } else { out.push({ v: '' }); c++; } } return out; });
  // susunan kolom isian mengikuti kolom terbawah kepala tabel (agar baris kosong selalu sejajar dengan kepala)
  // susunan kolom isian = pembagian kolom terhalus dari seluruh baris kepala tabel
  // (mis. "Jenis Usaha" dengan 7 sub-kolom → 7 kolom isian, walau baris nomor kolom "4" menggabungkannya)
  const leafTpl = (head, ncol) => {
    if (!head.length) return Array(ncol).fill(1);
    const cut = new Set([0, ncol]);
    head.forEach((row) => row.forEach((x, j) => { if (!x) return; cut.add(j); cut.add(Math.min(ncol, j + (x.c || 1))); }));
    const pts = [...cut].filter((c) => c >= 0 && c <= ncol).sort((p, q) => p - q), tpl = [];
    for (let i = 1; i < pts.length; i++) tpl.push(pts[i] - pts[i - 1]);
    return tpl.length ? tpl : [ncol];
  };
  async function openInput(mid, view, y, solo) {
    const ed = EP.canEdit(); y = String(y || curY()); D.lastId = mid;
    const li = (D.list || []).find((x) => x.id === mid) || {}, key = keyOf(li);
    let id, t;
    try {
      if (ed) id = await rowFor(mid, y); else { const h = (D.yrs[key] || {})[y]; id = h ? h.id : mid; }
      t = await loadOne(id);
    } catch (e) { return EP.toast(e.message, true); }
    if (!ed && String(t.tahun) !== y) { t = Object.assign({}, t, { tahun: +y, grid: t.grid.slice(0, t.head) }); }
    t = JSON.parse(JSON.stringify(t)); // salinan kerja
    let head = t.grid.slice(0, t.head), body = flatBody(t);
    const tplOf = () => leafTpl(head, t.ncol).map((c) => (c > 1 ? { v: '', c } : { v: '' }));
    // baris kosong yang susunannya tidak sejajar dengan kepala tabel disusun ulang
    body = body.map((r) => (r.every((x) => !x.v) ? tplOf() : r));
    if (!body.length) body = [tplOf()];
    let edMode = false, dirty = false, jHide = [], curW = null, curCol = null, fEd = -1, fSnap = null;
    const pn = document.createElement('div');
    pn.innerHTML = CSS + CSS_IN + `<div class="dti-top"><button class="btn sm" id="dt-x" title="Kembali ke daftar data">← Kembali</button><span class="crumb">Data › ${esc(li.grup || t.grup || '')}</span><div class="spacer" style="flex:1"></div>
            <span class="dti-st" id="dt-dirty"></span>
            ${ed ? `<button class="btn sm" id="dt-sv">${EP.icon('check')} Simpan</button>` : ''}
            <button class="btn sm" id="dt-pv">${EP.icon('eye')} Pratinjau</button><button class="btn sm" id="dt-xls">${EP.icon('download')} Ekspor</button></div>
      <div class="dti">
        <div class="dti-doc" id="dt-doc"><div class="dti-badge">${EP.icon('table')}</div>
          <div id="dt-pb"></div></div>
      </div>`;
    view.innerHTML = ''; view.appendChild(pn); window.scrollTo(0, 0);
    const pb = pn.querySelector('#dt-pb'), doc = pn.querySelector('#dt-doc');
    const leave = async (fn) => {
      if (dirty) {
        readBack();
        const a = await dtAsk({ title: 'Perubahan belum disimpan', msg: 'Isian tabel ini belum disimpan. Simpan dulu sebelum keluar?', buttons: [{ v: 'drop', label: 'Keluar tanpa simpan' }].concat(ed ? [{ v: 'save', label: 'Simpan & keluar', cls: 'primary' }] : []) });
        if (!a) return false;
        if (a === 'save' && !(await save())) return false;
      }
      fn(); return true;
    };
    const readBack = () => {
      pb.querySelectorAll('[data-fj]').forEach((el) => { const r = body[+el.dataset.fr]; if (r && r[+el.dataset.fj]) r[+el.dataset.fj].v = el.value.trim(); });
      pb.querySelectorAll('tbody tr[data-r]').forEach((tr) => { const r = body[+tr.dataset.r]; tr.querySelectorAll('td[data-j]').forEach((td) => { r[+td.dataset.j].v = td.innerText.replace(/\n+$/, '').trim(); }); });
      if (ed) t.judul = jHide.concat([...pb.querySelectorAll('.dt-jdl [data-jl]')].map((d) => d.innerText.trim()));
      if (edMode) pb.querySelectorAll('thead th[data-h]').forEach((th) => { const [i, j] = th.dataset.h.split(',').map(Number); head[i][j].v = th.innerText.replace(/\n+$/, '').trim(); });
      const f = pb.querySelector('.dt-foot[contenteditable]'); if (f) { t.foot = f.innerText.split('\n').map((x) => x.trimEnd()).filter((x, i, a) => x || (i && a[i - 1])); t.footEdited = true; }
    };
    // label kolom isian (placeholder) dari kepala kolom terbawah
    const phOf = () => {
      const tpl = leafTpl(head, t.ncol), own = [];
      head.forEach((row, i) => row.forEach((x, j) => { if (x) for (let r = i; r < i + (x.r || 1); r++) for (let c = j; c < j + (x.c || 1); c++) { (own[r] = own[r] || [])[c] = x.v; } }));
      const isNo = (v) => /^\(?\d{1,2}\)?$/.test(String(v || '').trim());
      let c = 0; return tpl.map((k) => { let v = ''; for (let r = head.length - 1; r >= 0; r--) { const w = (own[r] || [])[c]; if (w && String(w).trim() && !isNo(w)) { v = w; break; } } c += k; return String(v).replace(/\s+/g, ' ').slice(0, 30); });
    };
    const paint = () => {
      doc.classList.toggle('dti-mode', edMode);
      const ce = ed ? ' contenteditable="true"' : '', ph = phOf(), tplL = leafTpl(head, t.ncol).length;
      const th = (row, i) => `<tr${isNoRow(row) ? ' class="no"' : ''}>${ed ? '<th class="x"></th>' : ''}${row.map((x, j) => x ? `<th${x.c > 1 ? ` colspan="${x.c}"` : ''}${x.r > 1 ? ` rowspan="${x.r}"` : ''}${edMode ? ` data-h="${i},${j}" contenteditable="true"` : ''}>${esc(edMode ? x.v : yrTxt(x.v, t.tahun))}${ed ? `<span class="dti-rz" contenteditable="false" data-rz="${j + (x.c || 1) - 1}" title="Seret untuk mengubah lebar kolom · klik ganda: lebar otomatis"></span>` : ''}</th>` : '').join('')}${ed ? '<th class="x"></th>' : ''}</tr>`;
      const footOn = t.foot.length || ed;
      let cw = Array.isArray(t.colW) && t.colW.length === t.ncol ? t.colW.slice() : null;
      // lebar tabel selalu memenuhi lebar form: kolom diperbesar proporsional bila masih ada ruang kosong (dan diperkecil bila lebih lebar dari form)
      if (cw) { const avail = pb.clientWidth + 12, ext = (ed ? 60 : 0) + 6 * (t.ncol + (ed ? 3 : 1)), sum = cw.reduce((a, b) => a + b, 0), f = (avail - ext) / sum; if (Math.abs(f - 1) > 0.002) { cw = cw.map((w) => Math.max(40, Math.floor(w * f))); cw[cw.length - 1] = Math.max(40, cw[cw.length - 1] + Math.floor(avail - ext - cw.reduce((a, b) => a + b, 0))); } }
      curW = cw;
      const isNo = (x) => /^tabel[\s-]*[\d.a-z]+\.?$/i.test(String(x).trim());
      jHide = t.kode ? t.judul.filter(isNo) : []; const jShow = t.judul.filter((x) => !jHide.includes(x));
      const fm = t.mode === 'form' && !edMode;
      const tableWrap = () => `<div class="dti-wrap"><table class="dt-t${cw ? ' fx' : ''}"${cw ? ` style="width:${cw.reduce((a, b) => a + b, 0) + (ed ? 26 + 34 : 0) + 6 * (t.ncol + (ed ? 3 : 1))}px"` : ''}>${cw ? `<colgroup>${ed ? '<col style="width:26px">' : ''}${cw.map((w) => `<col style="width:${w}px">`).join('')}${ed ? '<col style="width:34px">' : ''}</colgroup>` : ''}<thead>${head.map(th).join('')}</thead><tbody>${cw ? '' : `<tr class="dti-sz">${ed ? '<td class="x"></td>' : ''}${Array.from({ length: t.ncol }, (_, c) => `<td data-sz="${c}"></td>`).join('')}${ed ? '<td class="x"></td>' : ''}</tr>`}${body.map((row, i) => `<tr data-r="${i}"${ed ? ' draggable="true"' : ''}>${ed ? '<td class="x g" title="Seret untuk memindahkan baris">⋮⋮</td>' : ''}${row.map((x, j) => `<td data-j="${j}"${x.c > 1 ? ` colspan="${x.c}"` : ''}${isNumTxt(x.v) ? ' class="n"' : ''}${ed && row.length === tplL && ph[j] ? ` data-ph="${esc(ph[j])}"` : ''}${ce}>${esc(x.v)}</td>`).join('')}${ed ? `<td class="x"><button class="icon-btn" data-dr="${i}" title="Hapus baris">${EP.icon('trash')}</button></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
      // ===== tampilan form (isian per kolom, bukan per baris) =====
      const formHtml = () => {
        const tpl = leafTpl(head, t.ncol), st = []; let c0 = 0; tpl.forEach((k) => { st.push(c0); c0 += k; });
        const own = []; head.forEach((row, i) => row.forEach((x, j) => { if (x) for (let r = i; r < i + (x.r || 1); r++) for (let c = j; c < j + (x.c || 1); c++) (own[r] = own[r] || [])[c] = x; }));
        const isNo = (v) => /^\(?\d{1,2}(\s*=.*)?\)?$/.test(String(v || '').trim());
        const clean = (v) => yrTxt(v, t.tahun).replace(/\s*\n\s*/g, ' ');
        const fl = st.map((c, k) => { const stk = []; for (let r = 0; r < head.length; r++) { const x = (own[r] || [])[c]; if (x && String(x.v).trim() && !isNo(x.v) && !stk.includes(x)) stk.push(x); } const lab = stk.length ? stk[stk.length - 1] : null; const grp = stk.length > 1 && (stk[0].c || 1) > tpl[k] ? stk[0] : null; return { lab: lab ? clean(lab.v) : 'Kolom ' + (k + 1), grp }; });
        const isLong = (f, v) => String(v || '').length > 60 || /keterangan|uraian|alamat|lokasi|catatan|permasalahan|deskripsi/i.test(f.lab);
        const fields = (row, ri, cls) => { let g = null; return `<div class="${cls}">${fl.map((f, k) => {
          const gh = f.grp && f.grp !== g ? `<div class="dtf-g">${esc(clean(f.grp.v))}</div>` : (!f.grp && g ? '<div class="dtf-g dtf-sep"></div>' : ''); g = f.grp;
          const v = (row[k] && row[k].v) || '', long = isLong(f, v), ro = ed ? '' : ' readonly';
          return gh + `<label class="dtf-f${long ? ' w' : ''}"><span>${esc(f.lab)}</span>${long ? `<textarea rows="3" data-fr="${ri}" data-fj="${k}"${ro} placeholder="Ketik di sini…">${esc(v)}</textarea>` : `<input data-fr="${ri}" data-fj="${k}" value="${esc(v)}"${ro} placeholder="Isi ${esc(f.lab.toLowerCase())}">`}</label>`;
        }).join('')}</div>`; };
        const addBtn = ed ? `<button type="button" class="dtf-add" data-fadd>+ Tambah data</button>` : '';
        // satu rekaman: isian langsung (gaya formulir)
        if (body.length <= 1 && fEd < 0) return `<div class="dtf1"><div class="dtf-sh"><b>Isian Data</b>${addBtn}</div>${fields(body[0] || tplOf(), 0, 'dtf-grid')}</div>`;
        // banyak rekaman: ringkasan per data + kotak isian saat ditambah/diubah
        return `<div class="dtf1"><div class="dtf-sh"><b>Daftar Data</b>${addBtn}</div>${body.map((row, ri) => ri === fEd
          ? `<div class="dtf-edit">${fields(row, ri, 'dtf-grid dtf-g3')}<div class="dtf-act"><button type="button" class="dtf-cancel" data-fcancel>Batal</button><button type="button" class="dtf-save" data-fok>Simpan</button></div></div>`
          : `<div class="dtf-row"><div class="dtf-sum">${fl.map((f, k) => `<div${isLong(f, row[k] && row[k].v) ? ' class="w"' : ''}><small>${esc(f.lab)}</small><b>${esc((row[k] && row[k].v) || '—')}</b></div>`).join('')}</div>${ed ? `<div class="dtf-ic"><button type="button" class="icon-btn" data-fedit="${ri}" title="Ubah">${EP.icon('edit')}</button><button type="button" class="icon-btn" data-dr="${ri}" title="Hapus">${EP.icon('trash')}</button></div>` : ''}</div>`).join('')}</div>`;
      };
      if (fm) { const tpl = leafTpl(head, t.ncol), st = []; let c0 = 0; tpl.forEach((k) => { st.push(c0); c0 += k; });
        body = body.map((r) => { if (r.length === tpl.length && r.every((x, i) => (x.c || 1) === tpl[i])) return r; const out = tpl.map((k) => (k > 1 ? { v: '', c: k } : { v: '' })); let c = 0; r.forEach((x) => { let i = st.length - 1; while (i > 0 && st[i] > c) i--; if (x.v) out[i].v = out[i].v ? out[i].v + ' ' + x.v : x.v; c += x.c || 1; }); return out; }); }
      pb.innerHTML = `<div class="dti-h">Tabel <em>${esc(t.kode || t.sheet || '')}</em></div>
        <div class="dt-jdl${ed ? ' dt-jed' : ''}" title="${ed ? 'Klik judul untuk mengubah' : ''}">${(jShow.length ? jShow : ed ? [''] : []).map((x, i) => ed ? `<div class="dt-jrow"><div data-jl contenteditable="true" data-ph="Ketik judul…">${esc(yrTxt(x, t.tahun))}</div><span class="dt-jb"><button type="button" data-ja="${i}" title="Tambah baris judul di bawahnya">+</button><button type="button" data-jd="${i}" title="Hapus baris judul ini">−</button></span></div>` : `<div data-jl>${esc(yrTxt(x, t.tahun))}</div>`).join('')}</div>
        <hr class="dti-hr">
        ${edMode ? `<div class="muted" style="font-size:12px;margin:-6px 0 10px">Mode edit struktur: klik kepala kolom untuk mengubah teks, atau tambah/hapus kolom.</div>` : ''}
        ${fm ? formHtml() : tableWrap()}
        <div class="dti-links">${ed ? `${fm ? '' : `<button class="dti-link" id="dt-addr">${EP.icon('plus')} Tambah baris</button>`}${edMode ? `<button class="dti-link" id="dt-addc">${EP.icon('plus')} Tambah kolom</button><button class="dti-link danger" id="dt-delc" title="Hapus kolom tempat kursor berada">${EP.icon('trash')} Hapus kolom</button>` : ''}` : ''}<span class="sp"></span><span class="cnt">${body.length} ${fm ? 'data' : 'baris'}</span>${ed ? `<label class="dti-tg" title="Ubah kepala kolom, catatan, tambah/hapus kolom"><span>Edit struktur tabel</span><input type="checkbox" id="dt-edt"${edMode ? ' checked' : ''}><i></i></label>` : ''}</div>
        ${footOn ? `<hr class="dti-hr"><div class="dti-lbl">Catatan</div><div class="dt-foot"${ed ? ' contenteditable="true"' : ''}>${esc(t.foot.join('\n'))}</div>` : ''}`;
      if (!cw) { const m = [...pb.querySelectorAll('.dti-sz td[data-sz]')].map((x) => Math.max(40, Math.round(x.getBoundingClientRect().width))); if (m.length === t.ncol && m.every((w) => w > 0)) { t.colW = m; return paint(); } }
      let top = 0; pb.querySelectorAll('.dti-wrap thead tr').forEach((tr) => { tr.querySelectorAll('th').forEach((x) => (x.style.top = top + 'px')); top += tr.getBoundingClientRect().height + 6; });
    };
    paint();
    let rzT = 0; const onRs = () => { if (!pn.isConnected) return window.removeEventListener('resize', onRs); clearTimeout(rzT); rzT = setTimeout(() => { if (t.colW && !pb.contains(document.activeElement)) { readBack(); paint(); } }, 150); };
    window.addEventListener('resize', onRs);
    const mark = () => { dirty = true; const d = pn.querySelector('#dt-dirty'); d.textContent = '● Perubahan belum disimpan'; d.classList.add('dirty'); };
    pn.querySelector('#dt-x').onclick = () => leave(() => EP.views.data(view));
    // tombol tahun: hijau bila tabel tahun ini sudah berisi data tersimpan
    // pilihan tahun: tabel sama, isian berbeda per tahun
    const yrList = () => [...new Set(EP.dataYears().concat(Object.keys(D.yrs[key] || {})).concat([String(t.tahun)]))].sort();
    const yrPaint = (n) => {
      const e = pn.querySelector('#dt-yr'), sel = pn.querySelector('#dt-ys'), m = D.yrs[key] || {};
      if (m[String(t.tahun)]) m[String(t.tahun)].nrow = n;
      if (!e || !sel) return;
      e.className = 'dti-yr' + (n > 0 ? ' ok' : '');
      sel.innerHTML = yrList().map((yy) => { const h = m[yy], k = h ? h.nrow : 0; return `<option value="${yy}"${yy === String(t.tahun) ? ' selected' : ''}>Tahun ${yy} · ${k > 0 ? k + ' baris terisi' : 'belum diisi'}</option>`; }).join('');
      e.title = n > 0 ? 'Data tahun ' + t.tahun + ' sudah diinput — klik untuk memilih tahun lain' : 'Data tahun ' + t.tahun + ' belum diinput — klik untuk memilih tahun lain';
    };
    yrPaint(t.nrow || 0);
    // tahun diganti (dari pilihan di form atau pilihan tahun di bagian atas aplikasi): tetap di form ini
    const switchYear = async (ny) => {
      if (ny === String(t.tahun)) return true;
      const ok = await leave(() => { EP.state.year = ny; if (EP.buildModel) EP.buildModel(); const ys = document.getElementById('year-sel'); if (ys && [...ys.options].some((o) => o.value === ny)) ys.value = ny; openInput(mid, view, ny, solo); });
      if (!ok) { const ys = document.getElementById('year-sel'); if (ys) ys.value = String(t.tahun); }
      return true;
    };
    EP.dtOnYear = (ny) => (pn.isConnected ? switchYear(String(ny)) : false);
    const snap = () => { readBack(); return Object.assign({}, t, { grid: head.concat(body.map((r) => r.map((x) => ({ v: x.v, c: x.c })))) }); };
    pn.querySelector('#dt-pv').onclick = () => preview(snap(), (patch) => { readBack(); Object.assign(t, patch); Object.keys(patch).forEach((k) => { if (patch[k] == null) delete t[k]; }); if (patch.colW) paint(); });
    pn.querySelector('#dt-xls').onclick = () => exportXlsx(snap());
    if (!ed) return;
    pb.addEventListener('input', mark);
    pb.addEventListener('focusin', (e) => {
      const th = e.target.closest('th[data-h]'); if (th) { const [i, j] = th.dataset.h.split(',').map(Number); curCol = { s: j, n: (head[i][j] && head[i][j].c) || 1 }; return; }
      const td = e.target.closest('td[data-j]'); if (!td) return; const r = body[+td.parentElement.dataset.r], j = +td.dataset.j; let c = 0; for (let i = 0; i < j; i++) c += r[i].c || 1; curCol = { s: c, n: r[j].c || 1 };
    });
    pb.addEventListener('paste', (e) => { if (!e.target.closest('[contenteditable]')) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
    pb.addEventListener('keydown', (e) => {
      const jl = e.target.closest('[data-jl]');
      if (jl && e.key === 'Enter') { e.preventDefault(); readBack(); const i = [...pb.querySelectorAll('[data-jl]')].indexOf(jl); t.judul.splice(jHide.length + i + 1, 0, ''); paint(); const n = pb.querySelectorAll('[data-jl]')[i + 1]; if (n) n.focus(); return; }
      if (jl && e.key === 'Backspace' && !jl.innerText.trim() && t.judul.length - jHide.length > 1) { e.preventDefault(); readBack(); const i = [...pb.querySelectorAll('[data-jl]')].indexOf(jl); t.judul.splice(jHide.length + i, 1); paint(); return; }
    });
    pb.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && e.target.closest('td[data-j],th[data-h]')) { e.preventDefault(); const td = e.target.closest('td,th'), tr = td.parentElement, nx = tr.nextElementSibling; if (nx) { const k = [...tr.children].indexOf(td), t2 = nx.children[k]; if (t2 && t2.isContentEditable) t2.focus(); } } });
    pb.addEventListener('click', (e) => {
      if (e.target.closest('[data-fadd]')) { readBack(); body.push(tplOf()); fEd = body.length - 1; fSnap = null; mark(); paint(); const f = pb.querySelector('.dtf-edit [data-fj]'); if (f) f.focus(); return; }
      const fe = e.target.closest('[data-fedit]'); if (fe) { readBack(); fEd = +fe.dataset.fedit; fSnap = JSON.parse(JSON.stringify(body[fEd])); paint(); const f = pb.querySelector('.dtf-edit [data-fj]'); if (f) f.focus(); return; }
      if (e.target.closest('[data-fok]')) { readBack(); fEd = -1; fSnap = null; paint(); return; }
      if (e.target.closest('[data-fcancel]')) { readBack(); if (fSnap) body[fEd] = fSnap; else if (body[fEd] && body[fEd].every((x) => !x.v) && body.length > 1) body.splice(fEd, 1); fEd = -1; fSnap = null; paint(); return; }
      const ja = e.target.closest('[data-ja]'), jd = e.target.closest('[data-jd]');
      if (ja) { readBack(); const i = +ja.dataset.ja; t.judul.splice(jHide.length + i + 1, 0, ''); mark(); paint(); const n2 = pb.querySelectorAll('[data-jl]')[i + 1]; if (n2) n2.focus(); return; }
      if (jd) { readBack(); const i = +jd.dataset.jd; if (t.judul.length - jHide.length <= 1) t.judul[jHide.length] = ''; else t.judul.splice(jHide.length + i, 1); mark(); paint(); return; }
      const b = e.target.closest('[data-dr]');
      if (b) { readBack(); body.splice(+b.dataset.dr, 1); if (!body.length) body.push(tplOf()); fEd = -1; fSnap = null; mark(); paint(); return; }
      if (e.target.closest('#dt-addr')) { readBack(); body.push(tplOf()); mark(); paint(); const last = pb.querySelector('tbody tr:last-child td[contenteditable]'); if (last) last.focus(); return; }
      if (e.target.closest('#dt-addc')) {
        readBack(); const H = head.length;
        head.forEach((row, i) => row.push(i === 0 ? Object.assign({ v: 'Kolom ' + (t.ncol + 1) }, H > 1 ? { r: H } : {}) : null));
        body.forEach((row) => row.push({ v: '' })); t.ncol++; if (t.colW) t.colW.push(120); mark(); paint(); return;
      }
      if (e.target.closest('#dt-delc')) {
        if (t.ncol <= 1) return EP.toast('Tabel minimal harus memiliki satu kolom.', true);
        if (!curCol || curCol.s >= t.ncol) return EP.toast('Klik dulu sel atau kepala kolom yang ingin dihapus, lalu klik Hapus kolom.', true);
        if (curCol.n >= t.ncol) return EP.toast('Tabel minimal harus memiliki satu kolom.', true);
        readBack();
        for (let q = 0; q < curCol.n; q++) { const L = curCol.s;
        head.forEach((row) => {
          const x = row[L];
          if (x) { if (x.c > 1) { const y = Object.assign({}, x, { c: x.c - 1 }); if (y.c === 1) delete y.c; row[L + 1] = y; } row.splice(L, 1); return; }
          let k = L - 1; while (k >= 0 && !row[k]) k--;
          if (k >= 0 && (row[k].c || 1) > 1 && k + row[k].c - 1 >= L) { row[k].c--; if (row[k].c === 1) delete row[k].c; }
          row.splice(L, 1);
        });
        body.forEach((row) => { let c = 0; for (let i = 0; i < row.length; i++) { const w = row[i].c || 1; if (L < c + w) { if (w > 1) { row[i].c = w - 1; if (row[i].c === 1) delete row[i].c; } else row.splice(i, 1); break; } c += w; } if (!row.length) row.push({ v: '' }); });
        t.ncol--; if (t.colW) t.colW.splice(L, 1); }
        curCol = null; mark(); paint();
      }
    });
    // seret baris isian
    let dr = null;
    pb.addEventListener('dragstart', (e) => { const tr = e.target.closest('tbody tr[data-r]'); if (!tr) return; if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur(); readBack(); dr = +tr.dataset.r; tr.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; });
    pb.addEventListener('dragend', () => { dr = null; pb.querySelectorAll('.drag,.over-top,.over-bot').forEach((x) => x.classList.remove('drag', 'over-top', 'over-bot')); });
    pb.addEventListener('dragover', (e) => { const tr = e.target.closest('tbody tr[data-r]'); if (!tr || dr == null) return; e.preventDefault(); pb.querySelectorAll('.over-top,.over-bot').forEach((x) => x.classList.remove('over-top', 'over-bot')); const r = tr.getBoundingClientRect(); tr.classList.add(e.clientY > r.top + r.height / 2 ? 'over-bot' : 'over-top'); });
    pb.addEventListener('drop', (e) => { const tr = e.target.closest('tbody tr[data-r]'); if (!tr || dr == null) return; e.preventDefault(); const to = +tr.dataset.r + (tr.classList.contains('over-bot') ? 1 : 0); const [row] = body.splice(dr, 1); body.splice(to > dr ? to - 1 : to, 0, row); dr = null; mark(); paint(); });
    // ubah lebar kolom: seret pegangan di tepi kanan kepala kolom; klik ganda = lebar otomatis
    pb.addEventListener('mousedown', (e) => {
      const h = e.target.closest('.dti-rz'); if (!h || !t.colW) return; e.preventDefault(); e.stopPropagation();
      const k = +h.dataset.rz, x0 = e.clientX, W = (curW || t.colW).slice(), w0 = W[k], tbl = pb.querySelector('table.dt-t'), col = tbl.querySelectorAll('col')[k + 1], tw0 = tbl.getBoundingClientRect().width;
      h.classList.add('on'); document.body.classList.add('dti-rzing');
      const mv = (ev) => { const w = Math.max(40, Math.round(w0 + ev.clientX - x0)); W[k] = w; if (col) col.style.width = w + 'px'; tbl.style.width = (tw0 + w - w0) + 'px'; };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); h.classList.remove('on'); document.body.classList.remove('dti-rzing'); if (W[k] !== w0) { t.colW = W; readBack(); mark(); paint(); } };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    pb.addEventListener('dblclick', (e) => { if (!e.target.closest('.dti-rz')) return; e.preventDefault(); readBack(); t.colW = null; mark(); paint(); });
    pb.addEventListener('click', (e) => { if (e.target.closest('.dti-rz')) e.stopPropagation(); }, true);
    pb.addEventListener('change', (e) => { if (e.target.id === 'dt-fm') { readBack(); if (e.target.checked) t.mode = 'form'; else delete t.mode; mark(); paint(); return; } if (e.target.id !== 'dt-edt') return; readBack(); edMode = e.target.checked; paint(); });
    async function save() {
      readBack();
      const b = pn.querySelector('#dt-sv'); b.disabled = true;
      const rows = body.filter((r) => r.some((x) => x.v !== ''));
      const grid = head.concat(rows.map((r) => r.map((x) => { const o = { v: x.v }; if (x.c > 1) o.c = x.c; if (isNumTxt(x.v)) o.n = 1; return o; })));
      t.judul = t.judul.filter((x) => String(x).trim()); const data = { judul: t.judul, foot: t.foot, footEdited: true, head: head.length, grid };
      if (Array.isArray(t.colW) && t.colW.length === t.ncol) data.colW = t.colW;
      ['orient', 'ttd', 'ttdPos', 'ttdAlign', 'ttdX', 'ttdY', 'fsJ', 'fsT', 'fsS', 'mode', 'fgrp'].forEach((k) => { if (t[k]) data[k] = t[k]; });
      if (!rows.length) data.blank = { rows: Math.max(1, body.length), tpl: tplOf().map((x) => x.c || 1) };
      const { error } = await EP.sb.from(TB).update({ data, nrow: rows.length, ncol: t.ncol, updated_at: new Date().toISOString() }).eq('id', t.id);
      b.disabled = false;
      if (error) { EP.toast(error.message, true); return false; }
      D.cache.delete(t.id); dirty = false; const d = pn.querySelector('#dt-dirty'); d.textContent = 'Tersimpan'; d.classList.remove('dirty');
      if (li.id) li.ncol = t.ncol;
      try { await propagateFmt(t, head, t.ncol); } catch (er) { EP.toast('Isian tersimpan, tetapi format tahun lain gagal disamakan: ' + er.message, true); }
      t.nrow = rows.length; yrPaint(rows.length); EP.toast('Tersimpan (' + rows.length + ' baris)');
      return true;
    }
    pn.querySelector('#dt-sv').onclick = () => save();
  }
  // ===== FORM GABUNGAN: beberapa tabel dalam satu form (gaya formulir) =====
  // tabel dengan kunci data.fgrp yang sama ditampilkan sebagai bagian-bagian dari satu form
  const fgMembers = (x) => (x && x.fg ? (D.list || []).filter((r) => r.fg === x.fg) : []);
  // No. Tabel untuk satu sheet: nomor induk tanpa huruf akhiran (10.1.3.a – 10.1.3.e → 10.1.3)
  const kdOf = (x) => (fgMembers(x).length > 1 ? String(x.kode || '').replace(/\.?[a-z]$/i, '') : x.kode || '');
  function openAny(mid, view, y) { const x = (D.list || []).find((r) => r.id === mid); return fgMembers(x).length > 1 ? openGroup(mid, view, y) : openInput(mid, view, y); }
  // label isian per kolom terbawah (beserta judul kelompok kolom bertingkat)
  function fieldMeta(head, ncol, tahun) {
    const tpl = leafTpl(head, ncol), st = []; let c0 = 0; tpl.forEach((k) => { st.push(c0); c0 += k; });
    const own = []; head.forEach((row, i) => row.forEach((x, j) => { if (x) for (let r = i; r < i + (x.r || 1); r++) for (let c = j; c < j + (x.c || 1); c++) (own[r] = own[r] || [])[c] = x; }));
    const isNo = (v) => /^\(?\d{1,2}(\s*=.*)?\)?$/.test(String(v || '').trim());
    const clean = (v) => yrTxt(v, tahun).replace(/\s*\n\s*/g, ' ');
    const fl = st.map((c, k) => { const stk = []; for (let r = 0; r < head.length; r++) { const x = (own[r] || [])[c]; if (x && String(x.v).trim() && !isNo(x.v) && !stk.includes(x)) stk.push(x); } const lab = stk.length ? stk[stk.length - 1] : null; const grp = stk.length > 1 && (stk[0].c || 1) > tpl[k] ? stk[0] : null; return { lab: lab ? clean(lab.v) : 'Kolom ' + (k + 1), grp: grp ? clean(grp.v) : null }; });
    return { tpl, st, fl };
  }
  // baris isian disusun ulang mengikuti kolom terbawah
  const fitRow = (r, tpl, st) => { if (r.length === tpl.length && r.every((x, i) => (x.c || 1) === tpl[i])) return r; const out = tpl.map((k) => (k > 1 ? { v: '', c: k } : { v: '' })); let c = 0; r.forEach((x) => { let i = st.length - 1; while (i > 0 && st[i] > c) i--; if (x && x.v) out[i].v = out[i].v ? out[i].v + ' ' + x.v : x.v; c += (x && x.c) || 1; }); return out; };
  const isLongF = (lab, v) => String(v || '').length > 60 || /keterangan|uraian|alamat|lokasi|catatan|permasalahan|deskripsi/i.test(lab);

  async function openGroup(mid, view, y) {
    const ed = EP.canEdit(); y = String(y || curY()); D.lastId = mid;
    const li0 = (D.list || []).find((x) => x.id === mid) || {}, G = li0.fg, members = fgMembers(li0);
    let S;
    try {
      S = await Promise.all(members.map(async (li) => {
        const key = keyOf(li); let id;
        if (ed) id = await rowFor(li.id, y); else { const h = (D.yrs[key] || {})[y]; id = h ? h.id : li.id; }
        let t = await loadOne(id);
        if (!ed && String(t.tahun) !== y) t = Object.assign({}, t, { tahun: +y, grid: t.grid.slice(0, t.head) });
        t = JSON.parse(JSON.stringify(t));
        const head = t.grid.slice(0, t.head), m = fieldMeta(head, t.ncol, y);
        const noCol = /^no\.?$/i.test(m.fl[0] && m.fl[0].lab.trim()) && m.fl.length > 1 ? 0 : -1;
        const rows = flatBody(t).filter((r) => r.some((x) => x && String(x.v || '').trim())).map((r) => fitRow(r, m.tpl, m.st));
        const single = t.mode === 'form' && rows.length <= 1;
        return { li, t, head, m, noCol, rows: single && !rows.length ? [m.tpl.map((k) => (k > 1 ? { v: '', c: k } : { v: '' }))] : rows, single, dirty: false };
      }));
    } catch (e) { return EP.toast(e.message, true); }
    let fe = null; // {s, r, snap}
    const blankOf = (s) => s.m.tpl.map((k) => (k > 1 ? { v: '', c: k } : { v: '' }));
    const titleOf = (t) => (t.judul || []).filter((x) => !/^tabel[\s-]*[\d.a-z]+\.?$/i.test(String(x).trim())).map((x) => yrTxt(x, y)).join(' ');
    const pn = document.createElement('div');
    pn.innerHTML = CSS + CSS_IN + CSS_G + `<div class="dti-top dtg-top"><button class="btn sm" id="dt-x" title="Kembali ke daftar data">← Kembali</button><span class="crumb">Data › ${esc(li0.grup || '')}</span><div class="spacer" style="flex:1"></div>
        <span class="dti-st" id="dt-dirty"></span>${ed ? `<button class="btn sm" id="dt-sv">${EP.icon('check')} Simpan</button>` : ''}
        <button class="btn sm" id="dt-pv">${EP.icon('eye')} Pratinjau</button><button class="btn sm" id="dt-xls">${EP.icon('download')} Ekspor</button></div>
      <div class="dti"><div class="dti-doc dtg"><div class="dti-badge">${EP.icon('table')}</div><div id="dt-pb"></div></div></div>`;
    view.innerHTML = ''; view.appendChild(pn); window.scrollTo(0, 0);
    const pb = pn.querySelector('#dt-pb');
    const readBack = () => pb.querySelectorAll('[data-gs]').forEach((el) => { const s = S[+el.dataset.gs], r = s && s.rows[+el.dataset.fr]; if (r && r[+el.dataset.fj]) { const v = el.value.trim(); if (r[+el.dataset.fj].v !== v) { r[+el.dataset.fj].v = v; s.dirty = true; } } });
    const fields = (s, si, row, ri, cls) => { let g = null; return `<div class="${cls}">${s.m.fl.map((f, k) => {
      if (k === s.noCol) return '';
      const gh = f.grp && f.grp !== g ? `<div class="dtf-g">${esc(f.grp)}</div>` : (!f.grp && g ? '<div class="dtf-g dtf-sep"></div>' : ''); g = f.grp;
      const v = (row[k] && row[k].v) || '', long = isLongF(f.lab, v), ro = ed ? '' : ' readonly', at = `data-gs="${si}" data-fr="${ri}" data-fj="${k}"`;
      return gh + `<label class="dtf-f${long ? ' w' : ''}"><span>${esc(f.lab)}</span>${long ? `<textarea rows="3" ${at}${ro} placeholder="Ketik di sini…">${esc(v)}</textarea>` : `<input ${at} value="${esc(v)}"${ro} placeholder="Isi ${esc(f.lab.toLowerCase())}">`}</label>`;
    }).join('')}</div>`; };
    const secHtml = (s, si) => {
      const t = s.t, open = fe && fe.s === si;
      const tools = `<span class="dtg-tools">${ed && !s.single ? `<button type="button" class="dtf-add" data-gadd="${si}">+ Tambah data</button>` : ''}${ed ? `<button type="button" class="icon-btn dtg-tb" data-gt="${si}" title="Ubah struktur tabel ini (kolom, judul, catatan)">${EP.icon('table')}</button>` : ''}</span>`;
      let body;
      if (s.single) body = fields(s, si, s.rows[0], 0, 'dtf-grid');
      else body = (s.rows.length ? '' : `<div class="dtg-empty">Belum ada data${ed ? ' — klik <b>+ Tambah data</b>' : ''}.</div>`) + s.rows.map((row, ri) => open && fe.r === ri
        ? `<div class="dtf-edit">${fields(s, si, row, ri, 'dtf-grid dtf-g3')}<div class="dtf-act"><button type="button" class="dtf-cancel" data-gcancel>Batal</button><button type="button" class="dtf-save" data-gok>Simpan</button></div></div>`
        : `<div class="dtf-row"><div class="dtf-sum">${s.m.fl.map((f, k) => k === s.noCol ? '' : `<div${isLongF(f.lab, row[k] && row[k].v) ? ' class="w"' : ''}><small>${esc(f.lab)}</small><b>${esc((row[k] && row[k].v) || '—')}</b></div>`).join('')}</div>${ed ? `<div class="dtf-ic"><button type="button" class="icon-btn" data-gedit="${si},${ri}" title="Ubah">${EP.icon('edit')}</button><button type="button" class="icon-btn" data-gdel="${si},${ri}" title="Hapus">${EP.icon('trash')}</button></div>` : ''}</div>`).join('');
      const foot = (t.foot || []).filter((x) => String(x).trim());
      return `<section class="dtg-sec" data-sec="${s.li.id}"><div class="dtf-sh"><div class="dtg-ttl"><b>${esc(titleOf(t) || t.sheet || '')}</b>${t.kode ? `<span>Tabel ${esc(t.kode)}</span>` : ''}</div>${tools}</div>${body}${foot.length ? `<div class="dtg-foot">${esc(foot.join('\n'))}</div>` : ''}</section>`;
    };
    const paint = () => {
      pb.innerHTML = `<div class="dti-h">${esc(G)}</div><div class="dtg-sub">Tahun ${esc(y)}</div>`
        + S.map(secHtml).join('') + (ed ? `<div class="dtg-bot"><button type="button" class="dtf-save" id="dt-sv2">Simpan</button></div>` : '');
    };
    paint();
    const sec0 = pb.querySelector(`[data-sec="${mid}"]`); if (sec0 && S[0].li.id !== mid) requestAnimationFrame(() => sec0.scrollIntoView({ block: 'start' }));
    const anyDirty = () => S.some((s) => s.dirty);
    const mark = () => { const d = pn.querySelector('#dt-dirty'); d.textContent = '● Perubahan belum disimpan'; d.classList.add('dirty'); };
    const leave = async (fn) => {
      readBack();
      if (anyDirty()) {
        const a = await dtAsk({ title: 'Perubahan belum disimpan', msg: 'Isian form ini belum disimpan. Simpan dulu sebelum keluar?', buttons: [{ v: 'drop', label: 'Keluar tanpa simpan' }].concat(ed ? [{ v: 'save', label: 'Simpan & keluar', cls: 'primary' }] : []) });
        if (!a) return false;
        if (a === 'save' && !(await save())) return false;
      }
      fn(); return true;
    };
    pn.querySelector('#dt-x').onclick = () => leave(() => EP.views.data(view));
    EP.dtOnYear = (ny) => {
      if (!pn.isConnected) return false; ny = String(ny); if (ny === y) return true;
      leave(() => { EP.state.year = ny; if (EP.buildModel) EP.buildModel(); openGroup(mid, view, ny); }).then((ok) => { if (!ok) { const ys = document.getElementById('year-sel'); if (ys) ys.value = y; } });
      return true;
    };
    const snapOf = (s) => { readBack(); const rs = s.rows.length ? s.rows : [blankOf(s), blankOf(s), blankOf(s)]; return Object.assign({}, s.t, { grid: s.head.concat(rs.map((r) => r.map((x) => ({ v: x.v, c: x.c })))) }); };
    // pratinjau, cetak & ekspor: satu dokumen berisi semua tabel dalam sheet (pengaturan cetak disimpan pada tabel pertama)
    const allDoc = () => { const t0 = S[0].t; return Object.assign({}, t0, { parts: S.map(snapOf), judul: [], foot: [], tahun: +y, ncol: Math.max(...S.map((s) => s.t.ncol || 1)), fname: `${G} ${y}` }); };
    pn.querySelector('#dt-pv').onclick = () => preview(allDoc(), (patch) => { Object.assign(S[0].t, patch); Object.keys(patch).forEach((k) => { if (patch[k] == null) delete S[0].t[k]; }); });
    pn.querySelector('#dt-xls').onclick = () => exportXlsx(allDoc());
    pb.addEventListener('click', (e) => {
      const q = (a) => e.target.closest('[' + a + ']');
      let b;
      if ((b = q('data-gpv'))) { const s = S[+b.dataset.gpv]; return preview(snapOf(s), (patch) => { Object.assign(s.t, patch); Object.keys(patch).forEach((k) => { if (patch[k] == null) delete s.t[k]; }); }); }
      if ((b = q('data-gx'))) return exportXlsx(snapOf(S[+b.dataset.gx]));
      if (!ed) return;
      if ((b = q('data-gt'))) { const s = S[+b.dataset.gt]; return leave(() => openInput(s.li.id, view, y, true)); }
      const close = () => { if (fe) { const s = S[fe.s]; if (!fe.snap && s.rows[fe.r] && s.rows[fe.r].every((x) => !x.v)) s.rows.splice(fe.r, 1); } fe = null; };
      if ((b = q('data-gadd'))) { readBack(); close(); const si = +b.dataset.gadd, s = S[si]; s.rows.push(blankOf(s)); fe = { s: si, r: s.rows.length - 1, snap: null }; paint(); const f = pb.querySelector('.dtf-edit [data-fj]'); if (f) f.focus(); return; }
      if ((b = q('data-gedit'))) { readBack(); close(); const [si, ri] = b.dataset.gedit.split(',').map(Number); fe = { s: si, r: ri, snap: JSON.parse(JSON.stringify(S[si].rows[ri])) }; paint(); const f = pb.querySelector('.dtf-edit [data-fj]'); if (f) f.focus(); return; }
      if (q('data-gok')) { readBack(); close(); paint(); return; }
      if (q('data-gcancel')) { readBack(); const s = S[fe.s]; if (fe.snap) { s.rows[fe.r] = fe.snap; } else s.rows.splice(fe.r, 1); fe = null; paint(); return; }
      if ((b = q('data-gdel'))) { readBack(); const [si, ri] = b.dataset.gdel.split(',').map(Number); fe = null; S[si].rows.splice(ri, 1); S[si].dirty = true; mark(); paint(); return; }
      if (e.target.closest('#dt-sv2')) save();
    });
    if (!ed) return;
    pb.addEventListener('input', () => { mark(); });
    async function save() {
      readBack();
      const bs = [pn.querySelector('#dt-sv'), pb.querySelector('#dt-sv2')].filter(Boolean); bs.forEach((x) => (x.disabled = true));
      let n = 0, err = '';
      for (const s of S) {
        if (!s.dirty) continue;
        const t = s.t, rows = s.rows.filter((r) => r.some((x, k) => k !== s.noCol && String(x.v || '').trim()));
        if (s.noCol >= 0) { const dot = s.rows.some((r) => /\.$/.test(String((r[s.noCol] || {}).v || ''))); rows.forEach((r, i) => { r[s.noCol].v = (i + 1) + (dot ? '.' : ''); }); }
        const grid = s.head.concat(rows.map((r) => r.map((x) => { const o = { v: x.v }; if (x.c > 1) o.c = x.c; if (isNumTxt(x.v)) o.n = 1; return o; })));
        const data = { judul: (t.judul || []).filter((x) => String(x).trim()), foot: t.foot || [], footEdited: true, head: s.head.length, grid };
        if (Array.isArray(t.colW) && t.colW.length === t.ncol) data.colW = t.colW;
        FMT.forEach((k) => { if (!(k in data) && t[k] != null && t[k] !== '') data[k] = t[k]; });
        if (!rows.length) data.blank = { rows: 5, tpl: s.m.tpl };
        const { error } = await EP.sb.from(TB).update({ data, nrow: rows.length, ncol: t.ncol, updated_at: new Date().toISOString() }).eq('id', t.id);
        if (error) { err = error.message; break; }
        D.cache.delete(t.id); s.dirty = false; n++; s.rows = rows.length || !s.single ? rows : [blankOf(s)];
        const h = (D.yrs[keyOf(s.li)] || {})[y]; if (h) h.nrow = rows.length;
      }
      bs.forEach((x) => (x.disabled = false));
      if (err) { EP.toast(err, true); return false; }
      fe = null; paint(); const d = pn.querySelector('#dt-dirty'); d.textContent = 'Tersimpan'; d.classList.remove('dirty');
      EP.toast(n ? `Tersimpan (${n} tabel)` : 'Tidak ada perubahan'); return true;
    }
    pn.querySelector('#dt-sv').onclick = () => save();
  }
  const CSS_G = `<style>
  .dti-top.dtg-top{position:sticky;top:0;z-index:20;background:var(--bg,#F4F6FA);padding:8px 0;margin:-8px 0 6px}
  .dtg .dti-h{margin-top:4px}.dtg-sub{text-align:center;font-size:12.5px;color:#64748B;margin-top:2px}
  .dtg-sec{scroll-margin-top:80px;margin-top:30px}.dtg-sec:first-of-type{margin-top:26px}
  .dtg-tb{opacity:0;transition:opacity .15s}.dtg-sec:hover .dtg-tb,.dtg-tb:focus{opacity:1}
  .dtg-ttl{display:flex;flex-direction:column;gap:2px;min-width:0}.dtg-ttl b{font-size:15.5px;color:#0F172A}.dtg-ttl span{font-size:11.5px;color:#94A3B8;font-weight:500}
  .dtg-tools{display:flex;align-items:center;gap:4px;flex:none}.dtg-tools .dtf-add{margin-right:8px}.dtg-tools .icon-btn{color:#94A3B8}.dtg-tools .icon-btn:hover{color:var(--primary)}
  .dtg-empty{background:#F8FAFC;border:1px dashed #D5DCE6;border-radius:14px;padding:16px;text-align:center;font-size:12.5px;color:#94A3B8}
  .dtg-foot{margin-top:12px;font-size:11.5px;color:#94A3B8;white-space:pre-line;padding-left:6px}
  .dtg-bot{display:flex;justify-content:center;margin-top:26px}.dtg-bot .dtf-save{padding:11px 44px;font-size:13.5px}
  </style>`;
})();
