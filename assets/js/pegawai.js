/* e-planner — Pegawai & pejabat penandatangan (sumber dropdown pada menu PK) */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  EP.views.pegawai = async function (view) {
    if (!Array.isArray(EP.state.pegawai)) return EP.sqlBox(view, 'Pegawai');
    const canEdit = EP.canEdit(), list = EP.state.pegawai.slice().sort((a, b) => a.urutan - b.urutan || a.id - b.id);
    const used = new Map(); (EP.state.pk || []).forEach((p) => [p.p1_pegawai_id, p.p2_pegawai_id].forEach((i) => { if (i) used.set(i, (used.get(i) || 0) + 1); }));
    const rows = list.map((g, i) => `<tr${g.aktif === false ? ' style="opacity:.55"' : ''}><td class="re-c">${i + 1}</td><td><b>${esc(g.nama)}</b></td><td class="mono">${esc(g.nip || '—')}</td><td>${esc(g.pangkat || '—')}</td><td>${esc(g.jabatan)}</td><td class="re-c">${used.get(g.id) || 0}</td><td class="re-c">${g.aktif === false ? 'Nonaktif' : 'Aktif'}</td>
      <td style="white-space:nowrap;text-align:right">${canEdit ? `<button class="icon-btn" data-e="${g.id}" title="Edit">${EP.icon('edit')}</button><button class="icon-btn danger" data-d="${g.id}" title="Hapus">${EP.icon('trash')}</button>` : ''}</td></tr>`).join('');
    view.innerHTML = `<div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Pegawai & Pejabat Penandatangan</h3><div class="spacer"></div>${canEdit ? `<button class="btn sm primary" id="pg-add">${EP.icon('plus')} Tambah pegawai</button>` : ''}</div>
      <div class="card-b" style="padding-top:0"><p class="muted" style="font-size:13px;line-height:1.55;margin:0 0 10px">Data di sini menjadi sumber dropdown pihak pertama/kedua pada menu Perjanjian Kinerja. Mengubah NIP, pangkat/gol, atau jabatan di sini otomatis berlaku pada semua PK yang memakainya (termasuk hasil cetak berikutnya).</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:36px">No</th><th>Nama</th><th>NIP</th><th>Pangkat/Gol</th><th>Jabatan</th><th>Dipakai di PK</th><th>Status</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted" style="text-align:center;padding:26px">Belum ada pegawai.</td></tr>'}</tbody></table></div></div></div>`;
    const find = (id) => list.find((g) => g.id === +id);
    const form = (g) => {
      const c = g || { urutan: list.length + 1, aktif: true };
      const inp = (id, lbl, v, ph) => `<div class="field"><label>${lbl}</label><input class="input" id="${id}" value="${esc(v || '')}" placeholder="${esc(ph || '')}"></div>`;
      EP.modal({
        title: g ? 'Edit pegawai' : 'Tambah pegawai',
        body: `<div class="grid2">${inp('g-n', 'Nama lengkap (beserta gelar)', c.nama)}${inp('g-nip', 'NIP', c.nip, '18 digit')}${inp('g-pg', 'Pangkat/Gol', c.pangkat, 'mis. Penata Tingkat I (III/d)')}${inp('g-jb', 'Jabatan', c.jabatan, 'mis. Kepala Bidang Tata Lingkungan')}</div>
          <div class="grid2"><div class="field"><label>Urutan</label><input class="input mono" id="g-ur" type="number" value="${c.urutan || 0}"></div><div class="field"><label>Status</label><select class="input" id="g-ak"><option value="1">Aktif</option><option value="0"${c.aktif === false ? ' selected' : ''}>Nonaktif (tidak muncul di dropdown PK)</option></select></div></div><div class="err" id="g-e"></div>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="g-ok">Simpan</button>',
        onMount: (m) => {
          const $ = (s) => m.el.querySelector(s);
          $('#g-ok').onclick = async () => {
            const b = $('#g-ok'); b.disabled = true;
            try { await EP.api('pegawai_save', { id: g && g.id, nama: $('#g-n').value, nip: $('#g-nip').value, pangkat: $('#g-pg').value, jabatan: $('#g-jb').value, urutan: $('#g-ur').value, aktif: $('#g-ak').value === '1' }); m.close(); EP.toast('Pegawai tersimpan'); await EP.refresh(); }
            catch (err) { $('#g-e').textContent = err.message; b.disabled = false; }
          };
        }
      });
    };
    const add = view.querySelector('#pg-add'); if (add) add.onclick = () => form(null);
    view.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.e) form(find(b.dataset.e));
      if (b.dataset.d) {
        const g = find(b.dataset.d), n = used.get(g.id) || 0;
        if (confirm(`Hapus ${g.nama}?${n ? `\nDipakai pada ${n} PK; data tanda tangan di PK tersebut tetap tersimpan sebagai salinan teks.` : ''}`)) { try { await EP.api('pegawai_delete', { id: g.id }); EP.toast('Pegawai dihapus'); await EP.refresh(); } catch (err) { EP.toast(err.message, true); } }
      }
    });
  };
})();
