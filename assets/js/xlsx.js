/* e-planner — Ekspor Excel yang mengikuti tampilan pratinjau/PDF.
   EP.htmlToXlsx(html, namaBerkas): dokumen HTML pratinjau dirender di bingkai tersembunyi, lalu setiap tabel
   & teks disalin ke lembar Excel lengkap dengan lebar kolom, sel gabung, garis, warna, huruf, perataan, format angka.
   Rumus: atribut data-f pada <td>, mis. data-f="{c-1}/{c-6}" atau "SUM({SUM:p1})".
     {c}, {c±n}  = alamat sel pada baris ini (kolom bergeser n);  {r}, {r±n} = nomor baris sel ini;
     {SUM:g}     = alamat sel pada kolom yang sama di semua baris <tr data-g="… g …">.
   Setiap <section class="pg"> di tingkat atas menjadi lembar tersendiri. */
(function () {
  'use strict';
  const EP = window.EP;
  const LIB = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
  let libP = null;
  const lib = () => libP || (libP = new Promise((ok, no) => { if (window.ExcelJS) return ok(window.ExcelJS); const s = document.createElement('script'); s.src = LIB; s.onload = () => ok(window.ExcelJS); s.onerror = () => { libP = null; no(new Error('Pustaka Excel gagal dimuat.')); }; document.head.appendChild(s); }));

  const colL = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const argb = (c) => { const m = String(c || '').match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); if (!m) return null; if (m[4] != null && +m[4] < 0.05) return null; return 'FF' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase(); };
  // teks Indonesia → angka (1.234.567 / 77,09 / 64,80%)
  const parseNum = (t) => {
    const s = String(t || '').trim(); if (!s || s.length > 24) return null;
    let m = s.match(/^(-?)(Rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?\s*(%?)$/);
    if (!m) return null;
    const int = m[3].replace(/\./g, ''), dec = m[4] || '', pc = !!m[5];
    if (/^0\d/.test(m[3]) && !dec) return null; // kode/nomor berawalan 0
    const v = +(m[1] + int + (dec ? '.' + dec : ''));
    if (!isFinite(v)) return null;
    const thou = /\./.test(m[3]) || Math.abs(v) >= 10000, dz = dec ? '.' + '0'.repeat(Math.min(dec.length, 4)) : '';
    return pc ? { v: v / 100, z: '0' + (dz || '') + '%' } : { v, z: (thou ? '#,##0' : '0') + dz };
  };
  const txtOf = (el) => {
    if (el.querySelector('table')) return [...el.querySelectorAll('tr')].map((r) => r.innerText.trim()).filter(Boolean).join('\n');
    return String(el.innerText || '').replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').trim();
  };
  const styleOf = (el, w) => {
    const cs = w.getComputedStyle(el), px = parseFloat(cs.fontSize) || 12;
    const font = { name: (cs.fontFamily.split(',')[0] || 'Arial').replace(/["']/g, '').trim() || 'Arial', size: Math.max(5, Math.round(px * 0.75 * 2) / 2), bold: +cs.fontWeight >= 600 || cs.fontWeight === 'bold', italic: cs.fontStyle === 'italic' };
    const fc = argb(cs.color); if (fc && fc !== 'FF000000') font.color = { argb: fc };
    const ha = { center: 'center', right: 'right', end: 'right', justify: 'justify' }[cs.textAlign] || 'left';
    const va = { middle: 'middle', bottom: 'bottom' }[cs.verticalAlign] || 'top';
    const bd = {}; ['top', 'right', 'bottom', 'left'].forEach((s) => { if (cs[`border-${s}-style`] !== 'none' && parseFloat(cs[`border-${s}-width`]) > 0) bd[s] = { style: parseFloat(cs[`border-${s}-width`]) >= 1.8 ? 'medium' : 'thin' }; });
    const bg = argb(cs.backgroundColor);
    return { font, alignment: { horizontal: ha, vertical: va, wrapText: true }, border: bd, fill: bg && bg !== 'FFFFFFFF' ? { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } } : null };
  };

  async function imgData(img) {
    try { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/png'); } catch (e) { return null; }
  }

  // satu lembar dari satu wadah (body atau section)
  async function sheetFrom(wb, ws, root, win, land) {
    const tables = [...root.querySelectorAll('table')].filter((t) => !t.parentElement.closest('td,th'));
    // kolom induk: tabel dengan jumlah kolom terbanyak
    const ncol = (t) => Math.max(0, ...[...t.rows].map((r) => [...r.cells].reduce((a, c) => a + (c.colSpan || 1), 0)));
    const master = tables.slice().sort((a, b) => ncol(b) - ncol(a))[0];
    const N = master ? ncol(master) : 1;
    let widths = new Array(N).fill(0);
    if (master) {
      const cols = [...master.querySelectorAll(':scope>colgroup>col')];
      if (cols.length === N) widths = cols.map((c) => c.getBoundingClientRect().width);
      // baris dengan sel tunggal per kolom
      if (!widths.every((x) => x > 0)) {
        const grid = []; [...master.rows].forEach((r, ri) => { grid[ri] = grid[ri] || []; let c = 0; [...r.cells].forEach((cell) => { while (grid[ri][c]) c++; const cs = cell.colSpan || 1, rs = cell.rowSpan || 1; for (let i = 0; i < rs; i++) { grid[ri + i] = grid[ri + i] || []; for (let j = 0; j < cs; j++) grid[ri + i][c + j] = 1; } if (cs === 1 && !widths[c]) widths[c] = cell.getBoundingClientRect().width; c += cs; }); });
        const W = master.getBoundingClientRect().width, known = widths.reduce((a, b) => a + b, 0), miss = widths.filter((x) => !x).length;
        widths = widths.map((x) => x || Math.max(30, (W - known) / Math.max(1, miss)));
      }
    } else widths = [Math.max(400, root.getBoundingClientRect().width)];
    const totW = widths.reduce((a, b) => a + b, 0) || 1, x0 = (master || root).getBoundingClientRect().left;
    ws.columns = widths.map((w) => ({ width: Math.max(1.2, Math.round((w / 7) * 100) / 100) }));
    const colAt = (x) => { let acc = 0; for (let i = 0; i < N; i++) { acc += widths[i]; if (x - x0 < acc - 2) return i + 1; } return N; };

    let R = 1; const pend = [], groups = new Map(), trRow = new Map(); let titleRows = null;
    const setCell = (r, c, val, st, z) => {
      const cell = ws.getCell(r, c); cell.value = val;
      if (st) { cell.font = st.font; cell.alignment = st.alignment; if (Object.keys(st.border).length) cell.border = st.border; if (st.fill) cell.fill = st.fill; }
      if (z) cell.numFmt = z; return cell;
    };
    const styleRange = (r1, c1, r2, c2, st) => { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const cell = ws.getCell(r, c); if (st.fill) cell.fill = st.fill; const b = {}; if (st.border.top && r === r1) b.top = st.border.top; if (st.border.bottom && r === r2) b.bottom = st.border.bottom; if (st.border.left && c === c1) b.left = st.border.left; if (st.border.right && c === c2) b.right = st.border.right; if (Object.keys(b).length) cell.border = Object.assign({}, cell.border || {}, b); } };

    const doTable = (t) => {
      const n = ncol(t), occ = [], startR = R, thead = t.tHead ? t.tHead.rows.length : 0;
      [...t.rows].forEach((tr, ri) => {
        const er = R + ri; trRow.set(tr, er); occ[ri] = occ[ri] || [];
        (tr.dataset.g || '').split(/\s+/).filter(Boolean).forEach((g) => { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(er); });
        const h = tr.getBoundingClientRect().height; if (h) ws.getRow(er).height = Math.max(11, Math.round(h * 0.75 * 10) / 10);
        let c = 0; const cells = [...tr.cells];
        cells.forEach((cell, ci) => {
          while (occ[ri][c]) c++;
          let cs = cell.colSpan || 1; const rs = cell.rowSpan || 1;
          if (n < N && ci === cells.length - 1) cs = Math.max(cs, N - c); // tabel lebih sempit: sel terakhir sampai tepi
          for (let i = 0; i < rs; i++) { occ[ri + i] = occ[ri + i] || []; for (let j = 0; j < cs; j++) occ[ri + i][c + j] = 1; }
          const col = c + 1, st = styleOf(cell, win), txt = txtOf(cell);
          let val = txt, z = null; const num = cell.dataset.v != null ? { v: +cell.dataset.v, z: cell.dataset.z || null } : parseNum(txt);
          if (num) { val = num.v; z = num.z; }
          if (cell.dataset.z) z = cell.dataset.z;
          setCell(er, col, val === '' ? null : val, st, z);
          if (cs > 1 || rs > 1) { ws.mergeCells(er, col, er + rs - 1, col + cs - 1); styleRange(er, col, er + rs - 1, col + cs - 1, st); }
          if (cell.dataset.f) pend.push({ r: er, c: col, f: cell.dataset.f, res: num ? num.v : null });
          c += cs;
        });
      });
      if (thead && titleRows == null) titleRows = `${startR}:${startR + thead - 1}`;
      R += t.rows.length;
    };
    const emitText = (el, nodes) => {
      const cs = win.getComputedStyle(el), st = styleOf(el, win), eb = el.getBoundingClientRect(), rg = el.ownerDocument.createRange(); rg.setStartBefore(nodes[0]); rg.setEndAfter(nodes[nodes.length - 1]); const rb = rg.getBoundingClientRect(), b = rb.width ? rb : eb;
      const center = st.alignment.horizontal === 'center' && eb.width > totW * 0.6;
      const c1 = center ? 1 : colAt(b.left + 2), pre = /pre/.test(cs.whiteSpace);
      // per baris: gaya huruf diambil dari elemen teks baris itu (mis. nama tebal & bergaris bawah pada tanda tangan)
      const segs = []; let cur = { t: '', el: null };
      const push = () => { segs.push(cur); cur = { t: '', el: null }; };
      const walk = (node) => node.childNodes.forEach((c) => {
        if (c.nodeType === 3) { const parts = pre ? c.textContent.split('\n') : [c.textContent.replace(/\n/g, ' ')]; parts.forEach((pt, i) => { if (i) push(); if (pt.trim() && !cur.el) cur.el = c.parentElement; cur.t += pt; }); return; }
        if (c.nodeType !== 1) return; const ccs = win.getComputedStyle(c); if (ccs.display === 'none') return;
        if (c.tagName === 'BR') return push();
        if (/block|flex|list-item/.test(ccs.display)) { if (cur.t.trim()) push(); walk(c); if (cur.t.trim()) push(); return; }
        walk(c);
      });
      walk({ childNodes: nodes }); if (cur.t.trim() || !segs.length) push();
      while (segs.length > 1 && !segs[segs.length - 1].t.trim()) segs.pop();
      segs.forEach((sg) => {
        const v = pre ? sg.t.replace(/\s+$/, '') : sg.t.replace(/\s+/g, ' ').trim();
        const s2 = sg.el && sg.el !== el ? styleOf(sg.el, win) : st;
        let u = false; for (let e = sg.el; e && e !== el.parentElement; e = e.parentElement) if (/underline/.test(win.getComputedStyle(e).textDecorationLine)) { u = true; break; }
        const font = Object.assign({}, s2.font); if (u) font.underline = true;
        const cst = Object.assign({}, st, { font, alignment: Object.assign({}, st.alignment, { wrapText: false }), border: {} });
        setCell(R, c1, v || null, cst); if (center && N > 1) ws.mergeCells(R, 1, R, N);
        R++;
      });
    };
    const doBlock = async (el) => {
      if (/^(SCRIPT|STYLE|COLGROUP)$/.test(el.tagName)) return;
      const cs = win.getComputedStyle(el); if (cs.display === 'none') return;
      if (el.tagName === 'TABLE') { doTable(el); R++; return; }
      if (el.querySelector('table') || (el.children.length && [...el.children].some((c) => /^(DIV|SECTION|H\d|P|TABLE|IMG)$/.test(c.tagName)) && el.tagName !== 'P')) {
        // berdampingan (flex baris): tiap anak mulai di baris yang sama
        if (/flex/.test(cs.display) && !/column/.test(cs.flexDirection)) { const r0 = R; let rm = R; for (const ch of [...el.children]) { R = r0; await doBlock(ch); rm = Math.max(rm, R); } R = rm; return; }
        // teks/inline di antara blok (mis. judul di bawah logo, teks TTD) diproses sebagai satu blok teks
        let run = [];
        const flush = () => { if (run.some((n) => n.nodeType === 1 ? n.tagName !== 'BR' && String(n.textContent).trim() : String(n.textContent).trim())) emitText(el, run); run = []; };
        for (const ch of [...el.childNodes]) {
          const blk = ch.nodeType === 1 && ch.tagName !== 'BR' && (/^(DIV|SECTION|H\d|P|TABLE|IMG|UL|OL)$/.test(ch.tagName) || /block|flex|table|list-item/.test(win.getComputedStyle(ch).display));
          if (blk) { flush(); await doBlock(ch); } else run.push(ch);
        }
        flush(); return;
      }
      const img = el.tagName === 'IMG' ? el : null;
      if (img) {
        const d = await imgData(img), b = img.getBoundingClientRect();
        if (d) { const id = wb.addImage({ base64: d, extension: 'png' }); const c = colAt(b.left); ws.addImage(id, { tl: { col: c - 1 + Math.max(0, ((b.left - x0) - widths.slice(0, c - 1).reduce((a, x) => a + x, 0)) / widths[c - 1]), row: R - 1 }, ext: { width: b.width, height: b.height } }); }
        const rows = Math.max(1, Math.ceil(b.height / 16)); for (let i = 0; i < rows; i++) ws.getRow(R + i).height = 12; R += rows; return;
      }
      if (!String(el.innerText || '').trim()) { R++; return; }
      emitText(el, [...el.childNodes]);
    };
    for (const ch of [...root.childNodes]) { if (ch.nodeType === 1) await doBlock(ch); }
    // rumus
    pend.forEach((p) => {
      let f = p.f.replace(/\{SUM:([^}]+)\}/g, (_, g) => {
        const rows = (groups.get(g) || []).slice().sort((a, b) => a - b); if (!rows.length) return '0';
        const L = colL(p.c), out = []; let a = rows[0], b = rows[0];
        for (let i = 1; i <= rows.length; i++) { if (rows[i] === b + 1) { b = rows[i]; continue; } out.push(a === b ? `${L}${a}` : `${L}${a}:${L}${b}`); a = b = rows[i]; }
        return out.join(',');
      }).replace(/\{c([+-]\d+)?\}/g, (_, d) => colL(p.c + (+d || 0)) + p.r).replace(/\{r([+-]\d+)?\}/g, (_, d) => String(p.r + (+d || 0)));
      f = f.replace(/^=/, '');
      const cell = ws.getCell(p.r, p.c); cell.value = { formula: f, result: p.res == null ? undefined : p.res };
    });
    ws.pageSetup = Object.assign(ws.pageSetup || {}, ws._paper ? { paperSize: ws._paper } : {}, { orientation: land ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: ws._mg || { left: 0.4, right: 0.4, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.2 } });
    if (titleRows) ws.pageSetup.printTitlesRow = titleRows;
    ws.views = [{ showGridLines: false }];
  }

  EP.htmlToXlsx = async function (html, name) {
    EP.toast('Menyiapkan berkas Excel…');
    let ExcelJS; try { ExcelJS = await lib(); } catch (e) { return EP.toast(e.message, true); }
    // lebar render = lebar isi lembar pratinjau, agar lebar kolom & posisi teks sama dengan pratinjau
    const pg = EP.pageOf ? EP.pageOf(html) : { w: 297, h: 210, m: 10 }, land = pg.w > pg.h, pxmm = 96 / 25.4;
    const fr = document.createElement('iframe');
    fr.style.cssText = `position:fixed;left:-20000px;top:0;width:${Math.round((pg.w - (pg.ml != null ? pg.ml + pg.mr : 2 * pg.m)) * pxmm + 16)}px;height:1000px;border:0;visibility:hidden`;
    document.body.appendChild(fr);
    try {
      await new Promise((ok) => { fr.onload = ok; fr.srcdoc = String(html).replace(/<script>\s*window\.onload[\s\S]*?<\/script>/i, '').replace(/<\/head>/i, '<style>html,body{margin:0!important;padding:0 8px!important}</style></head>'); });
      const d = fr.contentDocument, w = fr.contentWindow; if (d.fonts && d.fonts.ready) await d.fonts.ready;
      const PS = { A4: 9, A3: 8, LETTER: 1, LEGAL: 5 }, mmk = (a, b2) => Math.abs(Math.min(pg.w, pg.h) - a) < 2 && Math.abs(Math.max(pg.w, pg.h) - b2) < 2;
      const inch = (v) => Math.round((v / 25.4) * 100) / 100, MGX = pg.ml != null ? { left: inch(pg.ml), right: inch(pg.mr), top: inch(pg.mt), bottom: inch(pg.mb), header: 0.2, footer: 0.2 } : null;
      const paper = mmk(210, 297) ? PS.A4 : mmk(297, 420) ? PS.A3 : mmk(216, 356) ? PS.LEGAL : mmk(216, 279) ? PS.LETTER : null;
      await Promise.all([...d.images].map((im) => (im.complete ? 1 : new Promise((r) => { im.onload = im.onerror = r; }))));
      const wb = new ExcelJS.Workbook(); wb.creator = 'e-planner'; wb.calcProperties = { fullCalcOnLoad: true };
      const secs = [...d.body.children].filter((x) => x.tagName === 'SECTION' || (x.classList && x.classList.contains('pg')));
      const used = new Set(), sname = (t, i) => { let s = String(t || 'Data').replace(/[\\/?*[\]:]/g, ' ').slice(0, 28).trim() || 'Data'; let k = s, j = 2; while (used.has(k)) k = s.slice(0, 25) + ' ' + j++; used.add(k); return k; };
      if (secs.length > 1) { for (let i = 0; i < secs.length; i++) { const t = (secs[i].innerText.match(/Sub Kegiatan\s*:\s*([\d.]+)/) || [])[1]; const ws1 = wb.addWorksheet(sname(t || 'Hal ' + (i + 1))); ws1._paper = paper; ws1._mg = MGX; await sheetFrom(wb, ws1, secs[i], w, land); } }
      else { const ws1 = wb.addWorksheet(sname(String(name || '').replace(/^\d+_/, ''))); ws1._paper = paper; ws1._mg = MGX; await sheetFrom(wb, ws1, d.body, w, land); }
      const buf = await wb.xlsx.writeBuffer();
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.download = String(name || 'Dokumen').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.xlsx'; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      EP.toast('Berkas Excel diunduh');
    } catch (e) { console.error(e); EP.toast('Ekspor gagal: ' + e.message, true); } finally { fr.remove(); }
  };
})();
