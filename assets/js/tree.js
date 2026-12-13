/* e-planner — Pohon Kinerja (cascading atas → bawah, SVG + d3-zoom) */
(function () {
  'use strict';
  const EP = window.EP;
  const FONT = '"SF Pro Display","SF Pro Text",-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Arial,sans-serif';
  const W = 280, PAD = 12, HGAP = 22, VGAP = 64, INDENT = 26, STACKGAP = 32, SINDENT = W / 2 + 26; // sub kegiatan bertumpuk bergeser ke kanan tengah induk agar garis tetap dari tengah kartu
  const T = {
    st: { collapsed: new Set(), showInd: true, showPagu: true, showPj: true, showRA: false, hideZero: false, stack: true, depth: 10, rootId: '', q: '', initDone: false },
    zoom: null, svg: null, layer: null, last: null
  };
  EP.tree = T;

  // ikon panah & gaya layar penuh dipasang di sini (tanpa mengubah core.js / app.css)
  const arrow = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ARROW_R = arrow('<path d="M5 12h14M13 6l6 6-6 6"/>'), ARROW_D = arrow('<path d="M12 5v14M6 13l6 6 6-6"/>');
  T.ARROW_R = ARROW_R; T.ARROW_D = ARROW_D;
  if (!document.getElementById('tree-extra-css')) {
    const st = document.createElement('style');
    st.id = 'tree-extra-css';
    st.textContent = 'body.tree-full .toolbar{gap:6px;margin-bottom:8px}' +
      'body.tree-full .toolbar .input,body.tree-full .toolbar .btn,body.tree-full .toolbar .check{font-size:11.5px}' +
      'body.tree-full .toolbar .input{padding:4px 8px;border-radius:7px}' +
      'body.tree-full .toolbar .btn{padding:4px 9px}' +
      'body.tree-full .search .input{padding-left:26px;width:190px}' +
      'body.tree-full .search svg{left:8px;width:12px}' +
      'body.tree-full .toolbar select.input{max-width:220px!important}' +
      'body.tree-full .check input{width:12px;height:12px}';
    document.head.appendChild(st);
  }

  /* ---------- pengukuran teks ---------- */
  const ctx = document.createElement('canvas').getContext('2d');
  function wrap(text, size, weight, maxW, maxLines) {
    ctx.font = `${weight || 400} ${size}px ${FONT}`;
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW) cur = t;
      else {
        if (cur) lines.push(cur);
        cur = w;
        while (ctx.measureText(cur).width > maxW && cur.length > 4) { // kata sangat panjang
          let k = cur.length; while (k > 1 && ctx.measureText(cur.slice(0, k)).width > maxW) k--;
          lines.push(cur.slice(0, k)); cur = cur.slice(k);
        }
      }
    }
    if (cur) lines.push(cur);
    if (maxLines && lines.length > maxLines) {
      const cut = lines.slice(0, maxLines);
      let last = cut[maxLines - 1];
      while (ctx.measureText(last + '…').width > maxW && last.length) last = last.slice(0, -1);
      cut[maxLines - 1] = last + '…';
      return cut;
    }
    return lines;
  }

  /* ---------- isi kartu ---------- */
  function cardRows(n) {
    const y = EP.state.year, inner = W - PAD * 2 - 6, rows = [];
    const push = (lines, size, weight, color, lh, italic) => lines.forEach((l) => rows.push({ t: l, size, weight, color, lh, italic }));
    if (n.kode) { push(wrap(n.kode, 12, 700, inner), 12, 700, EP.LEVEL_COLOR[n.level], 16); rows.push({ gap: 2 }); }
    push(wrap(EP.title(n), 13.5, 650, inner), 13.5, 650, '#0F172A', 18);
    if (EP.hasNomenklatur(n.level) && n.nomenklatur && n.kinerja) {
      rows.push({ gap: 3 });
      push(wrap(n.kinerja, 12, 400, inner), 12, 400, '#475569', 16, true);
    }
    if (T.st.showInd && n.inds.length) {
      rows.push({ gap: 6, line: true });
      n.inds.forEach((i) => {
        const tgt = i.targets && i.targets[y];
        const tail = (tgt != null && String(tgt).trim() !== '') ? ` → ${tgt}${i.satuan ? ' ' + i.satuan : ''}` : ' → (target kosong)';
        push(wrap('▸ ' + i.nama + tail, 11.5, 400, inner), 11.5, 400, '#1E293B', 15);
      });
    }
    if (T.st.showPagu && ['program', 'kegiatan', 'subkegiatan', 'sasaran', 'tujuan'].includes(n.level)) {
      const p = n.paguTotal[y] || 0;
      rows.push({ gap: 5 });
      rows.push({ t: `Pagu ${y}: ${EP.rp(p)}`, size: 11.5, weight: 700, color: p ? '#0050BC' : '#B45309', lh: 15 });
    }
    // rencana aksi: volume & satuan dari Master Rencana Aksi
    if (n.level === 'rencana_aksi' && (n.volume != null || n.satuan)) {
      rows.push({ gap: 3 });
      push(wrap(`Volume: ${n.volume != null ? Number(n.volume).toLocaleString('id-ID') : '-'} ${n.satuan || ''}`.trim(), 11, 600, inner), 11, 600, '#4D7C0F', 14);
    }
    // penanggung jawab: dari Master Rencana Aksi (per sub kegiatan, tahun terpilih) bila sudah dipilih
    // jabatan + nama pejabat (nama dari menu Pegawai)
    const pegM = EP.raPJPeg && ['subkegiatan', 'rencana_aksi'].includes(n.level) ? EP.raPJPeg(n.level === 'subkegiatan' ? n : n.parent, y) : null;
    const PEG = (EP.state.pegawai || []).filter((p) => p.aktif !== false && p.nama);
    const norm = (t) => String(t || '').toLowerCase().replace(/^plt\.?\s*/, '').replace(/\s+/g, ' ').trim();
    const pjList = pegM ? [{ j: pegM.jabatan || '', nm: pegM.nama || '' }]
      : String(n.pj || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((j) => { const p = PEG.find((q) => norm(q.jabatan) === norm(j)); return { j, nm: p ? p.nama : '' }; });
    if (T.st.showPj && pjList.length) {
      rows.push({ gap: 3 });
      pjList.forEach((x) => { if (x.nm) push(wrap(x.nm, 11, 700, inner), 11, 700, '#334155', 14); else if (x.j) push(wrap(x.j, 11, 400, inner), 11, 400, '#64748B', 14); }); // hanya nama; jabatan bila nama belum dikenali
    }
    let h = PAD + 18 + 4;
    rows.forEach((r) => (h += r.gap != null ? r.gap : r.lh));
    // ruang ekstra agar lingkaran jumlah turunan (menggantung di tepi bawah) tidak menutupi teks
    return { rows, h: h + PAD + (n.children.length ? 14 : 0) };
  }

  /* ---------- hierarki terlihat ---------- */
  // program/kegiatan/sub kegiatan dengan pagu Rp 0 pada tahun terpilih disembunyikan (beserta turunannya) bila opsinya dicentang
  const zeroPagu = (n) => T.st.hideZero && ['program', 'kegiatan', 'subkegiatan'].includes(n.level) && !((+(n.paguTotal || {})[EP.state.year] || 0) > 0);
  function visibleRoots() {
    let roots = EP.model.roots;
    if (T.st.rootId) { const r = EP.model.byId.get(+T.st.rootId); roots = r ? [r] : roots; }
    const maxLv = T.st.depth;
    const mk = (n) => {
      const lvIdx = EP.LEVELS.indexOf(n.level);
      // rencana aksi: tersembunyi, dibuka per sub kegiatan (klik lingkaran di bawah kartu) atau semua lewat centang "Rencana Aksi"
      const raHide = n.level === 'subkegiatan' && !T.st.showRA && !(T.st.raOpen && T.st.raOpen.has(n.id));
      const kids = (!T.st.collapsed.has(n.id) && lvIdx < maxLv && !raHide) ? n.children.filter((c) => EP.LEVELS.indexOf(c.level) <= maxLv && !zeroPagu(c) && (c.level !== 'rencana_aksi' || !EP.raOn || EP.raOn(c, 'cascading'))) : [];
      if (n.level === 'subkegiatan') kids.sort((a, b) => (a.level === 'rencana_aksi' && b.level === 'rencana_aksi' ? (a.urutan || 0) - (b.urutan || 0) || a.id - b.id : 0));
      return { n, kids: kids.map(mk), hidden: n.children.length - kids.length };
    };
    return roots.map(mk);
  }

  // Tata letak ATAS → BAWAH (bagan organisasi). Turunan yang semuanya daun (mis. sub kegiatan)
  // dapat ditumpuk vertikal di bawah induknya agar pohon tidak terlalu melebar.
  function layout(vroots) {
    const all = [], rowH = [];
    const prep = (v, depth) => {
      const c = cardRows(v.n);
      v.depth = depth; v.h = c.h; v.rows = c.rows;
      // rencana aksi selalu bertumpuk ke bawah; sub kegiatan bertumpuk hanya jika opsinya dicentang.
      // satu anak: lurus tengah ke tengah, tidak perlu bertumpuk
      v.stack = v.kids.length > 1 && v.kids.every((k) => !k.kids.length) &&
        (v.kids.some((k) => k.n.level === 'rencana_aksi') || (T.st.stack && v.kids.some((k) => k.n.level === 'subkegiatan')));
      all.push(v);
      if (!v.inStack) rowH[depth] = Math.max(rowH[depth] || 0, v.h);
      v.kids.forEach((k) => { k.inStack = v.stack; prep(k, depth + 1); });
    };
    vroots.forEach((r) => prep(r, 0));
    const rowY = []; let acc = 0;
    for (let d = 0; d <= EP.LEVELS.length; d++) { rowY[d] = acc; acc += (rowH[d] || 0) + VGAP; }
    const place = (v, xStart) => {
      if (!v.inStack) v.y = rowY[v.depth];
      if (v.stack) {
        v.x = xStart;
        let y = rowY[v.depth + 1];
        v.kids.forEach((k) => { k.x = xStart + SINDENT; k.y = y; y += k.h + STACKGAP; });
        return xStart + SINDENT + W + HGAP;
      }
      if (!v.kids.length) { v.x = xStart; return xStart + W + HGAP; }
      let x = xStart;
      v.kids.forEach((k) => (x = place(k, x)));
      const first = v.kids[0], last = v.kids[v.kids.length - 1];
      const lastW = last.stack ? W + SINDENT : W;
      v.x = (first.x + last.x + lastW) / 2 - W / 2;
      if (v.x < xStart) v.x = xStart;
      return Math.max(x, v.x + W + HGAP);
    };
    let x = 0;
    vroots.forEach((r) => (x = place(r, x) + 30));
    T.rowY = rowY;
    return all;
  }

  /* ---------- render ---------- */
  function render(fit) {
    const host = EP.$('#tree-host');
    if (!host) return;
    host.style.height = Math.max(460, window.innerHeight - host.getBoundingClientRect().top - window.scrollY - 24) + 'px';
    const vroots = visibleRoots(), nodes = layout(vroots);
    T.last = nodes;
    const svg = d3.select(host).selectAll('svg.tree-svg').data([0]).join('svg').attr('class', 'tree-svg').attr('role', 'img').attr('aria-label', 'Pohon kinerja');
    T.svg = svg;
    let layer = svg.select('g.layer');
    if (layer.empty()) {
      layer = svg.append('g').attr('class', 'layer');
      T.zoom = d3.zoom().scaleExtent([0.03, 2.5]).on('zoom', (e) => layer.attr('transform', e.transform));
      svg.call(T.zoom).on('dblclick.zoom', null);
    }
    T.layer = layer;
    layer.selectAll('*').remove();
    layer.attr('font-family', FONT);

    // garis
    const links = [];
    nodes.forEach((v) => v.kids.forEach((k) => links.push([v, k])));
    layer.append('g').attr('fill', 'none').selectAll('path').data(links).join('path')
      .attr('d', ([a, b]) => {
        if (b.inStack) { // garis siku dari sisi kiri induk ke tumpukan anak
          const x0 = a.x + W / 2, y0 = a.y + a.h, cy = b.y + 22;
          return `M${x0},${y0} V${cy} H${b.x}`;
        }
        const x1 = a.x + W / 2, y1 = a.y + a.h, x2 = b.x + W / 2, y2 = b.y, ym = T.rowY[b.depth] - VGAP / 2;
        const r = Math.min(10, Math.abs(x2 - x1) / 2);
        if (r < 1) return `M${x1},${y1} V${y2}`;
        const sx = x2 > x1 ? 1 : -1;
        return `M${x1},${y1} V${ym - r} Q${x1},${ym} ${x1 + sx * r},${ym} H${x2 - sx * r} Q${x2},${ym} ${x2},${ym + r} V${y2}`;
      })
      .attr('stroke', ([, b]) => EP.LEVEL_COLOR[b.n.level]).attr('stroke-opacity', 0.45).attr('stroke-width', 2);

    const q = T.st.q.trim().toLowerCase();
    const match = (n) => q && [n.kode, n.nomenklatur, n.kinerja, n.pj, ...n.inds.map((i) => i.nama)].some((s) => s && String(s).toLowerCase().includes(q));

    const g = layer.append('g').selectAll('g.node').data(nodes, (v) => v.n.id).join('g')
      .attr('class', 'node').attr('transform', (v) => `translate(${v.x},${v.y})`).style('cursor', 'pointer');

    g.each(function (v) {
      const s = d3.select(this), n = v.n, col = EP.LEVEL_COLOR[n.level], hit = match(n);
      const iss = EP.issuesByNode.get(n.id) || [];
      const crit = iss.filter((i) => i.sev === 'kritis').length, warn = iss.filter((i) => i.sev === 'peringatan').length;
      s.append('rect').attr('x', 2).attr('y', 3).attr('width', W).attr('height', v.h).attr('rx', 12).attr('fill', '#0F172A').attr('opacity', 0.06);
      s.append('rect').attr('width', W).attr('height', v.h).attr('rx', 12).attr('fill', '#fff')
        .attr('stroke', hit ? '#006EFF' : '#E2E8F0').attr('stroke-width', hit ? 3 : 1);
      s.append('path').attr('d', `M12,0 H${W - 12} Q${W},0 ${W},12 V14 H0 V12 Q0,0 12,0 Z`).attr('fill', col);
      s.append('rect').attr('x', 0).attr('y', 14).attr('width', W).attr('height', 14).attr('fill', col);
      s.append('text').attr('x', W / 2).attr('text-anchor', 'middle').attr('y', 18.5).attr('fill', '#fff').attr('font-size', 10.5).attr('font-weight', 700).attr('letter-spacing', 0.6)
        .text(EP.LEVEL_LABEL[n.level].toUpperCase() + (n.level === 'rencana_aksi' ? '  ·  ' + n.urutan : ''));
      if (crit || warn) {
        const bx = W - 14;
        s.append('circle').attr('cx', bx).attr('cy', 14).attr('r', 8).attr('fill', crit ? '#DC2626' : '#F59E0B').attr('stroke', '#fff').attr('stroke-width', 1.5);
        s.append('text').attr('x', bx).attr('y', 17.5).attr('text-anchor', 'middle').attr('font-size', 10).attr('font-weight', 700).attr('fill', '#fff').text(crit + warn);
        s.append('title').text(iss.filter((i) => i.sev !== 'saran').map((i) => '• ' + EP.RULES[i.rule].nama + (i.detail ? ': ' + i.detail : '')).join('\n'));
      }
      let y = 28 + PAD - 2;
      v.rows.forEach((r) => {
        if (r.gap != null) {
          if (r.line) s.append('line').attr('x1', PAD).attr('x2', W - PAD).attr('y1', y + r.gap / 2).attr('y2', y + r.gap / 2).attr('stroke', '#EEF2F6');
          y += r.gap; return;
        }
        y += r.lh;
        s.append('text').attr('x', W / 2).attr('text-anchor', 'middle').attr('y', y - 4).attr('font-size', r.size).attr('font-weight', r.weight)
          .attr('fill', r.color).attr('font-style', r.italic ? 'italic' : null).text(r.t);
      });
      s.on('click', (e) => { e.stopPropagation(); openDrawer(n); });

      const isSub = n.level === 'subkegiatan', raVis = isSub ? n.children.filter((c) => c.level === 'rencana_aksi' && (!EP.raOn || EP.raOn(c, 'cascading'))).length : 0;
      if ((isSub ? raVis : n.children.length) && EP.LEVELS.indexOf(n.level) < T.st.depth) {
        const closed = isSub ? (T.st.showRA ? T.st.collapsed.has(n.id) : !(T.st.raOpen && T.st.raOpen.has(n.id))) : T.st.collapsed.has(n.id);
        const cnt = isSub ? raVis : n.children.length;
        const tg = s.append('g').attr('transform', `translate(${W / 2},${v.h})`).style('cursor', 'pointer');
        tg.append('circle').attr('r', 11).attr('fill', closed ? col : '#fff').attr('stroke', col).attr('stroke-width', 2);
        tg.append('text').attr('text-anchor', 'middle').attr('y', 4).attr('font-size', closed ? 10 : 13).attr('font-weight', 700)
          .attr('fill', closed ? '#fff' : col).text(closed ? cnt : '−');
        tg.append('title').text(closed ? (isSub ? `Tampilkan ${cnt} rencana aksi` : `Buka ${cnt} turunan`) : (isSub ? 'Sembunyikan rencana aksi' : 'Ciutkan'));
        tg.on('click', (e) => {
          e.stopPropagation();
          if (isSub && !T.st.showRA) { T.st.raOpen = T.st.raOpen || new Set(); closed ? T.st.raOpen.add(n.id) : T.st.raOpen.delete(n.id); }
          else closed ? T.st.collapsed.delete(n.id) : T.st.collapsed.add(n.id);
          render(false);
        });
      }
    });

    EP.$('#tree-empty') && EP.$('#tree-empty').classList.toggle('hidden', nodes.length > 0);
    if (fit) T.fit();
  }
  const closedNow = (n) => T.st.collapsed.has(n.id);
  T.render = render;

  T.bounds = function () {
    const ns = T.last || [];
    if (!ns.length) return { x: 0, y: 0, w: 100, h: 100 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    ns.forEach((v) => { x0 = Math.min(x0, v.x); y0 = Math.min(y0, v.y); x1 = Math.max(x1, v.x + W + 4); y1 = Math.max(y1, v.y + v.h + 14); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  T.fit = function () {
    if (!T.svg) return;
    const el = T.svg.node(), b = T.bounds(), vw = el.clientWidth || 800, vh = el.clientHeight || 600;
    const k = Math.min(1, Math.max(0.03, Math.min((vw - 40) / b.w, (vh - 60) / b.h))); // seluruh pohon selalu tampak
    const tx = (vw - b.w * k) / 2 - b.x * k, ty = Math.max(16, (vh - b.h * k) / 2) - b.y * k;
    T.svg.transition().duration(350).call(T.zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(k));
  };
  T.focusNode = function (id) {
    const v = (T.last || []).find((x) => x.n.id === id);
    if (!v || !T.svg) return;
    const el = T.svg.node(), k = 0.9;
    T.svg.transition().duration(400).call(T.zoom.transform, d3.zoomIdentity.translate(el.clientWidth / 2 - (v.x + W / 2) * k, el.clientHeight / 2 - (v.y + v.h / 2) * k).scale(k));
  };
  T.expandAll = () => { T.st.collapsed.clear(); render(true); };
  T.collapseTo = (lv) => {
    T.st.collapsed.clear();
    const li = EP.LEVELS.indexOf(lv);
    EP.flat((n) => EP.LEVELS.indexOf(n.level) >= li && n.children.length).forEach((n) => T.st.collapsed.add(n.id));
    render(true);
  };
  T.search = function (q) {
    T.st.q = q;
    const ql = q.trim().toLowerCase();
    let first = null;
    if (ql) {
      EP.flat().forEach((n) => {
        const hit = [n.kode, n.nomenklatur, n.kinerja, n.pj, ...n.inds.map((i) => i.nama)].some((s) => s && String(s).toLowerCase().includes(ql));
        if (hit) { first = first || n; let p = n.parent; while (p) { T.st.collapsed.delete(p.id); p = p.parent; } }
      });
    }
    render(false);
    if (first) T.focusNode(first.id);
    return first;
  };

  /* ---------- ekspor ---------- */
  T.svgString = function () {
    const b = T.bounds(), pad = 28, head = 56;
    const s = EP.state.settings;
    const clone = T.layer.node().cloneNode(true);
    clone.removeAttribute('transform');
    clone.querySelectorAll('.act').forEach((a) => a.remove());
    clone.setAttribute('transform', `translate(${pad - b.x},${pad + head - b.y})`);
    const w = Math.ceil(b.w + pad * 2), h = Math.ceil(b.h + pad * 2 + head);
    const title = `Pohon Kinerja — ${s.nama_instansi || ''}`;
    const sub = `${s.dokumen || ''} · Tahun ${EP.state.year} · dicetak ${new Date().toLocaleString('id-ID')}`;
    return {
      w, h,
      str: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family='${FONT}'>` +
        `<rect width="100%" height="100%" fill="#ffffff"/>` +
        `<text x="${pad}" y="${pad + 18}" font-size="20" font-weight="700" fill="#0F172A">${EP.esc(title)}</text>` +
        `<text x="${pad}" y="${pad + 40}" font-size="12.5" fill="#64748B">${EP.esc(sub)}</text>` +
        new XMLSerializer().serializeToString(clone).replace(/<title>[\s\S]*?<\/title>/g, '') + `</svg>`
    };
  };
  T.exportSVG = function () {
    const { str } = T.svgString();
    EP.download(`pohon-kinerja_${EP.state.year}_${EP.stamp()}.svg`, str, 'image/svg+xml');
  };
  T.toPNG = function (maxSide) {
    return new Promise((resolve, reject) => {
      const { str, w, h } = T.svgString();
      let scale = 2;
      const lim = maxSide || 14000;
      if (Math.max(w, h) * scale > lim) scale = lim / Math.max(w, h);
      const img = new Image();
      const url = URL.createObjectURL(new Blob([str], { type: 'image/svg+xml;charset=utf-8' }));
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = Math.round(w * scale); c.height = Math.round(h * scale);
        const cx = c.getContext('2d');
        cx.scale(scale, scale); cx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal membuat gambar (ukuran terlalu besar?)'))), 'image/png');
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gagal merender gambar.')); };
      img.src = url;
    });
  };
  T.exportPNG = async function () {
    try { EP.download(`pohon-kinerja_${EP.state.year}_${EP.stamp()}.png`, await T.toPNG()); }
    catch (e) { EP.toast(e.message, true); }
  };
  T.print = async function () {
    try {
      const blob = await T.toPNG(9000);
      const url = URL.createObjectURL(blob);
      const pa = EP.$('#print-area');
      pa.innerHTML = `<img src="${url}" alt="Pohon kinerja">`;
      const img = pa.querySelector('img');
      img.onload = () => { window.print(); setTimeout(() => { URL.revokeObjectURL(url); pa.innerHTML = ''; }, 1500); };
    } catch (e) { EP.toast(e.message, true); }
  };

  // setelah simpan: buka cabang induk yang sedang diciutkan
  T.afterSave = (par) => ({ onSaved: () => { if (par) { T.st.collapsed.delete(par.id); let p = par.parent; while (p) { T.st.collapsed.delete(p.id); p = p.parent; } } } });

  /* ---------- drawer detail ---------- */
  function openDrawer(n) {
    const d = EP.$('#drawer'), years = EP.years(), y = EP.state.year;
    const iss = EP.issuesByNode.get(n.id) || [];
    d.innerHTML = `
      <div class="drawer-h">
        <div style="flex:1;min-width:0">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">${EP.lvBadge(n.level)}${n.kode ? `<span class="tag mono">${EP.esc(n.kode)}</span>` : ''}</div>
          <h3 style="font-size:16px;line-height:1.35">${EP.esc(EP.title(n))}</h3>
        </div>
        <button class="icon-btn" data-dclose aria-label="Tutup">${EP.icon('x')}</button>
      </div>
      <div class="drawer-b">
        <dl class="kv">
          ${EP.hasNomenklatur(n.level) ? `<dt>Kinerja</dt><dd>${EP.esc(n.kinerja)}</dd>` : ''}
          <dt>Penanggung jawab</dt><dd>${EP.esc(n.pj || '–').replace(/\n/g, '<br>')}</dd>
          <dt>Jumlah turunan</dt><dd>${n.children.length}</dd>
          ${n.catatan ? `<dt>Catatan</dt><dd>${EP.esc(n.catatan)}</dd>` : ''}
        </dl>
        <div class="sec-title">Indikator &amp; target</div>
        ${n.inds.length ? `<div class="tbl-wrap" style="margin-bottom:14px"><table class="tbl"><thead><tr><th>Indikator</th><th>Satuan</th><th class="num">Base</th>${years.map((yy) => `<th class="num" style="${yy === y ? 'color:#006EFF' : ''}">${yy}</th>`).join('')}</tr></thead><tbody>
          ${n.inds.map((i) => `<tr><td>${EP.esc(i.nama)}${i.jenis ? `<br><span class="tag">${EP.JENIS[i.jenis]}</span>` : ''}</td><td>${EP.esc(i.satuan || '–')}</td><td class="num">${EP.esc(i.baseline || '–')}</td>${years.map((yy) => `<td class="num" style="${yy === y ? 'font-weight:700' : ''}">${EP.esc((i.targets && i.targets[yy]) || '–')}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">Belum ada indikator.</p>'}
        ${!EP.noPagu(n.level) ? `<div class="sec-title">Pagu ${n.level === 'subkegiatan' ? '' : '(akumulasi sub kegiatan)'}</div>
        <div class="tbl-wrap" style="margin-bottom:14px"><table class="tbl"><tbody>${years.map((yy) => `<tr><td style="${yy === y ? 'font-weight:700' : ''}">${yy}</td><td class="num" style="${yy === y ? 'font-weight:700' : ''}">${EP.rp(n.paguTotal[yy])}</td></tr>`).join('')}<tr><td style="font-weight:700;border-top:2px solid var(--line)">Total ${years[0]}–${years[years.length - 1]}</td><td class="num" style="font-weight:700;border-top:2px solid var(--line)">${EP.rp(years.reduce((a, yy) => a + (+n.paguTotal[yy] || 0), 0))}</td></tr></tbody></table></div>` : ''}
        <div class="sec-title">Uji keselarasan</div>
        ${iss.length ? `<ul class="issue-list">${iss.map((i) => `<li><span class="sev ${i.sev}">${EP.SEV_LABEL[i.sev]}</span><span>${EP.esc(EP.RULES[i.rule].nama)}${i.detail ? `<br><span class="muted">${EP.esc(i.detail)}</span>` : ''}</span></li>`).join('')}</ul>` : '<p class="muted">Tidak ada catatan untuk tahun ' + y + '.</p>'}
      </div>
      <div class="drawer-f">
        ${EP.canEdit() ? `<button class="btn primary" data-dedit>${EP.icon('edit')} Edit</button>` : ''}
        ${EP.canEdit() && n.level !== 'rencana_aksi' ? `<button class="btn" data-dadd title="Tambah turunan">${EP.icon('plus')} Tambah ${EP.LEVEL_LABEL[EP.LEVELS[EP.LEVELS.indexOf(n.level) + 1]]}</button>` : ''}
        ${EP.canEdit() ? `<button class="btn" data-dright title="Tambah sejajar (ke samping)">${ARROW_R} Tambah ${EP.LEVEL_LABEL[n.level]}</button>` : ''}
        ${EP.canEdit() && n.level !== 'rencana_aksi' ? `<button class="btn" data-ddown title="Tambah turunan (ke bawah)">${ARROW_D} Tambah ${EP.LEVEL_LABEL[EP.LEVELS[EP.LEVELS.indexOf(n.level) + 1]]}</button>` : ''}
        <button class="btn" data-dfocus>${EP.icon('tree')} Fokus cabang ini</button>
      </div>`;
    d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
    const close = () => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); };
    d.querySelector('[data-dclose]').onclick = close;
    const e1 = d.querySelector('[data-dedit]'); if (e1) e1.onclick = () => { close(); EP.views.editNode(n); };
    const e2 = d.querySelector('[data-dadd]'); if (e2) e2.onclick = () => { close(); EP.views.editNode(null, n, T.afterSave(n)); };
    const e4 = d.querySelector('[data-ddown]'); if (e4) e4.onclick = () => { close(); EP.views.editNode(null, n, T.afterSave(n)); };
    const e3 = d.querySelector('[data-dright]'); if (e3) e3.onclick = () => { close(); EP.views.editNode(null, n.parent, T.afterSave(n.parent)); };
    d.querySelector('[data-dfocus]').onclick = () => {
      close();
      if (location.hash !== '#/pohon') { T.st.rootId = String(n.id); location.hash = '#/pohon'; return; }
      T.st.rootId = String(n.id); const sel = EP.$('#tr-root'); if (sel) sel.value = T.st.rootId; render(true);
    };
  }
  EP.openDrawer = openDrawer;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') EP.$('#drawer').classList.remove('open'); });

  /* ---------- layar penuh ---------- */
  T.isFull = () => document.body.classList.contains('tree-full');
  T.setFull = function (on) {
    document.body.classList.toggle('tree-full', on);
    const de = document.documentElement;
    if (on && de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen().catch(() => { });
    if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => { });
    const b = EP.$('#tr-full'); if (b) { b.innerHTML = EP.icon(on ? 'collapse' : 'expand'); b.title = on ? 'Keluar layar penuh (Esc)' : 'Layar penuh'; }
    setTimeout(() => { if (EP.$('#tree-host')) { render(false); T.fit(); } }, 120);
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && T.isFull()) T.setFull(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && T.isFull() && !document.fullscreenElement && !EP.$('.modal-bg')) T.setFull(false); });

  /* ---------- tampilan ---------- */
  EP.views.pohon = function (view) {
    const st = T.st;
    st.depth = EP.LEVELS.indexOf('rencana_aksi'); st.showPagu = true; st.raOpen = st.raOpen || new Set(); // rencana aksi tersembunyi; dibuka per sub kegiatan atau lewat centang
    const roots = EP.flat((n) => !EP.isRenaksi(n.level) && n.children.length);
    if (!st.initDone) { // awal: bertumpuk, semua node (s.d. rencana aksi) terbuka, dipaskan ke layar
      st.collapsed.clear(); st.stack = true; st.showRA = false; st.raOpen = new Set();
      st.initDone = true;
    }
    view.innerHTML = `
      <div class="toolbar" style="flex-wrap:nowrap;white-space:nowrap;overflow-x:auto">
        <div class="search">${EP.icon('search')}<input class="input" id="tr-q" placeholder="Cari kode, program, indikator…" value="${EP.esc(st.q)}" style="width:340px;height:38px"></div>
        <select class="input" id="tr-root" title="Fokus cabang" style="width:340px;max-width:340px;height:38px">
          <option value="">Semua Cabang</option>
          ${roots.map((n) => `<option value="${n.id}" ${String(n.id) === String(st.rootId) ? 'selected' : ''}>${'— '.repeat(n.depth)}${EP.esc(EP.LEVEL_LABEL[n.level] + ': ' + (n.kode ? n.kode + ' ' : '') + EP.title(n).slice(0, 60))}</option>`).join('')}
        </select>
        <label class="check"><input type="checkbox" id="tr-ind" ${st.showInd ? 'checked' : ''}> Indikator</label>
        <label class="check"><input type="checkbox" id="tr-pj" ${st.showPj ? 'checked' : ''}> Pejabat</label>
        <label class="check" title="Tampilkan semua rencana aksi. Tidak dicentang: rencana aksi dibuka per sub kegiatan lewat lingkaran di bawah kartu sub kegiatan"><input type="checkbox" id="tr-ra" ${st.showRA ? 'checked' : ''}> Rencana Aksi</label>
        <label class="check" title="Dicentang: program, kegiatan, dan sub kegiatan berpagu Rp 0 pada tahun terpilih ikut ditampilkan. Tidak dicentang: disembunyikan."><input type="checkbox" id="tr-zero" ${st.hideZero ? '' : 'checked'}> Pagu Rp.0</label>
        <label class="check" title="Sub kegiatan disusun bertumpuk di bawah kegiatan"><input type="checkbox" id="tr-stack" ${st.stack ? 'checked' : ''}> Bertumpuk</label>
        <div class="spacer"></div>
        <button class="btn sm" id="tr-exp" title="Buka semua">${EP.icon('expand')} Buka semua</button>
      </div>
      <div class="card tree-view" id="tree-host">
        <div id="tree-empty" class="hidden" style="position:absolute;inset:0;display:grid;place-items:center;color:var(--muted)">Belum ada data pohon kinerja. Tambahkan di menu Pengisian Cascading.</div>
        <div class="zoom-ctl"><button id="z-in" title="Perbesar">+</button><button id="z-out" title="Perkecil">−</button><button id="z-fit" title="Paskan" style="font-size:12px">⤢</button><button id="tr-full" class="z-full" title="${T.isFull() ? 'Keluar layar penuh (Esc)' : 'Layar penuh'}">${EP.icon(T.isFull() ? 'collapse' : 'expand')}</button><button id="z-col" class="z-full" title="Ciutkan ke program">${EP.icon('collapse')}</button></div>
      </div>`;
    EP.$('#top-actions').innerHTML = `
      <button class="btn sm" id="tr-png">${EP.icon('image')} PNG</button>
      <button class="btn sm" id="tr-svg">${EP.icon('download')} SVG</button>
      <button class="btn sm" id="tr-print">${EP.icon('print')} Cetak</button>`;
    T.svg = null;
    render(true);
    setTimeout(() => { if (EP.$('#tree-host') && T.svg) T.fit(); }, 400); // paskan ulang setelah ukuran area final
    let qt;
    EP.$('#tr-q').addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => T.search(e.target.value), 250); });
    EP.$('#tr-root').onchange = (e) => { st.rootId = e.target.value; render(true); };
    EP.$('#tr-ind').onchange = (e) => { st.showInd = e.target.checked; render(false); };
    EP.$('#tr-pj').onchange = (e) => { st.showPj = e.target.checked; render(false); };
    EP.$('#tr-ra').onchange = (e) => { st.showRA = e.target.checked; st.raOpen = new Set(); render(true); };
    EP.$('#tr-zero').onchange = (e) => { st.hideZero = !e.target.checked; render(true); };
    EP.$('#tr-stack').onchange = (e) => { st.stack = e.target.checked; render(true); };
    EP.$('#tr-exp').onclick = T.expandAll;
    EP.$('#z-col').onclick = () => T.collapseTo('program');
    EP.$('#tr-png').onclick = T.exportPNG;
    EP.$('#tr-svg').onclick = T.exportSVG;
    EP.$('#tr-print').onclick = T.print;
    EP.$('#tr-full').onclick = () => T.setFull(!T.isFull());
    EP.$('#z-in').onclick = () => T.svg.transition().call(T.zoom.scaleBy, 1.25);
    EP.$('#z-out').onclick = () => T.svg.transition().call(T.zoom.scaleBy, 0.8);
    EP.$('#z-fit').onclick = T.fit;
  };
})();
