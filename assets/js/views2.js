/* e-planner — Kelola Pengguna, Ganti Kata Sandi, Impor Rencana Aksi (dipisah dari views.js) */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;

  /* ===================== KELOLA PENGGUNA ===================== */
  EP.views.pengguna = async function (view) {
    view.innerHTML = `
      <div style="display:grid;gap:16px">
        <div class="card"><div class="card-h"><h3>Pengguna</h3><div class="spacer"></div><span class="muted" style="font-size:12.5px">Pengguna mendaftar sendiri lewat halaman masuk → admin mengaktifkan &amp; memberi peran di sini.</span></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Email</th><th>Nama</th><th>Jabatan</th><th>Peran</th><th>Status</th><th>Login terakhir</th><th></th></tr></thead><tbody id="u-body"><tr><td colspan="7" class="muted">Memuat…</td></tr></tbody></table></div>
        </div>

        <div class="card"><div class="card-h"><h3>Log aktivitas (200 terakhir)</h3></div>
          <div class="tbl-wrap" style="max-height:340px"><table class="tbl"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Detail</th></tr></thead><tbody id="l-body"></tbody></table></div>
        </div>
      </div>`;
    const userForm = (u) => EP.modal({
      title: u ? 'Edit pengguna' : 'Tambah pengguna', size: 'sm',
      body: `<div class="field"><label>Email</label><input class="input" id="u-un" value="${esc(u ? u.username : '')}" readonly></div>
        <div class="field"><label>Nama lengkap</label><input class="input" id="u-nm" value="${esc(u ? u.nama : '')}"></div>
        <div class="field"><label>Jabatan</label><input class="input" id="u-jb" value="${esc(u ? u.jabatan || '' : '')}"></div>
        <div class="grid2"><div class="field"><label>Peran</label><select class="input" id="u-rl">${Object.entries(EP.ROLE).map(([k, v]) => `<option value="${k}" ${u && u.role === k ? 'selected' : (!u && k === 'editor' ? 'selected' : '')}>${v}</option>`).join('')}</select></div>
        <div class="field"><label>Status</label><select class="input" id="u-ak"><option value="1">Aktif</option><option value="0" ${u && !+u.aktif ? 'selected' : ''}>Nonaktif</option></select></div></div>
        <div class="err" id="u-err"></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="u-save">Simpan</button>`,
      onMount: (m) => {
        m.el.querySelector('#u-save').onclick = async () => {
          try {
            await EP.api('user_save', { id: u ? u.id : 0, username: m.el.querySelector('#u-un').value, nama: m.el.querySelector('#u-nm').value, jabatan: m.el.querySelector('#u-jb').value, role: m.el.querySelector('#u-rl').value, aktif: m.el.querySelector('#u-ak').value === '1' });
            m.close(); EP.toast('Pengguna disimpan'); loadUsers();
          } catch (e) { m.el.querySelector('#u-err').textContent = e.message; }
        };
      }
    });
    let users = [];
    const loadUsers = async () => {
      try {
        users = (await EP.api('users')).users;
        EP.$('#u-body').innerHTML = users.map((u) => `<tr><td class="mono">${esc(u.username)}</td><td>${esc(u.nama)}</td><td>${esc(u.jabatan || '–')}</td><td>${EP.ROLE[u.role]}</td><td>${+u.aktif ? '<span class="tag" style="background:#E7F7EF;color:#0E7A4F">Aktif</span>' : '<span class="tag">Nonaktif</span>'}</td><td class="muted">${esc(u.last_login || '–')}</td>
          <td><div class="row-actions"><button class="icon-btn" data-ue="${u.id}">${EP.icon('edit')}</button>${u.id !== EP.state.user.id && +u.aktif ? `<button class="icon-btn danger" data-ud="${u.id}" title="Nonaktifkan">${EP.icon('x')}</button>` : ''}</div></td></tr>`).join('');
        const log = (await EP.api('log')).log;
        EP.$('#l-body').innerHTML = log.map((l) => `<tr><td class="mono muted" style="white-space:nowrap">${esc(l.at)}</td><td>${esc(l.username || '–')}</td><td>${esc(l.aksi)}</td><td class="muted">${esc(l.detail || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Belum ada aktivitas.</td></tr>';
      } catch (e) { EP.toast(e.message, true); }
    };
    EP.$('#u-body').addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const u = users.find((x) => String(x.id) === String(b.dataset.ue || b.dataset.ud));
      if (b.dataset.ue) userForm(u);
      else if (confirm(`Nonaktifkan pengguna ${u.username}?`)) { try { await EP.api('user_delete', { id: u.id }); loadUsers(); } catch (err) { EP.toast(err.message, true); } }
    });
    loadUsers();
  };

  EP.views.password = function () {
    EP.modal({
      title: 'Ganti kata sandi', size: 'sm',
      body: `<div class="field"><label>Kata sandi lama</label><input class="input" id="p-old" type="password" autocomplete="current-password"></div>
        <div class="field"><label>Kata sandi baru</label><input class="input" id="p-new" type="password" autocomplete="new-password"><span class="hint">Minimal 8 karakter.</span></div>
        <div class="field"><label>Ulangi kata sandi baru</label><input class="input" id="p-new2" type="password" autocomplete="new-password"></div><div class="err" id="p-err"></div>`,
      foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="p-save">Simpan</button>`,
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s);
        $('#p-save').onclick = async () => {
          if ($('#p-new').value !== $('#p-new2').value) { $('#p-err').textContent = 'Konfirmasi kata sandi tidak sama.'; return; }
          try { await EP.api('password', { lama: $('#p-old').value, baru: $('#p-new').value }); m.close(); EP.toast('Kata sandi diganti'); }
          catch (e) { $('#p-err').textContent = e.message; }
        };
      }
    });
  };

  /* ===================== IMPOR RENAKSI (.xlsx) ===================== */
  // Kolom: No | Sub Kegiatan | Indikator Sub Kegiatan | Kinerja Sub Kegiatan | (kolom E–G diabaikan) | No. RA | Rencana Aksi | Indikator RA | Target | DSSD
  EP.parseRenaksi = function (wb) {
    const name = wb.SheetNames.find((n) => /renaksi/i.test(n)) || wb.SheetNames[0];
    const ws = wb.Sheets[name], ref = XLSX.utils.decode_range(ws['!ref']);
    const cell = (r, c) => { const x = ws[XLSX.utils.encode_cell({ r, c })]; return x ? String(x.w != null ? x.w : x.v).trim() : ''; };
    let head = -1;
    for (let r = ref.s.r; r <= Math.min(ref.e.r, 15) && head < 0; r++) if (/sub\s*kegiatan/i.test(cell(r, 1)) && /rencana\s*aksi/i.test(cell(r, 8))) head = r;
    if (head < 0) throw new Error('Header tidak dikenali. Pastikan kolom B = "Sub Kegiatan" dan kolom I = "Rencana Aksi" seperti format RENAKSI.');
    const subs = []; let cur = null;
    for (let r = head + 1; r <= ref.e.r; r++) {
      const v = (c) => cell(r, c);
      if (v(1)) { cur = { nama: v(1), ind: v(2), kin: v(3), ras: [] }; subs.push(cur); }
      if (!cur) continue;
      if (v(8) || v(9)) cur.ras.push({ no: v(7), ra: v(8), ind: v(9), target: v(10), dssd: v(11) });
    }
    return { sheet: name, subs };
  };
  EP.importRenaksi = async function (file) {
    if (!file) return;
    if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat, coba lagi sebentar.', true);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const { sheet, subs } = EP.parseRenaksi(wb);
      const nRa = subs.reduce((a, s) => a + s.ras.length, 0);
      const N = EP.normName;
      const subMap = new Map(); EP.flat((n) => n.level === 'subkegiatan').forEach((n) => subMap.set(N(n.nomenklatur || EP.title(n)), n));
      const keg = EP.flat((n) => n.level === 'kegiatan');
      const mst = EP.state.master || [];
      subs.forEach((x) => {
        x.node = subMap.get(N(x.nama)) || null; x.kode = null; x.parent = null;
        const mm = mst.find((m) => m.level === 'subkegiatan' && N(m.nomenklatur) === N(x.nama));
        if (mm) { x.kode = mm.kode; const pk = mm.kode.split('.').slice(0, 5).join('.'); const kg = keg.find((k) => k.kode === pk); if (kg) x.parent = kg.id; }
      });
      const fresh = subs.filter((x) => !x.node), matched = subs.length - fresh.length;
      const opts = (sel) => `<option value="">— pilih kegiatan induk —</option>${keg.map((k) => `<option value="${k.id}"${sel === k.id ? ' selected' : ''}>${esc((k.kode || '') + ' – ' + (k.nomenklatur || ''))}</option>`).join('')}`;
      EP.modal({
        title: 'Impor RENAKSI (sub kegiatan, indikator, kinerja, rencana aksi)',
        body: `<p style="margin-top:0">Lembar <b>${esc(sheet)}</b>: <b>${subs.length}</b> sub kegiatan, <b>${nRa}</b> rencana aksi.</p>
          <div class="field"><label>Tahun target</label><select class="input" id="ri-y" style="max-width:160px">${EP.years().map((y) => `<option ${y === EP.state.year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
          <p class="muted" style="font-size:13px;line-height:1.5"><b>${matched}</b> sub kegiatan sudah ada: kinerja dan indikator sub kegiatan diperbarui, rencana aksi lamanya <b>diganti</b> dengan isi file.${fresh.length ? ` <b>${fresh.length}</b> belum ada: pilih kegiatan induknya di bawah (yang dikosongkan dilewati).` : ''}</p>
          ${fresh.length ? `<div style="max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table class="tbl" style="font-size:12.5px"><thead><tr><th>Sub kegiatan baru</th><th style="min-width:300px">Kegiatan induk</th></tr></thead><tbody>${fresh.map((x, i) => `<tr><td>${esc(x.nama)}${x.kode ? `<div class="muted">${esc(x.kode)}</div>` : ''}</td><td><select class="input ri-par" data-i="${i}">${opts(x.parent)}</select></td></tr>`).join('')}</tbody></table></div>` : ''}
          <div class="err" id="ri-err"></div>`,
        foot: `<button class="btn" data-close>Batal</button><button class="btn primary" id="ri-go">Impor</button>`,
        onMount: (m) => {
          m.el.querySelectorAll('.ri-par').forEach((sel) => sel.addEventListener('change', () => { fresh[+sel.dataset.i].parent = sel.value ? +sel.value : null; }));
          m.el.querySelector('#ri-go').onclick = async (ev) => {
            const btn = ev.target, tahun = m.el.querySelector('#ri-y').value;
            btn.disabled = true;
            try {
              const todo = subs.filter((x) => x.node || x.parent), skipped = subs.length - todo.length;
              if (!todo.length) throw new Error('Tidak ada sub kegiatan yang dapat diimpor. Pilih kegiatan induk untuk yang baru.');
              let i = 0; const items = [];
              for (const x of todo) {
                btn.textContent = `Menyimpan sub kegiatan ${++i}/${todo.length}…`;
                let node = x.node, id;
                if (node) {
                  id = node.id;
                  if (x.kin && x.kin !== node.kinerja) await EP.api('node_save', { id, level: node.level, parent_id: node.parent_id, kode: node.kode, nomenklatur: node.nomenklatur, kinerja: x.kin, pj: node.pj, pagu: node.pagu, urutan: node.urutan, catatan: node.catatan });
                } else {
                  const par = EP.model.byId.get(x.parent);
                  const r = await EP.api('node_save', { level: 'subkegiatan', parent_id: x.parent, kode: x.kode || '', nomenklatur: x.nama, kinerja: x.kin || x.nama, pagu: {}, urutan: par ? par.children.length + 1 : 1 });
                  id = r.id;
                }
                if (x.ind) {
                  const ex = node && node.inds.find((q) => N(q.nama) === N(x.ind));
                  if (ex) { if (ex.nama !== x.ind) await EP.api('ind_save', { id: ex.id, node_id: id, nama: x.ind, satuan: ex.satuan, jenis: ex.jenis, baseline: ex.baseline, targets: ex.targets || {}, formula: ex.formula, sumber_data: ex.sumber_data, urutan: ex.urutan }); }
                  else await EP.api('ind_save', { node_id: id, nama: x.ind, jenis: 'output', targets: {}, urutan: node ? node.inds.length + 1 : 1 });
                }
                items.push(Object.assign({}, x, { sid: id }));
              }
              btn.textContent = 'Menyimpan rencana aksi…';
              const r = await EP.api('import_renaksi', { tahun, subs: items.map((x) => Object.assign({}, x, { node: undefined })), ids: items.map((x) => x.sid) });
              m.close(); EP.tree.st.initDone = false;
              EP.toast(`Impor selesai: ${r.matched} sub kegiatan, ${r.ra} rencana aksi${skipped ? ` · ${skipped} dilewati` : ''}`);
              await EP.refresh();
            } catch (e) { m.el.querySelector('#ri-err').textContent = e.message; btn.disabled = false; btn.textContent = 'Impor'; await EP.refresh(); }
          };
        }
      });
    } catch (e) { EP.toast(e.message || 'Berkas tidak dapat dibaca.', true); }
  };
})();
