/* e-planner — router, login, kerangka aplikasi */
(function () {
  'use strict';
  const EP = window.EP, $ = EP.$;

  // Dashboard dibuka lewat logo e-planner; Kelola Pengguna & Akun ada di kiri bawah
  const ROUTES = [
    { path: 'dashboard', label: 'Dashboard', icon: 'dashboard', hide: true },
    { path: 'pohon', label: 'Cascading', icon: 'tree', sec: 'Kinerja' },
    { path: 'matrik', label: 'Renstra', icon: 'table' },
    { path: 'renja', label: 'Renja', icon: 'table' },
    { path: 'pk', label: 'PK', icon: 'check' },
    { path: 'sakip', label: 'SAKIP', icon: 'check' },
    { path: 'master', label: 'Master', icon: 'file', sec: 'Sistem' },
    { path: 'pegawai', label: 'Pegawai', icon: 'file' },
    { path: 'pengaturan', label: 'Pengaturan', icon: 'settings', admin: true },
    { path: 'ekspor', label: 'Cetak & Ekspor', icon: 'print', sec: 'Keluaran' },
    { path: 'pengguna', label: 'Kelola Pengguna', icon: 'users', admin: true, bottom: true }
  ];
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICO = {
    users: SVG('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
    user: SVG('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>')
  };
  const icon = (k) => ICO[k] || EP.icon(k);

  EP.showLogin = function (msg) {
    EP.state.user = null;
    EP.model = null;
    $('#app').classList.add('hidden');
    $('#login').classList.remove('hidden');
    $('#lg-err').textContent = msg || '';
    setTimeout(() => $('#lg-user').focus(), 50);
  };

  function buildNav() {
    const ok = (r) => !r.hide && (!r.admin || EP.can('admin'));
    const link = (r) => `${r.sec ? `<div class="nav-sec">${r.sec}</div>` : ''}<a href="#/${r.path}" data-path="${r.path}" title="${r.label}">${icon(r.icon)}<span>${r.label}</span></a>`;
    $('#nav').innerHTML = ROUTES.filter((r) => ok(r) && !r.bottom).map(link).join('');
    $('#nav-bottom').innerHTML = ROUTES.filter((r) => ok(r) && r.bottom).map(link).join('')
      + `<a href="#" id="nav-akun" title="Akun">${icon('user')}<span>Akun</span></a>`;
  }

  function shell() {
    const u = EP.state.user, s = EP.state.settings;
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    $('#user-name').textContent = u.nama;
    $('#user-role').textContent = EP.ROLE[u.role];
    $('#avatar').textContent = (u.nama || u.username).trim().charAt(0).toUpperCase();
    $('#top-instansi').textContent = s.nama_instansi || '';
    $('#side-foot').textContent = (s.dokumen || '') + ' · v1.0';
    $('#year-sel').innerHTML = EP.years().map((y) => `<option ${y === EP.state.year ? 'selected' : ''}>${y}</option>`).join('');
    buildNav();
  }

  async function route() {
    if (!EP.state.user || !EP.model) return;
    const path0 = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
    const path = path0 === 'renstra' ? 'matrik' : path0; // alamat lama #/renstra → #/matrik
    const r = ROUTES.find((x) => x.path === path && (!x.admin || EP.can('admin'))) || ROUTES[0];
    $('#page-title').textContent = r.label;
    document.title = r.label + ' · e-planner';
    EP.$$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.path === r.path));
    $('#side').classList.remove('open');
    $('#drawer').classList.remove('open');
    $('#modal-root').innerHTML = '';
    const view = $('#view');
    if (r.path !== 'pohon' && EP.tree.isFull && EP.tree.isFull()) EP.tree.setFull(false);
    $('#top-actions').innerHTML = '';
    view.innerHTML = '';
    const inner = document.createElement('div');
    view.appendChild(inner);
    try { await EP.views[r.path](inner); }
    catch (e) { console.error(e); inner.innerHTML = `<div class="card card-b">Terjadi kesalahan saat menampilkan halaman: ${EP.esc(e.message)}</div>`; }
  }
  EP.route = route;

  EP.refresh = async function () {
    await EP.load();
    // Data contoh dimuat otomatis sekali saat admin pertama kali masuk ke database kosong
    if (!EP.state.nodes.length && EP.state.settings.data_contoh === '1' && EP.can('admin') && window.EP_SEED && !EP._seeded) {
      EP._seeded = true;
      try { await EP.api('data_reset', { mode: 'contoh' }); await EP.load(); EP.toast('Data contoh dimuat'); } catch (e) { EP.toast(e.message, true); }
    }
    shell();
    await route();
  };

  async function start() {
    try {
      const me = await EP.api('me');
      if (me.settings && me.settings.nama_instansi) $('#login-instansi').textContent = me.settings.nama_instansi;
      if (!me.user) return EP.showLogin(me.pending || '');
      EP.state.user = me.user;
      await EP.refresh();
    } catch (e) {
      EP.showLogin(e.message);
    }
  }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#lg-btn');
    btn.disabled = true; btn.textContent = 'Memeriksa…'; $('#lg-err').textContent = '';
    try {
      const r = await EP.api('login', { username: $('#lg-user').value, password: $('#lg-pass').value });
      EP.state.user = r.user;
      $('#lg-pass').value = '';
      if (!location.hash) location.hash = '#/dashboard';
      await EP.refresh();
    } catch (err) { $('#lg-err').textContent = err.message; }
    btn.disabled = false; btn.textContent = 'Masuk';
  });

  const showForm = (reg) => { $('#login-form').classList.toggle('hidden', reg); $('#reg-form').classList.toggle('hidden', !reg); };
  $('#to-reg').addEventListener('click', (e) => { e.preventDefault(); showForm(true); });
  $('#to-login').addEventListener('click', (e) => { e.preventDefault(); showForm(false); });
  $('#reg-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#rg-btn'); btn.disabled = true; $('#rg-err').textContent = '';
    try {
      const r = await EP.api('register', { nama: $('#rg-nama').value, email: $('#rg-email').value, password: $('#rg-pass').value });
      showForm(false);
      $('#lg-user').value = $('#rg-email').value;
      $('#lg-err').textContent = r.confirm
        ? 'Pendaftaran berhasil. Buka email Anda dan klik tautan konfirmasi, lalu minta admin mengaktifkan akun.'
        : 'Pendaftaran berhasil. Minta admin mengaktifkan akun Anda, lalu masuk.';
    } catch (err) { $('#rg-err').textContent = err.message; }
    btn.disabled = false;
  });

  // Logo e-planner = Dashboard; Akun (kiri bawah) membuka menu ganti kata sandi / keluar
  $('#side .brand').style.cursor = 'pointer';
  $('#side .brand').title = 'Dashboard';
  $('#side .brand').addEventListener('click', () => { location.hash = '#/dashboard'; });
  const akunMenu = $('#akun-menu');
  $('#nav-bottom').addEventListener('click', (e) => {
    if (!e.target.closest('#nav-akun')) return;
    e.preventDefault(); e.stopPropagation();
    const r = e.target.closest('#nav-akun').getBoundingClientRect();
    akunMenu.style.left = (r.right + 8) + 'px'; akunMenu.style.bottom = Math.max(8, window.innerHeight - r.bottom) + 'px';
    akunMenu.classList.toggle('hidden');
  });
  akunMenu.addEventListener('click', async (e) => {
    const act = e.target.dataset.act; akunMenu.classList.add('hidden');
    if (act === 'logout') { try { await EP.api('logout', {}); } catch (_) { } EP.showLogin('Anda telah keluar.'); }
    if (act === 'pwd') EP.views.password();
  });
  document.addEventListener('click', () => akunMenu.classList.add('hidden'));
  $('#year-sel').addEventListener('change', (e) => { EP.state.year = e.target.value; EP.buildModel(); route(); });
  $('#user-btn').addEventListener('click', (e) => { e.stopPropagation(); $('#user-menu').classList.toggle('hidden'); });
  document.addEventListener('click', () => $('#user-menu').classList.add('hidden'));
  $('#user-menu').addEventListener('click', async (e) => {
    const act = e.target.dataset.act;
    if (act === 'logout') { try { await EP.api('logout', {}); } catch (_) { } EP.showLogin('Anda telah keluar.'); }
    if (act === 'pwd') EP.views.password();
  });
  function setCollapsed(on) {
    $('#app').classList.toggle('side-mini', on);
    const b = $('#side-toggle'), t = on ? 'Lebarkan navigasi' : 'Ciutkan navigasi';
    b.title = t; b.setAttribute('aria-label', t);
    try { localStorage.setItem('ep_side_mini', on ? '1' : '0'); } catch (_) { }
    setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  }
  let mini = false; try { mini = localStorage.getItem('ep_side_mini') === '1'; } catch (_) { }
  setCollapsed(mini);
  $('#side-toggle').addEventListener('click', () => setCollapsed(!$('#app').classList.contains('side-mini')));
  $('#menu-btn').addEventListener('click', (e) => { e.stopPropagation(); $('#side').classList.toggle('open'); });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => { if (location.hash === '#/pohon' && EP.tree.svg) EP.tree.render(false); });

  // Menu tarik-turun kecil di bawah tombol (dipakai tombol "+ Program" di Renstra & Renja)
  EP.dropMenu = function (btn, items) {
    let m = document.getElementById('ep-drop');
    if (m && m._btn === btn) { m.remove(); return; }
    if (m) m.remove();
    m = document.createElement('div'); m.id = 'ep-drop'; m._btn = btn; m.className = 'user-menu';
    const r = btn.getBoundingClientRect();
    m.style.cssText = `position:fixed;top:${r.bottom + 4}px;right:${Math.max(8, window.innerWidth - r.right)}px;left:auto;min-width:${Math.max(180, r.width)}px;z-index:70`;
    m.innerHTML = items.map((it, i) => `<button data-i="${i}">${it.label}</button>`).join('');
    m.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; m.remove(); items[+b.dataset.i].fn(); });
    document.body.appendChild(m);
    setTimeout(() => document.addEventListener('click', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
  };
  // Form tambah Program/Kegiatan/Sub Kegiatan: sama dengan form edit, induk dipilih di dalam form
  EP.addForm = function (level, onSaved) {
    const parLv = EP.LEVELS[EP.LEVELS.indexOf(level) - 1];
    if (!EP.flat((n) => n.level === parLv).length) return EP.toast(`Belum ada ${EP.LEVEL_LABEL[parLv]} sebagai induk ${EP.LEVEL_LABEL[level]}.`, true);
    // induk sementara tanpa kode: daftar master menampilkan semua; induk dipilih di dalam form
    const tmp = { id: null, level: parLv, kode: '', nomenklatur: '', kinerja: '', children: [] };
    const m = EP.views.editNode(null, tmp, { onSaved });
    if (!m || !m.el) return m;
    const $ = (s) => m.el.querySelector(s), fp = $('#f-parent');
    const h = m.el.querySelector('.modal-h h3'); if (h) h.textContent = 'Tambah ' + EP.LEVEL_LABEL[level];
    const fld = fp.closest('.field');
    fld.querySelector('label').textContent = 'Induk (' + EP.LEVEL_LABEL[parLv] + ')';
    fp.disabled = false; fp.style.display = ''; fp.className = 'input';
    fp.options[0].textContent = '— pilih induk —'; fp.value = '';
    if (fp.nextElementSibling) fp.nextElementSibling.style.display = 'none';
    const setUrut = () => { const p = EP.model.byId.get(+fp.value); if (p && $('#f-urut')) $('#f-urut').value = p.children.length + 1; };
    fp.addEventListener('change', setUrut);
    // memilih kode dari master mengisi induk otomatis (bila belum dipilih)
    const auto = () => {
      const k = $('#f-kode') ? $('#f-kode').value : ''; if (fp.value || !k) return;
      const p = EP.flat((n) => n.level === parLv && n.kode && k.startsWith(n.kode + '.')).sort((x, y) => y.kode.length - x.kode.length)[0];
      if (p) { fp.value = String(p.id); setUrut(); }
    };
    ['#f-knsel', '#f-kn'].forEach((s) => { const e = $(s); if (e) e.addEventListener('change', auto); });
    m.el.addEventListener('click', (e) => {
      if (!e.target.closest('#f-save') || fp.value) return;
      e.stopPropagation(); e.preventDefault(); $('#f-err').textContent = 'Pilih induk terlebih dahulu.'; fp.focus();
    }, true);
    return m;
  };
  // Menu tambah (+ Program / + Kegiatan / + Sub Kegiatan)
  EP.addMenu = function (btn, onSaved) {
    EP.dropMenu(btn, [['program', '+ Program'], ['kegiatan', '+ Kegiatan'], ['subkegiatan', '+ Sub Kegiatan']].map(([lv, label]) => ({ label, fn: () => EP.addForm(lv, onSaved) })));
  };
  // Daftar pilihan pencarian (dropdown pada kolom Cari)
  EP.searchList = function (id, levels) {
    const seen = new Set(), opt = [];
    EP.flat((n) => levels.includes(n.level)).forEach((n) => {
      const v = EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja : n.kinerja; if (!v || seen.has(v)) return; seen.add(v);
      opt.push(`<option value="${EP.esc(v)}" label="${EP.esc((n.kode ? n.kode + ' · ' : '') + EP.LEVEL_LABEL[n.level])}"></option>`);
    });
    return `<datalist id="${id}">${opt.join('')}</datalist>`;
  };
  // Pilih induk (program/kegiatan/sasaran) lalu jalankan cb(induk); langsung bila hanya satu
  EP.pickParent = function (parLv, childLabel, cb) {
    const pars = EP.flat((n) => n.level === parLv);
    if (!pars.length) return EP.toast(`Belum ada ${EP.LEVEL_LABEL[parLv]} sebagai induk ${childLabel}.`, true);
    if (pars.length === 1) return cb(pars[0]);
    EP.modal({
      title: `Tambah ${childLabel}`, size: 'sm',
      body: `<div class="field"><label>Induk (${EP.LEVEL_LABEL[parLv]})</label><select class="input" id="pp-sel">${pars.map((n) => `<option value="${n.id}">${EP.esc(((n.kode ? n.kode + ' ' : '') + EP.title(n)).slice(0, 130))}</option>`).join('')}</select></div>`,
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="pp-ok">Lanjut</button>',
      onMount: (m) => { m.el.querySelector('#pp-ok').onclick = () => { const n = EP.model.byId.get(+m.el.querySelector('#pp-sel').value); m.close(); if (n) cb(n); }; }
    });
  };

  // Kotak teks Rencana Aksi: tinggi mengikuti jumlah baris teks (tanpa ruang kosong di bawah)
  const RA_TA = '.ra-it textarea, .ra-add textarea, #ra-new';
  const fitTA = (t) => {
    t.rows = 1;
    Object.assign(t.style, { minHeight: '0', resize: 'none', overflow: 'hidden', lineHeight: '1.4', paddingTop: '6px', paddingBottom: '6px' });
    t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px';
  };
  EP.fitTA = fitTA;
  const fitAll = () => document.querySelectorAll(RA_TA).forEach((t) => { if (t.offsetParent) fitTA(t); });
  document.addEventListener('input', (e) => { if (e.target.matches && e.target.matches(RA_TA)) fitTA(e.target); });
  let fitQ = 0;
  new MutationObserver(() => { cancelAnimationFrame(fitQ); fitQ = requestAnimationFrame(fitAll); }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', () => { cancelAnimationFrame(fitQ); fitQ = requestAnimationFrame(fitAll); });

  start();
})();
