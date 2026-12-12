/* e-planner — Penampil pratinjau dokumen (gaya penampil PDF): bilah atas berjudul, halaman putih di latar abu-abu,
   navigasi halaman & zoom di kanan. Dipakai semua pratinjau (menu Cetak, PK, RKA).
   EP.docViewer({ title, sub, controls, render: () => html, onXls, onMount(api) }) */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const CSS = `<style id="dv-css">
  .dv{position:fixed;inset:0;z-index:90;background:#E9EAEE;display:flex;flex-direction:column;font-family:inherit}
  .dv-top{min-height:68px;flex:none;background:#fff;border-bottom:1px solid #DADCE0;display:flex;align-items:center;flex-wrap:nowrap;gap:8px 14px;padding:10px 22px}
  .dv-av{width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#2F80D8,#16a34a);color:#fff;display:grid;place-items:center;flex:none}
  .dv-av svg{width:20px;height:20px}
  .dv-tt{min-width:160px;flex:0 1 300px}.dv-tt .t{font-size:15px;font-weight:600;color:#1f2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dv-tt .s{font-size:12.5px;color:#6b7280;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .dv-ctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end;flex:1 1 0;min-width:0}
  .dv-ctl select{max-width:260px;text-overflow:ellipsis;height:34px;border:1px solid #DADCE0;border-radius:999px;padding:0 12px;font:inherit;font-size:13px;background:#fff;color:#1f2937}
  .dv-ctl label{font-size:12px;color:#6b7280;display:flex;align-items:center;gap:6px;white-space:nowrap}
  .dv-pill{height:42px;border:1px solid #DADCE0;border-radius:999px;background:#fff;padding:0 20px;display:inline-flex;align-items:center;gap:8px;font:inherit;font-size:14px;font-weight:600;color:#1f2937;cursor:pointer}
  .dv-pill:hover{background:#F1F3F4}.dv-pill svg{width:17px;height:17px}
  .dv-ic{width:40px;height:40px;border:0;border-radius:50%;background:none;color:#3c4043;display:grid;place-items:center;cursor:pointer;flex:none}
  .dv-ic:hover{background:#F1F3F4}.dv-ic svg{width:21px;height:21px}
  .dv-body{flex:1;position:relative;min-height:0}
  .dv-body iframe{width:100%;height:100%;border:0;display:block;background:#E9EAEE}
  .dv-nav{position:absolute;right:22px;bottom:28px;width:58px;background:#fff;border-radius:16px;box-shadow:0 1px 3px rgba(0,0,0,.18),0 6px 18px rgba(0,0,0,.08);display:flex;flex-direction:column;align-items:center;padding:8px 0;gap:2px}
  .dv-nav .pg{width:42px;height:42px;border:1px solid #DADCE0;border-radius:10px;display:grid;place-items:center;font-size:14px;color:#1f2937;margin-top:2px}
  .dv-nav .tot{height:36px;display:grid;place-items:center;font-size:13px;color:#3c4043}
  .dv-nav hr{width:34px;border:0;border-top:1px solid #E5E7EB;margin:4px 0}
  .dv-nav button{width:40px;height:40px;border:0;background:none;border-radius:50%;color:#3c4043;cursor:pointer;display:grid;place-items:center}
  .dv-nav button:hover{background:#F1F3F4}.dv-nav button svg{width:20px;height:20px}
  .dv-find{position:absolute;top:12px;right:22px;background:#fff;border-radius:12px;box-shadow:0 2px 10px rgba(0,0,0,.15);padding:8px;display:flex;gap:6px;align-items:center}
  .dv-find input{height:34px;border:1px solid #DADCE0;border-radius:8px;padding:0 10px;font:inherit;font-size:13px;width:240px}
  .dv-find.hidden{display:none}
  .dv-mg{position:relative}.dv-mgp{position:absolute;right:0;top:44px;background:#fff;border:1px solid #DADCE0;border-radius:12px;box-shadow:0 8px 24px rgba(15,23,42,.16);padding:12px;width:240px;z-index:6}
  .dv-mgt{font-size:12.5px;font-weight:600;color:#334155;margin-bottom:8px}.dv-mgg{display:grid;grid-template-columns:1fr 1fr;gap:8px}.dv-mgg label{display:flex;flex-direction:column;gap:3px;font-size:11.5px;color:#64748B}
  .dv-mgg input{height:30px;border:1px solid #CBD5E1;border-radius:7px;padding:0 8px;font:inherit;font-size:13px;width:100%}.dv-mgf{display:flex;justify-content:flex-end;gap:6px;margin-top:10px}
  .dv-mgf button{height:30px;border:1px solid #DADCE0;border-radius:999px;background:#fff;padding:0 12px;font:inherit;font-size:12.5px;cursor:pointer}.dv-mgf button.on{background:#2F80D8;border-color:#2F80D8;color:#fff}
  .dv-dl{position:relative}.dv-dm{position:absolute;right:0;top:46px;background:#fff;border:1px solid #DADCE0;border-radius:12px;box-shadow:0 8px 24px rgba(15,23,42,.16);padding:6px;min-width:190px;z-index:5}
  .dv-dm button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:9px 10px;border-radius:8px;font:inherit;font-size:13.5px;color:#1f2937;cursor:pointer;text-align:left}.dv-dm button:hover{background:#F1F3F4}
  .dv-dm b{font-size:10px;font-weight:700;color:#fff;border-radius:4px;padding:2px 5px}.dv-dm b.pdf{background:#DC2626}.dv-dm b.xls{background:#16A34A}
  .dv.dv-side{left:auto;width:min(1040px,64vw);z-index:60;border-left:1px solid #DADCE0;box-shadow:-12px 0 32px rgba(15,23,42,.22)}
  .dv.dv-side .dv-top{height:auto;min-height:68px;flex-wrap:wrap;padding:10px 14px;gap:8px}
  .dv.dv-side .dv-tt{flex:1 1 220px}.dv.dv-side .dv-ctl{order:9;flex:1 1 100%;justify-content:flex-start}
  @media (max-width:900px){.dv.dv-side{width:100vw}}
  </style>`;
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    doc: SVG('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/>'),
    print: SVG('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
    search: SVG('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
    dl: SVG('<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    x: SVG('<path d="M18 6L6 18M6 6l12 12"/>'),
    up: SVG('<path d="M18 15l-6-6-6 6"/>'), down: SVG('<path d="M6 9l6 6 6-6"/>'),
    zin: SVG('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M11 8v6M8 11h6"/>'), zout: SVG('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6"/>')
  };
  const PAPER = { A4: [210, 297], A3: [297, 420], F4: [215, 330], LETTER: [216, 279], LEGAL: [216, 356] };
  // ukuran halaman dari aturan @page pada dokumen
  // margin @page (mm): 1–4 nilai seperti CSS → {mt, mr, mb, ml}
  const mgOf = (html) => {
    const m = String(html).match(/@page\s*\{[^}]*?margin\s*:\s*([^;}]+)/i); let v = [12, 12, 12, 12];
    if (m) { const t = m[1].trim().split(/\s+/).map((x) => { const n = parseFloat(x); return /in$/.test(x) ? n * 25.4 : /cm$/.test(x) ? n * 10 : n; }).filter((x) => isFinite(x)); if (t.length === 1) v = [t[0], t[0], t[0], t[0]]; else if (t.length === 2) v = [t[0], t[1], t[0], t[1]]; else if (t.length === 3) v = [t[0], t[1], t[2], t[1]]; else if (t.length >= 4) v = t.slice(0, 4); }
    return { mt: v[0], mr: v[1], mb: v[2], ml: v[3] };
  };
  const pageOf = (html) => {
    const M = mgOf(html), mm = String(html).match(/@page\s*\{[^}]*size\s*:\s*(\d+(?:\.\d+)?)mm\s+(\d+(?:\.\d+)?)mm/i);
    if (mm) return Object.assign({ w: +mm[1], h: +mm[2], m: M.ml }, M);
    const m = String(html).match(/@page\s*\{[^}]*size\s*:\s*([A-Za-z0-9]+)?\s*(landscape|portrait)?/i);
    const p = PAPER[String((m && m[1]) || 'A4').toUpperCase()] || PAPER.A4, land = m && /landscape/i.test(m[2] || m[1] || '');
    return Object.assign({ w: land ? p[1] : p[0], h: land ? p[0] : p[1], m: M.ml }, M);
  };
  // ganti margin @page pada dokumen (dipakai pratinjau, cetak, PDF, Excel)
  EP.setPageMargin = (html, g) => {
    if (!g) return html; const v = `margin:${+g.t || 0}mm ${+g.r || 0}mm ${+g.b || 0}mm ${+g.l || 0}mm`; let h = String(html);
    if (/@page\s*\{[^}]*?margin\s*:/i.test(h)) return h.replace(/(@page\s*\{[^}]*?)margin\s*:\s*[^;}]+/i, '$1' + v);
    if (/@page\s*\{/i.test(h)) return h.replace(/@page\s*\{/i, '@page{' + v + ';');
    return /<\/head>/i.test(h) ? h.replace(/<\/head>/i, `<style>@page{${v}}</style></head>`) : `<style>@page{${v}}</style>` + h;
  };
  EP.pageOf = (html) => pageOf(html);
  const stamp = () => { const d = new Date(), p = (x) => String(x).padStart(2, '0'); return `Dibuat ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} pukul ${p(d.getHours())}.${p(d.getMinutes())}`; };

  EP.docViewer = function (o) {
    if (!document.getElementById('dv-css')) document.head.insertAdjacentHTML('beforeend', CSS);
    if (o.side) document.querySelectorAll('.dv.dv-side').forEach((x) => (x._close ? x._close() : x.remove()));
    const el = document.createElement('div'); el.className = 'dv' + (o.side ? ' dv-side' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', o.side ? 'false' : 'true');
    el.innerHTML = `<div class="dv-top"><div class="dv-av">${I.doc}</div><div class="dv-tt"><div class="t">${esc(o.fileName ? (typeof o.fileName === 'function' ? o.fileName() : o.fileName) : (o.title || 'Pratinjau'))}</div><div class="s" id="dv-sub">${esc(o.sub || stamp())}</div></div>
        <div class="dv-ctl">${o.controls || ''}<div class="dv-mg"><button class="dv-pill" id="dv-mgb" title="Atur margin halaman (mm)" style="height:34px;padding:0 14px">Margin</button><div class="dv-mgp hidden" id="dv-mgp"><div class="dv-mgt">Margin halaman (mm)</div><div class="dv-mgg">${[['t', 'Atas'], ['b', 'Bawah'], ['l', 'Kiri'], ['r', 'Kanan']].map(([k, t]) => `<label>${t}<input type="number" min="0" max="60" step="0.5" data-mg="${k}"></label>`).join('')}</div><div class="dv-mgf"><button id="dv-mgr" title="Kembali ke margin bawaan dokumen">Asli</button><button id="dv-mga" class="on">Terapkan</button></div></div></div></div>
        <button class="dv-ic" id="dv-prt" title="Cetak">${I.print}</button>
        <button class="dv-ic" id="dv-fnd" title="Cari di dokumen">${I.search}</button>
        <div class="dv-dl"><button class="dv-ic" id="dv-dlb" title="Unduh">${I.dl}</button><div class="dv-dm hidden" id="dv-dm"><button data-dl="pdf"><b class="pdf">PDF</b> Unduh PDF</button>${o.onXls ? '<button data-dl="xls"><b class="xls">XLS</b> Unduh Excel</button>' : ''}</div></div>
        <button class="dv-ic" id="dv-x" title="Tutup">${I.x}</button></div>
      <div class="dv-body"><iframe id="dv-if" title="Pratinjau dokumen"></iframe>
        <div class="dv-find hidden" id="dv-fb"><input id="dv-fq" placeholder="Cari di dokumen…"><button class="dv-ic" id="dv-fn" title="Berikutnya" style="width:34px;height:34px">${I.down}</button></div>
      </div>`;
    document.body.appendChild(el);
    const $ = (s) => el.querySelector(s), fr = $('#dv-if');
    let zoom = 1, pg = { w: 210, h: 297, m: 12 };
    const pxmm = 96 / 25.4;
    const win = () => fr.contentWindow, doc = () => fr.contentDocument;
    const pageH = () => (pg.h * pxmm + 18) * zoom;
    const pages = () => { const d = doc(); return d ? [...d.querySelectorAll('.pg')] : []; };
    const upd = () => {
      const d = doc(); if (!d || !d.body) return;
      const P = pages(); let tot, cur;
      if (P.length) {
        // tiap bagian bisa lebih dari satu lembar kertas
        const sh = pg.h * pxmm, y = win().scrollY / zoom + 60; tot = 0; cur = 1;
        P.forEach((x) => { const n = Math.max(1, Math.ceil((x.offsetHeight - 4) / sh)); for (let k = 0; k < n; k++) { tot++; if (x.offsetTop + k * sh <= y) cur = tot; } });
      }
      else { tot = Math.max(1, Math.ceil((d.body.scrollHeight * zoom - 4) / (pg.h * pxmm * zoom))); cur = Math.min(tot, Math.floor((win().scrollY + 40) / pageH()) + 1); }
      el.dataset.pg = cur + '/' + tot;
    };
    const go = (dir) => {
      const P = pages();
      if (!P.length) return win().scrollBy({ top: dir * pageH(), behavior: 'smooth' });
      const sh = pg.h * pxmm, tops = []; P.forEach((x) => { const n = Math.max(1, Math.ceil((x.offsetHeight - 4) / sh)); for (let k = 0; k < n; k++) tops.push(x.offsetTop + k * sh); });
      const cur = +$('#dv-pg').textContent, t = tops[Math.min(tops.length, Math.max(1, cur + dir)) - 1];
      if (t != null) win().scrollTo({ top: t * zoom - 24, behavior: 'smooth' });
    };
    // Pecah dokumen menjadi lembar-lembar seukuran kertas (@page), tabel dipotong per baris dengan judul kolom diulang
    const rowGroups = (tb) => {
      const out = []; let g = [], end = -1;
      [...tb.rows].forEach((r, i) => { g.push(r); [...r.cells].forEach((c) => { end = Math.max(end, i + (c.rowSpan || 1) - 1); }); if (i >= end) { out.push(g); g = []; } });
      if (g.length) out.push(g); return out;
    };
    const paginate = (d) => {
      const H = pg.h * pxmm;
      let secs = [...d.querySelectorAll('.pg')];
      if (!secs.length) {
        const w = d.createElement('div'); w.className = 'pg';
        [...d.body.childNodes].forEach((n) => { if (!(n.nodeType === 1 && /^(SCRIPT|STYLE)$/.test(n.tagName))) w.appendChild(n); });
        d.body.appendChild(w); secs = [w];
      }
      secs.forEach((sec) => {
        if (sec.offsetHeight <= H + 2) return;
        const mk = () => { const p = d.createElement(sec.tagName); p.className = sec.className; sec.parentNode.insertBefore(p, sec); return p; };
        const over = (p) => p.offsetHeight > H + 1;
        let cur = mk();
        [...sec.childNodes].forEach((el) => {
          if (el.nodeType !== 1) { if (String(el.textContent).trim()) cur.appendChild(el); return; }
          const tb = el.tagName === 'TABLE' && el.tBodies.length ? el : null;
          cur.appendChild(el);
          if (!over(cur)) return;
          if (!tb) { if (cur.childNodes.length > 1) { el.remove(); cur = mk(); cur.appendChild(el); } return; }
          // tabel: susun ulang per kelompok baris
          el.remove();
          const shell = () => { const t = tb.cloneNode(false); [...tb.children].filter((c) => c.tagName === 'COLGROUP').forEach((c) => t.appendChild(c.cloneNode(true))); if (tb.tHead) t.appendChild(tb.tHead.cloneNode(true)); const b = d.createElement('tbody'); t.appendChild(b); return t; };
          let t = shell(); cur.appendChild(t);
          const groups = [].concat(...[...tb.tBodies].map(rowGroups));
          groups.forEach((g) => {
            const b = t.tBodies[0]; g.forEach((r) => b.appendChild(r));
            if (over(cur) && b.rows.length > g.length) { g.forEach((r) => r.remove()); cur = mk(); t = shell(); cur.appendChild(t); g.forEach((r) => t.tBodies[0].appendChild(r)); }
            else if (over(cur) && b.rows.length === g.length && cur.childNodes.length > 1) { t.remove(); cur = mk(); cur.appendChild(t); }
          });
          if (tb.tFoot) { t.appendChild(tb.tFoot); if (over(cur)) { const f = t.tFoot; f.remove(); cur = mk(); t = shell(); t.appendChild(f); cur.appendChild(t); } }
        });
        sec.remove();
      });
    };
    const decorate = () => {
      const d = doc(); if (!d || !d.head) return;
      const st = d.createElement('style'); st.id = 'dv-deco';
      const sh = 'box-shadow:0 1px 3px rgba(0,0,0,.2),0 4px 16px rgba(0,0,0,.08);background:#fff !important';
      const pgFixed = [...d.querySelectorAll('.pg')].some((x) => /absolute/.test(getComputedStyle(x.firstElementChild || x).position));
      st.textContent = `td,th{border-width:.5px !important}table{border-width:.5px !important}.pg{page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto;break-after:auto}
        @media screen{html{background:#E9EAEE}body{margin:0 !important;padding:24px 0 60px !important;background:transparent !important;width:auto !important;min-height:0 !important;box-shadow:none !important}.pg{box-sizing:border-box;width:${pg.w}mm;min-height:${pg.h}mm;padding:${pg.mt}mm ${pg.mr}mm ${pg.mb}mm ${pg.ml}mm;margin:0 auto 18px !important;overflow:hidden;${sh}}}`;
      d.head.appendChild(st);
      if (!pgFixed && !flat) {
        try { paginate(d); } catch (e) { console.warn('paginate', e); }
        // cetak = sama persis dengan pratinjau: satu .pg = satu lembar, tanpa margin tambahan dan tanpa zoom layar
        const sp = d.createElement('style'); sp.id = 'dv-print';
        sp.textContent = `@media print{@page{margin:0}html,body{margin:0 !important;padding:0 !important;background:#fff !important;zoom:1 !important;width:auto !important}.pg{box-sizing:border-box;position:relative;width:${pg.w}mm;height:${(pg.h - 0.4).toFixed(1)}mm;padding:${pg.mt}mm ${pg.mr}mm ${pg.mb}mm ${pg.ml}mm;margin:0 !important;overflow:hidden;box-shadow:none !important}}`;
        d.head.appendChild(sp);
        // nomor halaman "Hal x dari y" bila dokumen memintanya lewat @page (counter(pages))
        if (/counter\(pages\)/.test(raw)) { const P = [...d.querySelectorAll('.pg')]; P.forEach((x, i) => { x.style.position = 'relative'; const n = d.createElement('div'); n.className = 'dv-pno'; n.textContent = `Hal ${i + 1} dari ${P.length}`; n.style.cssText = `position:absolute;top:${Math.max(3, pg.mt / 2).toFixed(1)}mm;right:${pg.mr}mm;font:6pt Arial,sans-serif;color:#000`; x.appendChild(n); }); }
      }
      d.body.style.zoom = zoom; upd();
      win().addEventListener('scroll', upd);
      win().addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); z(e.deltaY < 0 ? 1.1 : 1 / 1.1); } }, { passive: false });
      win().addEventListener('keydown', keyZ);
    };
    let raw = '', raw0 = '', fitted = false, flat = false, lastLo = null;
    const mgKey = 'ep-mg:' + (o.marginKey || o.title || 'dok');
    let MG = null; try { MG = JSON.parse(localStorage.getItem(mgKey) || 'null'); } catch (_) { MG = null; }
    const mgApply = (h) => (MG ? EP.setPageMargin(h, MG) : h);
    const fit = () => { const W = fr.clientWidth - 48, f = W / (pg.w * pxmm); zoom = Math.max(0.4, Math.min(2.5, Math.round((pg.w > pg.h ? f : Math.min(1, f)) * 100) / 100)); const d = doc(); if (d && d.body) d.body.style.zoom = zoom; };
    const load = (html, lo) => { flat = !!(lo && lo.flat); lastLo = lo; raw0 = String(html); html = mgApply(raw0); raw = String(html); pg = pageOf(html); if (!fitted) { fitted = true; fit(); } else fit(); fr.onload = decorate; fr.srcdoc = String(html).replace(/<script>\s*window\.onload[\s\S]*?<\/script>/i, ''); };
    const fname = () => o.fileName ? (typeof o.fileName === 'function' ? o.fileName() : o.fileName) : (o.title || 'Dokumen');
    const api = { el, set: load, html: () => raw, doc, frame: () => fr, fileName: fname, sub: (t) => { $('#dv-sub').textContent = t; }, close: () => { el.remove(); document.removeEventListener('keydown', esc2); window.removeEventListener('resize', onRs); } };
    el._close = api.close;
    const esc2 = (e) => { if (e.key === 'Escape') api.close(); };
    document.addEventListener('keydown', esc2);
    $('#dv-x').onclick = api.close;
    $('#dv-prt').onclick = () => { const t0 = document.title, n = fname(); try { const d = doc(); if (d) d.title = n; document.title = n; win().focus(); win().print(); } catch (e) { EP.toast('Tidak dapat mencetak: ' + e.message, true); } setTimeout(() => { document.title = t0; }, 1500); };
    // tombol unduh: PDF (lewat dialog cetak → Simpan sebagai PDF) dan Excel
    const dm = $('#dv-dm'), dlClose = (e) => { if (!e || !e.target.closest('.dv-dl')) { dm.classList.add('hidden'); document.removeEventListener('mousedown', dlClose); } };
    $('#dv-dlb').onclick = () => { const op = dm.classList.toggle('hidden'); if (!op) document.addEventListener('mousedown', dlClose); };
    dm.onclick = (e) => {
      const b = e.target.closest('[data-dl]'); if (!b) return; dlClose();
      if (b.dataset.dl === 'xls') return o.onXls(doc(), raw, fname(), mgApply);
      pdfDl();
    };
    // unduh PDF langsung, berupa teks & garis vektor (setara "Simpan sebagai PDF" dari menu cetak):
    // setiap lembar pratinjau (.pg) digambar ulang dari tata letak pratinjau — posisi, huruf, garis, warna, gambar
    const loadJs = (w, src, test) => new Promise((ok, no) => { if (test(w)) return ok(); const sc = w.document.createElement('script'); sc.src = src; sc.onload = () => ok(); sc.onerror = () => no(new Error('Gagal memuat ' + src)); w.document.head.appendChild(sc); });
    const rgb = (c) => { const m = String(c || '').match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); if (!m || (m[4] != null && +m[4] < 0.05)) return null; return [+m[1], +m[2], +m[3]]; };
    const SKIP = '.ck-cr,.ck-ttd-tb,.ttd-tb,.cr-h,.dv-skip,script,style';
    const drawPage = async (pdf, P, w) => {
      const pr = P.getBoundingClientRect(), k = pg.w / pr.width, X = (x) => (x - pr.left) * k, Y = (y) => (y - pr.top) * k;
      const all = [P, ...P.querySelectorAll('*')].filter((e) => !e.closest(SKIP));
      const vis = new Map(); all.forEach((e) => { const cs = w.getComputedStyle(e); vis.set(e, cs); });
      // 1. latar
      all.forEach((e) => { if (e === P) return; const cs = vis.get(e); if (cs.display === 'none' || cs.visibility === 'hidden') return; const c = rgb(cs.backgroundColor); if (!c || (c[0] > 250 && c[1] > 250 && c[2] > 250)) return; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; pdf.setFillColor(c[0], c[1], c[2]); pdf.rect(X(r.left), Y(r.top), r.width * k, r.height * k, 'F'); });
      // 2. gambar
      for (const im of all.filter((e) => e.tagName === 'IMG')) { try { const r = im.getBoundingClientRect(); if (!r.width) continue; const cv = w.document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0); pdf.addImage(cv.toDataURL('image/png'), 'PNG', X(r.left), Y(r.top), r.width * k, r.height * k, undefined, 'FAST'); } catch (_) { /* gambar lintas domain dilewati */ } }
      // 3. garis (semua garis tabel dibuat paling halus)
      const LW = 0.1;
      all.forEach((e) => {
        const cs = vis.get(e); if (cs.display === 'none' || cs.visibility === 'hidden') return; const r = e.getBoundingClientRect(); if (!r.width && !r.height) return;
        [['top', r.left, r.top, r.right, r.top], ['bottom', r.left, r.bottom, r.right, r.bottom], ['left', r.left, r.top, r.left, r.bottom], ['right', r.right, r.top, r.right, r.bottom]].forEach(([sd, x1, y1, x2, y2]) => {
          const st = cs[`border-${sd}-style`], bw = parseFloat(cs[`border-${sd}-width`]) || 0; if (st === 'none' || st === 'hidden' || bw <= 0) return;
          const c = rgb(cs[`border-${sd}-color`]) || [0, 0, 0]; pdf.setDrawColor(c[0], c[1], c[2]); pdf.setLineWidth(st === 'double' ? LW * 2 : LW);
          pdf.setLineDashPattern(st === 'dashed' ? [0.9, 0.6] : st === 'dotted' ? [0.2, 0.5] : [], 0);
          pdf.line(X(x1), Y(y1), X(x2), Y(y2));
        });
      });
      pdf.setLineDashPattern([], 0);
      // 4. teks: per kata, digabung per baris tampilan
      const tw = w.document.createTreeWalker(P, w.NodeFilter.SHOW_TEXT), rg = w.document.createRange();
      let n; const runs = [];
      while ((n = tw.nextNode())) {
        const el = n.parentElement; if (!el || el.closest(SKIP)) continue; const cs = vis.get(el) || w.getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const t = n.textContent; if (!t.trim()) continue;
        const re = /\S+/g; let m;
        while ((m = re.exec(t))) {
          rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length); const rs = [...rg.getClientRects()].filter((x) => x.width > 0); if (!rs.length) continue;
          // kata yang terpecah ke beberapa baris: tiap potongan dicari per huruf
          if (rs.length > 1) { let s0 = m.index; for (let i = m.index + 1; i <= m.index + m[0].length; i++) { rg.setStart(n, s0); rg.setEnd(n, i); const q = [...rg.getClientRects()].filter((x) => x.width > 0); if (q.length > 1 || i === m.index + m[0].length) { const end = q.length > 1 ? i - 1 : i; rg.setEnd(n, end); const rr = rg.getBoundingClientRect(); runs.push({ el, cs, t: t.slice(s0, end), l: rr.left, r: rr.right, top: rr.top, b: rr.bottom }); s0 = end; } } continue; }
          runs.push({ el, cs, t: m[0], l: rs[0].left, r: rs[0].right, top: rs[0].top, b: rs[0].bottom });
        }
      }
      const lines = []; runs.forEach((x) => { const L = lines[lines.length - 1]; if (L && L.el === x.el && Math.abs(L.top - x.top) < 1.5 && x.l >= L.r - 1 && x.l - L.r < parseFloat(x.cs.fontSize) * 1.2) { L.t += ' ' + x.t; L.r = x.r; L.b = Math.max(L.b, x.b); } else lines.push(Object.assign({}, x)); });
      lines.forEach((L) => {
        const cs = L.cs, px = parseFloat(cs.fontSize) || 12, bold = +cs.fontWeight >= 600 || cs.fontWeight === 'bold';
        const ital = cs.fontStyle === 'italic';
        pdf.setFont('helvetica', bold ? (ital ? 'bolditalic' : 'bold') : (ital ? 'italic' : 'normal'));
        const pt = px * k * 72 / 25.4; pdf.setFontSize(pt);
        const c = rgb(cs.color) || [0, 0, 0]; pdf.setTextColor(c[0], c[1], c[2]);
        const txt = L.t.replace(/[−]/g, '-').replace(/[ ]/g, ' ');
        const target = (L.r - L.l) * k, nat = pdf.getTextWidth(txt) || 1, hs = Math.max(0.55, Math.min(1.25, target / nat));
        const h = L.b - L.top, base = L.top + h / 2 + px * 0.34;
        pdf.text(txt, X(L.l), Y(base), { horizontalScale: hs, baseline: 'alphabetic' });
        if (/underline/.test(cs.textDecorationLine || '') || (L.el.closest('u'))) { pdf.setLineWidth(px * k * 0.06); pdf.setDrawColor(c[0], c[1], c[2]); pdf.line(X(L.l), Y(base) + px * k * 0.12, X(L.r), Y(base) + px * k * 0.12); }
      });
    };
    let busy = false;
    const pdfDl = async () => {
      if (busy) return; busy = true; const d = doc(), w = win(); if (!d || !d.body) { busy = false; return; }
      EP.toast('Menyiapkan PDF…');
      const z0 = d.body.style.zoom;
      try {
        await loadJs(window, 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', (x) => x.jspdf);
        d.body.style.zoom = 1; await new Promise((r) => setTimeout(r, 80)); if (d.fonts && d.fonts.ready) await d.fonts.ready;
        const P = [...d.querySelectorAll('.pg')], list = P.length ? P : [d.body], land = pg.w > pg.h, fmt = [Math.min(pg.w, pg.h), Math.max(pg.w, pg.h)];
        const pdf = new window.jspdf.jsPDF({ orientation: land ? 'l' : 'p', unit: 'mm', format: fmt, compress: true });
        for (let i = 0; i < list.length; i++) { if (i) pdf.addPage(fmt, land ? 'l' : 'p'); await drawPage(pdf, list[i], w); }
        pdf.setProperties({ title: String(fname()), creator: 'e-planner' });
        pdf.save(String(fname()).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf');
        EP.toast('PDF diunduh');
      } catch (e) { console.error(e); EP.toast('PDF gagal dibuat: ' + e.message, true); }
      finally { d.body.style.zoom = z0; busy = false; upd(); }
    };
    const z = (f) => { zoom = Math.min(2.5, Math.max(0.4, Math.round(zoom * f * 100) / 100)); const d = doc(); if (d && d.body) d.body.style.zoom = zoom; upd(); };
    // perbesar/perkecil: Ctrl + roda tetikus atau Ctrl +/- ; ukuran awal mengikuti lebar layar
    const keyZ = (e) => { if (!(e.ctrlKey || e.metaKey)) return; if (e.key === '+' || e.key === '=') { e.preventDefault(); z(1.15); } else if (e.key === '-') { e.preventDefault(); z(1 / 1.15); } else if (e.key === '0') { e.preventDefault(); fit(); upd(); } };
    el.addEventListener('keydown', keyZ);
    const onRs = () => { fit(); upd(); }; window.addEventListener('resize', onRs);
    $('#dv-fnd').onclick = () => { const b = $('#dv-fb'); b.classList.toggle('hidden'); if (!b.classList.contains('hidden')) $('#dv-fq').focus(); };
    const find = () => { const t = $('#dv-fq').value; if (t && win().find && !win().find(t, false, false, true)) EP.toast('Teks tidak ditemukan.'); };
    $('#dv-fn').onclick = find; $('#dv-fq').addEventListener('keydown', (e) => { if (e.key === 'Enter') find(); });
    const mgp = $('#dv-mgp'), mgClose = (e) => { if (!e || !e.target.closest('.dv-mg')) { mgp.classList.add('hidden'); document.removeEventListener('mousedown', mgClose); } };
    const mgFill = () => { const g = MG || (() => { const p = pageOf(raw0 || raw); return { t: p.mt, r: p.mr, b: p.mb, l: p.ml }; })(); mgp.querySelectorAll('[data-mg]').forEach((x) => { x.value = Math.round((+g[x.dataset.mg] || 0) * 10) / 10; }); $('#dv-mgb').textContent = MG ? `Margin ${MG.t}·${MG.r}·${MG.b}·${MG.l}` : 'Margin'; };
    $('#dv-mgb').onclick = () => { const op = mgp.classList.toggle('hidden'); if (!op) { mgFill(); document.addEventListener('mousedown', mgClose); } };
    $('#dv-mga').onclick = () => { const g = {}; mgp.querySelectorAll('[data-mg]').forEach((x) => { g[x.dataset.mg] = Math.max(0, Math.min(60, parseFloat(x.value) || 0)); }); MG = g; try { localStorage.setItem(mgKey, JSON.stringify(g)); } catch (_) {} mgClose(); load(raw0, lastLo); mgFill(); EP.toast('Margin diterapkan'); };
    $('#dv-mgr').onclick = () => { MG = null; try { localStorage.removeItem(mgKey); } catch (_) {} mgClose(); load(raw0, lastLo); mgFill(); };
    api.margin = () => MG; api.mg = mgApply;
    if (o.render) load(o.render());
    if (o.onMount) o.onMount(api);
    mgFill();
    return api;
  };
})();
