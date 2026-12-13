/* e-planner — inti: state, API, model data, utilitas */
(function () {
  'use strict';
  const EP = (window.EP = { state: { user: null, settings: {}, nodes: [], ind: [], year: null }, views: {} });

  // Jenjang cascading: RPJMD (visi s.d. sasaran) → Renstra DLH (tujuan s.d. sub kegiatan)
  EP.LEVELS = ['visi', 'misi', 'tujuan_rpjmd', 'sasaran_rpjmd', 'tujuan', 'sasaran', 'program', 'kegiatan', 'subkegiatan', 'rencana_aksi'];
  EP.LEVEL_LABEL = {
    visi: 'Visi', misi: 'Misi', tujuan_rpjmd: 'Tujuan RPJMD', sasaran_rpjmd: 'Sasaran RPJMD',
    tujuan: 'Tujuan DLH', sasaran: 'Sasaran DLH', program: 'Program', kegiatan: 'Kegiatan', subkegiatan: 'Sub Kegiatan',
    rencana_aksi: 'Rencana Aksi'
  };
  EP.LEVEL_COLOR = {
    visi: '#0F172A', misi: '#475569', tujuan_rpjmd: '#9D174D', sasaran_rpjmd: '#DC2626',
    tujuan: '#0B3D91', sasaran: '#006EFF', program: '#0E9F8E', kegiatan: '#D98A00', subkegiatan: '#7C5CFC',
    rencana_aksi: '#65A30D'
  };
  EP.isRpjmd = (lv) => ['visi', 'misi', 'tujuan_rpjmd', 'sasaran_rpjmd'].includes(lv);
  EP.isRenaksi = (lv) => lv === 'rencana_aksi';
  EP.noPagu = (lv) => EP.isRpjmd(lv) || EP.isRenaksi(lv);
  EP.JENIS = { impact: 'Dampak', outcome: 'Hasil (outcome)', output: 'Keluaran (output)' };
  EP.ROLE = { admin: 'Administrator', editor: 'Editor', viewer: 'Pembaca' };
  EP.hasNomenklatur = (lv) => ['program', 'kegiatan', 'subkegiatan'].includes(lv);

  /* ---------- API ---------- */
  EP.api = async function (r, body) {
    const opt = body === undefined
      ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Eplanner': '1' }, body: JSON.stringify(body) };
    let res, j;
    try { res = await fetch('api/index.php?r=' + encodeURIComponent(r), opt); }
    catch (e) { throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.'); }
    try { j = await res.json(); } catch (e) { throw new Error('Server tidak merespons dengan benar (' + res.status + ').'); }
    if (res.status === 401 && r !== 'login' && r !== 'me') { EP.showLogin && EP.showLogin('Sesi berakhir. Silakan masuk kembali.'); }
    if (!j.ok) throw new Error(j.error || 'Permintaan gagal.');
    return j;
  };

  EP.load = async function () {
    const j = await EP.api('data');
    EP.state.nodes = j.nodes; EP.state.ind = j.indikator; EP.state.settings = j.settings; EP.state.master = j.master; EP.state.pk = j.pk; EP.state.pkSub = j.pkSub; EP.state.pegawai = j.pegawai;
    if (!EP.state.year || !EP.yearsExt().includes(EP.state.year)) EP.state.year = String(j.settings.tahun_aktif || EP.years()[0]);
    EP.buildModel();
    return j;
  };

  // Periode Renja Perubahan (mis. 2026-P): daftar tahun disimpan di pengaturan 'periode_p'
  EP.perList = () => (EP.state.route === 'sakip' ? '' : String(EP.state.settings.periode_p || '')).split(',').map((x) => x.trim()).filter(Boolean);
  EP.PER_ROUTES = ['renja', 'pk', 'sakip'];
  EP.per = () => (EP.PER_ROUTES.includes(EP.state.route) && EP.state.per === 'P' && EP.perList().includes(String(EP.state.year)) ? 'P' : '');

  // Tahun tambahan (1 tahun sebelum periode Renstra, mis. 2025) untuk menu Renja, PK, dan Realisasi
  EP.yearsExt = () => { const y = EP.years(); return [String(+y[0] - 1)].concat(y); };

  EP.years = function () {
    const s = EP.state.settings, a = +s.periode_awal || 2025, z = +s.periode_akhir || a + 4, out = [];
    for (let y = a; y <= z; y++) out.push(String(y));
    return out;
  };

  /* ---------- Model ---------- */
  EP.buildModel = function () {
    const byId = new Map(), roots = [];
    EP.state.nodes.forEach((n) => byId.set(n.id, Object.assign(n, { children: [], inds: [], parent: null })));
    EP.state.ind.forEach((i) => { const n = byId.get(i.node_id); if (n) n.inds.push(i); });
    // Pernyataan kinerja program/kegiatan/sub kegiatan selalu mengikuti menu Nomenklatur (Master) berdasarkan kode
    const mk = new Map(); (EP.state.master || []).forEach((m) => { if (m && m.kode && m.kinerja && String(m.kinerja).trim()) mk.set(m.level + '|' + m.kode, m.kinerja); });
    if (mk.size) byId.forEach((n) => { if (n.kode && (n.level === 'program' || n.level === 'kegiatan' || n.level === 'subkegiatan')) { const v = mk.get(n.level + '|' + n.kode); if (v) n.kinerja = v; } });
    EP.state.nodes.forEach((n) => {
      const p = n.parent_id != null ? byId.get(n.parent_id) : null;
      if (p) { n.parent = p; p.children.push(n); } else roots.push(n);
    });
    const sortFn = (a, b) => (a.urutan - b.urutan) || String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id;
    const years = EP.years();
    const walk = (n, depth) => {
      n.depth = depth;
      n.children.sort(sortFn);
      n.inds.sort((a, b) => a.urutan - b.urutan || a.id - b.id);
      n.paguTotal = {};
      years.forEach((y) => (n.paguTotal[y] = 0));
      n.children.forEach((c) => {
        walk(c, depth + 1);
        years.forEach((y) => (n.paguTotal[y] += c.paguTotal[y] || 0));
      });
      if (!n.children.length || n.level === 'subkegiatan') {
        years.forEach((y) => (n.paguTotal[y] += +(n.pagu && n.pagu[y]) || 0));
      }
    };
    roots.sort(sortFn).forEach((r) => walk(r, 0));
    EP.model = { byId, roots };
    EP.issues = EP.check ? EP.check() : [];
    EP.issuesByNode = new Map();
    EP.issues.forEach((is) => {
      if (!EP.issuesByNode.has(is.nodeId)) EP.issuesByNode.set(is.nodeId, []);
      EP.issuesByNode.get(is.nodeId).push(is);
    });
  };

  EP.flat = function (filterFn) {
    const out = [];
    const walk = (n) => { if (!filterFn || filterFn(n)) out.push(n); n.children.forEach(walk); };
    EP.model.roots.forEach(walk);
    return out;
  };
  EP.path = function (n) { const p = []; let c = n; while (c) { p.unshift(c); c = c.parent; } return p; };
  EP.title = (n) => (EP.hasNomenklatur(n.level) && n.nomenklatur) ? n.nomenklatur : n.kinerja;
  EP.normName = (s) => String(s || '').toLowerCase().replace(/kabupaten\/kota|kab\.?\/kota/g, 'kabkota').replace(/[^a-z0-9]+/g, ' ').trim();
  EP.can = (...roles) => !!EP.state.user && roles.includes(EP.state.user.role);
  EP.canEdit = () => EP.can('admin', 'editor');

  /* ---------- Utilitas ---------- */
  EP.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  EP.rp = (n) => 'Rp ' + Math.round(+n || 0).toLocaleString('id-ID');
  EP.rpShort = function (n) {
    n = +n || 0;
    if (n >= 1e12) return 'Rp ' + (n / 1e12).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' T';
    if (n >= 1e9) return 'Rp ' + (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M';
    if (n >= 1e6) return 'Rp ' + (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    return EP.rp(n);
  };
  EP.parseNum = (s) => {
    if (typeof s === 'number') return s;
    s = String(s || '').replace(/[^\d,.-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/\.(?=\d{3}(\D|$))/g, '');
    return parseFloat(s) || 0;
  };
  EP.lvBadge = (lv) => `<span class="lv" style="background:${EP.LEVEL_COLOR[lv]}">${EP.LEVEL_LABEL[lv]}</span>`;
  EP.$ = (sel, root) => (root || document).querySelector(sel);
  EP.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  let toastT;
  EP.toast = function (msg, isErr) {
    let t = EP.$('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    (document.fullscreenElement || document.body).appendChild(t);
    t.textContent = msg; t.classList.toggle('err', !!isErr); t.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => (t.style.display = 'none'), isErr ? 5000 : 2600);
  };

  EP.modal = function ({ title, body, foot, size, onMount }) {
    const root = EP.$('#modal-root');
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${size || ''}" role="dialog" aria-modal="true">
      <div class="modal-h"><h3>${title}</h3><button class="icon-btn" data-close aria-label="Tutup">${EP.icon('x')}</button></div>
      <div class="modal-b">${body}</div>
      ${foot !== false ? `<div class="modal-f">${foot || ''}</div>` : ''}</div>`;
    root.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
    bg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    const esc = (e) => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } };
    document.addEventListener('keydown', esc);
    const m = { el: bg, close };
    onMount && onMount(m);
    const first = bg.querySelector('input,select,textarea');
    first && setTimeout(() => first.focus(), 30);
    return m;
  };

  EP.download = function (filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  EP.stamp = () => { const d = new Date(), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };


  /* ---------- Komponen gaya "Manajemen Data" (dipakai Matrik & Renja) ---------- */
  EP.pill = (lv) => `<span class="md-pill" style="--c:${EP.LEVEL_COLOR[lv]}">${EP.esc(EP.LEVEL_LABEL[lv] || lv)}</span>`;

  // Grafik batang berkelompok (SVG). cfg: { labels:[], series:[{name,color,values:[]}], unit:'miliar'|'juta'|'', tips:[] }
  EP.barChart = function (el, cfg) {
    const labels = cfg.labels || [], series = cfg.series || [];
    const all = series.flatMap((s) => s.values.map((v) => +v || 0)), mx = Math.max(0, ...all);
    if (!labels.length || !mx) { el.innerHTML = '<div class="md-empty">Belum ada data pagu untuk ditampilkan.</div>'; return; }
    const div = mx >= 1e9 ? 1e9 : 1e6, unit = div === 1e9 ? 'Miliar' : 'Juta';
    const raw = mx / div / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) || raw;
    const top = step * 5, W = 1000, H = 250, L = 52, R = 10, T = 12, B = 34, iw = W - L - R, ih = H - T - B;
    const gw = iw / labels.length, bw = Math.min(26, (gw * 0.7) / series.length), gap = 3;
    const y = (v) => T + ih - (v / div / top) * ih;
    const fmtT = (v) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
    let g = '';
    for (let k = 0; k <= 5; k++) {
      const v = step * k, yy = T + ih - (v / top) * ih;
      g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#E5E9F0" stroke-width="1"/><text x="${L - 8}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#64748B">${fmtT(v)}</text>`;
    }
    labels.forEach((lb, i) => {
      const cx = L + gw * i + gw / 2, tw = series.length * bw + (series.length - 1) * gap;
      series.forEach((s, j) => {
        const v = +s.values[i] || 0, x = cx - tw / 2 + j * (bw + gap), yy = y(v);
        if (v > 0) g += `<rect x="${x}" y="${yy}" width="${bw}" height="${T + ih - yy}" rx="3" fill="${s.color}"><title>${EP.esc(lb)} · ${EP.esc(s.name)}: ${EP.rp(v)}</title></rect>`;
      });
      const short = String(lb).length > 14 ? String(lb).slice(0, 13) + '…' : lb;
      g += `<text x="${cx}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#64748B"><title>${EP.esc((cfg.tips && cfg.tips[i]) || lb)}</title>${EP.esc(short)}</text>`;
    });
    g += `<text x="12" y="${T + ih / 2}" transform="rotate(-90 12 ${T + ih / 2})" text-anchor="middle" font-size="11" fill="#64748B">${unit} Rp</text>`;
    el.innerHTML = `<div class="md-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${EP.esc(s.name)}</span>`).join('')}</div>
      <svg viewBox="0 0 ${W} ${H}" class="md-svg" role="img" aria-label="${EP.esc(cfg.title || 'Grafik')}">${g}</svg>`;
  };

  const I = {
    dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
    tree: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="5" r="2.2"/><circle cx="19" cy="12" r="2.2"/><circle cx="19" cy="19" r="2.2"/><path d="M7.2 12H17M10 12c0-4 2-7 7-7M10 12c0 4 2 7 7 7"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11"/>',
    check: '<path d="M9 12l2 2 4-4"/><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
    print: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    collapse: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    open: '<path d="M14 3h7v7M10 14L21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>'
  };
  EP.icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[k] || ''}</svg>`;
})();

/* kode ringkas per level: Program 02, Kegiatan 2.01, Sub Kegiatan 0006 (dari kode lengkap 2.11.02.2.01.0006) */
EP.kodeShort = function (n) {
  const k = String(n && n.kode || '').trim(); if (!k || !EP.hasNomenklatur(n.level)) return '';
  const seg = k.split('.'), take = n.level === 'kegiatan' ? 2 : n.level === 'subkegiatan' || n.level === 'program' ? 1 : seg.length;
  return seg.length > take ? seg.slice(-take).join('.') : k;
};
