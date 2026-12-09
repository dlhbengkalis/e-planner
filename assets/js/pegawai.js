/* e-planner — Pegawai & pejabat penandatangan (data ASN; sumber dropdown pada menu PK) */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const S = { q: '', unit: '' };
  const TXT = ['nama', 'nip', 'pangkat', 'golongan', 'jabatan', 'sub_unit', 'no_hp', 'email', 'ket'];

  // Baca Excel data ASN (kolom: NAMA LENGKAP, NIP, Pangkat, Golongan, JABATAN, SUB UNIT KERJA, NO. HP, EMAIL, KET)
  async function readXlsx(file) {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]], rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
    const hi = rows.findIndex((r) => r.some((c) => /nama/i.test(String(c))) && r.some((c) => /nip/i.test(String(c))));
    if (hi < 0) throw new Error('Baris judul tidak ditemukan (butuh kolom NAMA dan NIP).');
    const idx = (re) => rows[hi].findIndex((c) => re.test(String(c).trim()));
    const c = { nama: idx(/^nama/i), nip: idx(/^nip/i), pangkat: idx(/^pangkat/i), golongan: idx(/^gol/i), jabatan: idx(/^jabatan/i), sub_unit: idx(/sub unit|unit kerja/i), no_hp: idx(/hp|telepon|telp/i), email: idx(/e-?mail/i), ket: idx(/^ket/i) };
    const g = (r, k) => (c[k] >= 0 ? String(r[c[k]] == null ? '' : r[c[k]]).replace(/\s+/g, ' ').trim() : '');
    return rows.slice(hi + 1).map((r, i) => ({ nama: g(r, 'nama'), nip: g(r, 'nip').replace(/\s/g, ''), pangkat: g(r, 'pangkat'), golongan: g(r, 'golongan'), jabatan: g(r, 'jabatan'), sub_unit: g(r, 'sub_unit'), no_hp: g(r, 'no_hp'), email: g(r, 'email'), ket: g(r, 'ket'), urutan: i + 1 })).filter((r) => r.nama);
  }

  EP.views.pegawai = async function (view) {
    if (!Array.isArray(EP.state.pegawai)) return EP.sqlBox(view, 'Pegawai');
    const canEdit = EP.canEdit(), all = EP.state.pegawai.slice().sort((a, b) => a.urutan - b.urutan || a.id - b.id);
    const hasCols = !all.length || 'sub_unit' in all[0];
    if (!hasCols) return EP.sqlBox(view, 'Pegawai');
    const used = new Map(); (EP.state.pk || []).forEach((p) => [p.p1_pegawai_id, p.p2_pegawai_id].forEach((i) => { if (i) used.set(i, (used.get(i) || 0) + 1); }));
    const units = [...new Set(all.map((g) => g.sub_unit).filter(Boolean))];
    view.innerHTML = `<div class="card"><div class="sp-bar"><div class="sp-search">${EP.icon('search')}<input id="pg-q" placeholder="Cari nama / NIP / jabatan…" value="${esc(S.q)}"></div>
        <select class="input" id="pg-u" style="max-width:300px"><option value="">Semua sub unit kerja</option>${units.map((u) => `<option${u === S.unit ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select>
        <span class="muted" id="pg-n" style="font-size:12.5px"></span><div class="grow"></div>
        ${canEdit ? `<label class="btn sm" title="Impor data ASN dari Excel (cocok berdasarkan NIP)" style="cursor:pointer">${EP.icon('upload')} Impor Excel<input type="file" id="pg-imp" accept=".xlsx,.xls" hidden></label><button class="sp-primary" id="pg-add">${EP.icon('plus')} Pegawai</button>` : ''}</div>
      <div class="re-tabs"><span class="re-stat" style="margin-left:0">Sumber dropdown pihak pertama/kedua pada menu Perjanjian Kinerja. Mengubah NIP, pangkat/gol, atau jabatan di sini otomatis berlaku pada PK yang memakainya. Data pribadi (NIP, HP, email) hanya tersimpan di database, tidak di repositori.</span></div>
      <div class="sp-wrap"><table class="sp-tbl"><thead><tr><th class="c" style="width:44px">No</th><th>Nama</th><th>NIP</th><th>Pangkat</th><th class="c">Gol.</th><th>Jabatan</th><th>Sub Unit Kerja</th><th>No. HP</th><th>Email</th><th>Ket</th><th class="c">PK</th><th class="c">Status</th><th class="sp-act"></th></tr></thead><tbody id="pg-b"></tbody></table></div></div>`;
    const body = view.querySelector('#pg-b');
    const draw = () => {
      const q = S.q.trim().toLowerCase();
      const list = all.filter((g) => (!S.unit || g.sub_unit === S.unit) && (!q || [g.nama, g.nip, g.jabatan, g.sub_unit, g.pangkat].some((x) => x && String(x).toLowerCase().includes(q))));
      view.querySelector('#pg-n').textContent = `${list.length} dari ${all.length} pegawai`;
      body.innerHTML = list.map((g, i) => `<tr${g.aktif === false ? ' style="opacity:.55"' : ''}><td class="c">${i + 1}</td><td><b>${esc(g.nama)}</b></td><td style="white-space:nowrap">${esc(g.nip || '—')}</td><td>${esc(g.pangkat || '—')}</td><td class="c">${esc(g.golongan || '—')}</td><td style="min-width:240px">${esc(g.jabatan)}</td><td style="min-width:200px">${esc(g.sub_unit || '—')}</td><td style="white-space:nowrap">${esc(g.no_hp || '—')}</td><td>${esc(g.email || '—')}</td><td>${esc(g.ket || '')}</td><td class="c">${used.get(g.id) || 0}</td><td class="c">${g.aktif === false ? 'Nonaktif' : 'Aktif'}</td>
        <td class="sp-act">${canEdit ? `<button class="sp-ab" data-e="${g.id}" title="Edit">${EP.icon('edit')}</button><button class="sp-ab del" data-d="${g.id}" title="Hapus">${EP.icon('trash')}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="13" class="re-empty">Belum ada pegawai.</td></tr>';
    };
    draw();
    const find = (id) => all.find((g) => g.id === +id);
    const form = (g) => {
      const c = g || { urutan: all.length + 1, aktif: true };
      const inp = (id, lbl, v, ph) => `<div class="field"><label>${lbl}</label><input class="input" id="${id}" value="${esc(v || '')}" placeholder="${esc(ph || '')}"></div>`;
      EP.modal({
        title: g ? 'Edit pegawai' : 'Tambah pegawai', size: 'lg',
        body: `<div class="grid2">${inp('g-nama', 'Nama lengkap (beserta gelar)', c.nama)}${inp('g-nip', 'NIP', c.nip, '18 digit')}${inp('g-pangkat', 'Pangkat', c.pangkat, 'mis. Penata Tingkat I')}${inp('g-golongan', 'Golongan', c.golongan, 'mis. III/d')}</div>
          <div class="grid2">${inp('g-jabatan', 'Jabatan', c.jabatan, 'mis. Kepala Bidang Tata Lingkungan')}${inp('g-sub_unit', 'Sub unit kerja', c.sub_unit)}${inp('g-no_hp', 'No. HP', c.no_hp)}${inp('g-email', 'Email', c.email)}</div>
          <div class="grid3">${inp('g-ket', 'Keterangan', c.ket)}<div class="field"><label>Urutan</label><input class="input mono" id="g-urutan" type="number" value="${c.urutan || 0}"></div><div class="field"><label>Status</label><select class="input" id="g-aktif"><option value="1">Aktif</option><option value="0"${c.aktif === false ? ' selected' : ''}>Nonaktif (tidak muncul di dropdown PK)</option></select></div></div><div class="err" id="g-e"></div>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="g-ok">Simpan</button>',
        onMount: (m) => {
          const $ = (s) => m.el.querySelector(s);
          $('#g-ok').onclick = async () => {
            const b = $('#g-ok'); b.disabled = true;
            const body = { id: g && g.id, urutan: $('#g-urutan').value, aktif: $('#g-aktif').value === '1' }; TXT.forEach((k) => { body[k] = $('#g-' + k).value; });
            try { await EP.api('pegawai_save', body); m.close(); EP.toast('Pegawai tersimpan'); await EP.refresh(); }
            catch (err) { $('#g-e').textContent = err.message; b.disabled = false; }
          };
        }
      });
    };
    const add = view.querySelector('#pg-add'); if (add) add.onclick = () => form(null);
    view.querySelector('#pg-q').oninput = (e) => { S.q = e.target.value; draw(); };
    view.querySelector('#pg-u').onchange = (e) => { S.unit = e.target.value; draw(); };
    const imp = view.querySelector('#pg-imp');
    if (imp) imp.onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const rows = await readXlsx(f);
        if (!confirm(`Impor ${rows.length} pegawai dari "${f.name}"? Data dengan NIP/nama yang sama diperbarui, selebihnya ditambahkan.`)) return;
        const r = await EP.api('pegawai_import', { rows });
        EP.toast(`${r.baru} ditambahkan, ${r.diperbarui} diperbarui`); await EP.refresh();
      } catch (err) { EP.toast(err.message, true); }
    };
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.e) form(find(b.dataset.e));
      if (b.dataset.d) {
        const g = find(b.dataset.d), n = used.get(g.id) || 0;
        if (confirm(`Hapus ${g.nama}?${n ? `\nDipakai pada ${n} PK; data tanda tangan di PK tersebut tetap tersimpan sebagai salinan teks.` : ''}`)) { try { await EP.api('pegawai_delete', { id: g.id }); EP.toast('Pegawai dihapus'); await EP.refresh(); } catch (err) { EP.toast(err.message, true); } }
      }
    });
  };
})();
