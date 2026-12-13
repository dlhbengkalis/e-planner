/* e-planner — router, login, kerangka aplikasi */
(function () {
  'use strict';
  const EP = window.EP, $ = EP.$;

  // Dashboard dibuka lewat logo e-planner; Kelola Pengguna & Akun ada di kiri bawah
  const ROUTES = [
    { path: 'dashboard', label: 'Dashboard', icon: 'dashboard', hide: true },
    { path: 'pohon', label: 'Cascading', icon: 'tree', sec: 'Kinerja' },
    { path: 'matrik', label: 'Renstra', icon: 'layers' },
    { path: 'inprenstra', label: 'Input Renstra', icon: 'layers', hide: true },
    { path: 'inprenja', label: 'Input Renja', icon: 'calendar', hide: true },
    { path: 'renja', label: 'Renja', icon: 'calendar' },
    { path: 'rka', label: 'RKA', icon: 'wallet' },
    { path: 'dpa', label: 'DPA', icon: 'wallet' },
    { path: 'pk', label: 'PK', icon: 'check' },
    { path: 'ratahun', label: 'Rencana Aksi Tahunan', icon: 'file' },
    { path: 'sakip', label: 'Realisasi', icon: 'chart' },
    { path: 'dalev', label: 'Dalev', icon: 'chart' },
    { path: 'kinpj', label: 'Kinerja', icon: 'users' },
    { path: 'kinerja', label: 'IKU/IKK', icon: 'target' },
    { path: 'data', label: 'Data Teknis', icon: 'grid', sec: 'Data' },
    { path: 'master', label: 'Nomenklatur', icon: 'db', sec: 'Master' },
    { path: 'iku', label: 'IKU/IKK', icon: 'flag' },
    { path: 'masterra', label: 'Rencana Aksi', icon: 'file' },
    { path: 'pegawai', label: 'Pegawai', icon: 'idcard' },
    { path: 'pengaturan', label: 'Pengaturan', icon: 'settings', admin: true },
    { path: 'ekspor', label: 'Data SAKIP', icon: 'print', sec: 'Keluaran' },
    { path: 'pengguna', label: 'Kelola Pengguna', icon: 'users', admin: true, bottom: true }
  ];
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICO = {
    users: SVG('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
    user: SVG('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
    chart: SVG('<path d="M3 3v18h18"/><path d="M7 16v-4"/><path d="M12 16V8"/><path d="M17 16v-7"/>'),
    db: SVG('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
    flag: SVG('<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>'),
    target: SVG('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'),
    layers: SVG('<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>'),
    calendar: SVG('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M8 14h2"/><path d="M14 14h2"/><path d="M8 18h2"/>'),
    grid: SVG('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>'),
    'g-plan': SVG('<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><path d="M16 5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/><path d="M8 12h.01M11 12h5M8 16h.01M11 16h5"/>'),
    'g-budget': SVG('<ellipse cx="9" cy="6" rx="6" ry="2.5"/><path d="M3 6v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V6"/><path d="M3 10v4c0 1.4 2.7 2.5 6 2.5"/><circle cx="17" cy="16" r="4.5"/><path d="M17 14v4M15.5 15.2h2.2a.9.9 0 0 1 0 1.8h-1.4a.9.9 0 0 0 0 1.8h2.2"/>'),
    'g-eval': SVG('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/><path d="m7.8 10.6 2 2 3.6-3.8"/>'),
    'g-report': SVG('<path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/><path d="M14 2v5h5"/><path d="M9 17v-3M12 17v-5M15 17v-2"/>'),
    wallet: SVG('<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 3h12"/><circle cx="17" cy="15" r="1.2"/>'),
    idcard: SVG('<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2.5"/><path d="M5 17c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4"/><path d="M14 10h5"/><path d="M14 14h4"/>')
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

  // Navigasi bertingkat: klik judul kelompok untuk membuka/menutup daftar menunya
  const NAV_GROUPS = [
    { k: 'Perencanaan', icon: 'g-plan', items: ['pohon', 'matrik', 'renja', 'pk', 'ratahun'] },
    { k: 'Penganggaran', icon: 'g-budget', items: ['rka', 'dpa'] },
    { k: 'Evaluasi', icon: 'g-eval', items: ['sakip', 'dalev', 'kinpj', 'kinerja'] },
    { k: 'Pelaporan', icon: 'g-report', items: ['data', 'ekspor'] },
    { k: 'Master', icon: 'db', items: ['master', 'iku', 'masterra', 'pegawai', 'pengaturan'] }
  ];
  const navOpen = () => { try { return new Set(JSON.parse(localStorage.getItem('ep_nav_open') || '[]')); } catch (_) { return new Set(); } };
  const navSave = (set) => { try { localStorage.setItem('ep_nav_open', JSON.stringify([...set])); } catch (_) { } };
  const akunInner = () => (EP.state.foto ? `<img class="nav-ph" src="${EP.state.foto}" alt="">` : icon('user')) + '<span>Akun</span>';
  EP.paintAkun = () => { const a = $('#nav-akun'); if (a) a.innerHTML = akunInner(); };
  function buildNav() {
    const ok = (r) => !r.hide && (!r.admin || EP.can('admin'));
    const byP = new Map(ROUTES.map((r) => [r.path, r]));
    const link = (r) => `<a href="#/${r.path}" data-path="${r.path}" title="${r.label}">${icon(r.icon)}<span>${r.label}</span></a>`;
    const open = navOpen(), cur = EP.state.route;
    const used = new Set(NAV_GROUPS.flatMap((g) => g.items));
    const groups = NAV_GROUPS.map((g) => {
      const its = g.items.map((p) => byP.get(p)).filter((r) => r && ok(r)); if (!its.length) return '';
      const on = open.has(g.k) || its.some((r) => r.path === cur);
      return `<div class="nav-grp${on ? ' open' : ''}" data-g="${g.k}"><button type="button" class="nav-gh" title="${g.k}">${icon(g.icon)}<span>${g.k}</span><i class="nav-cv"></i></button><div class="nav-sub">${its.map(link).join('')}</div></div>`;
    }).join('');
    const rest = ROUTES.filter((r) => ok(r) && !r.bottom && !used.has(r.path)).map(link).join('');
    $('#nav').innerHTML = groups + rest;
    $('#nav-bottom').innerHTML = ROUTES.filter((r) => ok(r) && r.bottom).map(link).join('')
      + `<a href="#" id="nav-akun" title="Akun">${akunInner()}</a>`;
  }
  // buka kelompok yang memuat menu aktif; klik judul kelompok = buka/tutup
  EP.navOpenActive = (path) => { const a = document.querySelector(`#nav a[data-path="${path}"]`), g = a && a.closest('.nav-grp'); if (g) g.classList.add('open'); };
  // navigasi atas: kelompok menu tampil sebagai menu tarik-turun
  document.addEventListener('click', (e) => {
    const h = e.target.closest('#nav .nav-gh'), g = h && h.parentElement;
    EP.$$('#nav .nav-grp.drop').forEach((x) => { if (x !== g) x.classList.remove('drop'); });
    if (g) g.classList.toggle('drop');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') EP.$$('#nav .nav-grp.drop').forEach((x) => x.classList.remove('drop')); });
  document.addEventListener('click', (e) => {
    const h = e.target.closest('#nav .nav-gh'); if (!h) return;
    const g = h.parentElement, set = navOpen();
    g.classList.toggle('open'); if (g.classList.contains('open')) set.add(g.dataset.g); else set.delete(g.dataset.g); navSave(set);
  });

  function shell() {
    const u = EP.state.user, s = EP.state.settings;
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    $('#user-name').textContent = u.nama;
    $('#user-role').textContent = EP.ROLE[u.role];
    $('#avatar').textContent = (u.nama || u.username).trim().charAt(0).toUpperCase();
    $('#top-instansi').textContent = s.nama_instansi || '';
    $('#side-foot').textContent = 'e-planner v1.0';
    yearSel();
    buildNav();
  }

  // Pilihan tahun di kanan atas; menu Renja/PK/SAKIP juga menampilkan periode perubahan (2026-P, ...)
  function yearSel() {
    const ij = EP.state.route === 'inprenja', pr = EP.PER_ROUTES.includes(EP.state.route), pl = EP.perList(), cur = EP.state.year + ((ij ? EP.state.per === 'P' : EP.per()) ? '-P' : '');
    $('#year-sel').innerHTML = (pr ? EP.yearsExt() : EP.state.route === 'data' ? EP.dataYears() : EP.years()).map((y) => [y].concat(ij || (pr && pl.includes(y)) ? [y + '-P'] : [])).flat().map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${v}</option>`).join('');
    $('#per-add').classList.toggle('hidden', !(pr && EP.can('admin')));
    document.querySelector('.yr-w').style.display = ['matrik', 'inprenstra'].includes(EP.state.route) ? 'none' : '';
  }
  EP.yearSel = yearSel;
  // menu Data: tahun periode + 2025
  EP.dataYears = () => [...new Set(['2025'].concat(EP.years()))].sort();
  function perDialog() {
    const ys = EP.yearsExt();
    const draw = (m) => {
      const pl = EP.perList();
      m.el.querySelector('#pp-list').innerHTML = pl.length ? pl.map((y) => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><b style="flex:1;color:#0E7A4F">${y}-P</b><span class="muted" style="font-size:12.5px">Renja Perubahan ${y}</span><button class="icon-btn danger" data-rm="${y}" title="Hapus periode ini (pagu Renja-P yang sudah diisi tetap tersimpan)">${EP.icon('trash')}</button></div>`).join('') : '<p class="muted" style="margin:0">Belum ada periode perubahan.</p>';
      const left = ys.filter((y) => !pl.includes(y));
      m.el.querySelector('#pp-y').innerHTML = left.map((y) => `<option${y === EP.state.year ? ' selected' : ''}>${y}</option>`).join('');
      m.el.querySelector('#pp-ok').disabled = !left.length;
    };
    const save = async (m, list, pick) => {
      try { const v = [...new Set(list.map(String))].sort().join(','); const { error } = await EP.sb.from('ep_settings').upsert([{ k: 'periode_p', v }]); if (error) throw new Error(error.message); EP.state.settings.periode_p = v; if (pick) { EP.state.year = pick; EP.state.per = 'P'; EP.buildModel(); } else if (!EP.perList().includes(EP.state.year)) EP.state.per = ''; draw(m); route(); EP.toast('Periode disimpan'); }
      catch (err) { m.el.querySelector('#pp-e').textContent = err.message; }
    };
    EP.modal({
      title: 'Periode Renja Perubahan',
      body: `<p class="muted" style="margin-top:0;font-size:13px;line-height:1.55">Tambahkan periode perubahan (mis. 2026-P) untuk mengisi pagu Renja-P. Periode ini muncul di pilihan tahun pada menu Renja, PK, dan SAKIP.</p>
        <div id="pp-list" style="margin-bottom:12px"></div>
        <div style="display:flex;gap:8px;align-items:flex-end"><div class="field" style="flex:1;margin:0"><label>Tahun</label><select class="input" id="pp-y"></select></div><button class="btn primary" id="pp-ok">${EP.icon('plus')} Tambah periode</button></div>
        <div class="err" id="pp-e" style="margin-top:8px"></div>`,
      foot: '<button class="btn" data-close>Tutup</button>',
      onMount: (m) => {
        draw(m);
        m.el.querySelector('#pp-ok').onclick = () => { const y = m.el.querySelector('#pp-y').value; if (y) save(m, EP.perList().concat(y), y); };
        m.el.querySelector('#pp-list').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b && confirm(`Hapus periode ${b.dataset.rm}-P dari pilihan? Pagu Renja-P yang sudah diisi tetap tersimpan.`)) save(m, EP.perList().filter((y) => y !== b.dataset.rm)); });
      }
    });
  }

  async function route() {
    if (!EP.state.user || !EP.model) return;
    const path0 = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
    const path = path0 === 'renstra' ? 'matrik' : path0; // alamat lama #/renstra → #/matrik
    const r = ROUTES.find((x) => x.path === path && (!x.admin || EP.can('admin'))) || ROUTES[0];
    EP.state.route = r.path;
    if (!EP.PER_ROUTES.includes(r.path) && !(r.path === 'data' ? EP.dataYears() : EP.years()).includes(String(EP.state.year))) { EP.state.year = String(EP.state.settings.tahun_aktif || EP.years()[0]); EP.state.per = ''; EP.buildModel(); }
    yearSel();
    $('#page-title').textContent = r.label;
    document.title = r.label + ' · e-planner';
    EP.$$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.path === r.path));
    EP.navOpenActive(r.path);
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

  // judul halaman dipindah ke bilah atas, rata kanan, tepat di kiri menu Kelola Pengguna/Akun
  function dockTitle() { const t = document.getElementById('page-title'), side = document.getElementById('side'), nb = document.getElementById('nav-bottom') || document.getElementById('nav'); if (!t || !side || !nb || t.dataset.docked) return; const box = t.parentElement; box.classList.add('docked-title'); t.dataset.docked = '1'; nb.insertAdjacentElement('beforebegin', box); const yw = document.querySelector('.yr-w'); if (yw) { yw.classList.add('docked-year'); box.insertAdjacentElement('afterend', yw); } }
  async function start() {
    dockTitle();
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
  // Klik menu navigasi: panel edit yang terbuka ditutup, setiap menu kembali ke tampilan awal
  const navReset = () => Object.values(EP.navReset || {}).forEach((f) => { try { f(); } catch (_) { } });
  ['#nav', '#nav-bottom'].forEach((sel) => $(sel).addEventListener('click', (e) => {
    const a = e.target.closest('a[data-path]'); if (!a) return;
    navReset();
    document.querySelectorAll('.dv').forEach((x) => (x._close ? x._close() : x.remove()));
    document.querySelectorAll('.ck-side').forEach((x) => x.remove());
    if (a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
  }));
  $('#side .brand').style.cursor = 'pointer';
  $('#side .brand').title = 'Dashboard';
  // pencarian menu di header: ketik nama menu lalu Enter/Cari
  (() => {
    const f = $('#top-find'); if (!f) return; const dl = $('#top-ql');
    const fill = () => { dl.innerHTML = ROUTES.filter((r) => EP.views[r.path] && (!r.admin || EP.can('admin'))).map((r) => `<option value="${EP.esc(r.label)}">`).join(''); };
    f.addEventListener('focusin', fill);
    f.addEventListener('submit', (e) => {
      e.preventDefault(); const q = String($('#top-q').value || '').trim().toLowerCase(); if (!q) return;
      const L = ROUTES.filter((r) => EP.views[r.path] && (!r.admin || EP.can('admin')));
      const r = L.find((x) => x.label.toLowerCase() === q) || L.find((x) => x.label.toLowerCase().startsWith(q)) || L.find((x) => x.label.toLowerCase().includes(q));
      if (!r) return EP.toast('Menu "' + $('#top-q').value + '" tidak ditemukan.', true);
      $('#top-q').value = ''; $('#top-q').blur(); navReset(); location.hash = '#/' + r.path;
    });
  })();
  $('#side .brand').addEventListener('click', () => { navReset(); if (location.hash === '#/dashboard') route(); else location.hash = '#/dashboard'; });
  const akunMenu = $('#akun-menu');
  $('#nav-bottom').addEventListener('click', (e) => {
    if (!e.target.closest('#nav-akun')) return;
    e.preventDefault(); e.stopPropagation();
    const r = e.target.closest('#nav-akun').getBoundingClientRect();
    akunMenu.style.left = 'auto'; akunMenu.style.bottom = 'auto'; akunMenu.style.top = (r.bottom + 8) + 'px'; akunMenu.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
    akunMenu.classList.toggle('hidden');
  });
  akunMenu.addEventListener('click', async (e) => {
    const act = e.target.dataset.act; akunMenu.classList.add('hidden');
    if (act === 'logout') { try { await EP.api('logout', {}); } catch (_) { } EP.showLogin('Anda telah keluar.'); }
    if (act === 'pwd') EP.views.password();
  });
  document.addEventListener('click', () => akunMenu.classList.add('hidden'));
  $('#year-sel').addEventListener('change', async (e) => { const v = e.target.value, p = /-P$/.test(v);
    // form input Data terbuka: ganti tahun di dalam form, tidak keluar ke daftar
    if (!p && EP.state.route === 'data' && EP.dtOnYear && (await EP.dtOnYear(v))) return;
    EP.state.year = p ? v.slice(0, -2) : v; EP.state.per = p ? 'P' : ''; EP.buildModel(); route(); });
  $('#per-add').addEventListener('click', (e) => { e.preventDefault(); perDialog(); });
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
    m.style.cssText = `position:fixed;top:${r.bottom + 4}px;${r.left < window.innerWidth / 2 ? `left:${Math.max(8, r.left)}px;right:auto` : `right:${Math.max(8, window.innerWidth - r.right)}px;left:auto`};min-width:${Math.max(180, r.width)}px;z-index:70`;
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
