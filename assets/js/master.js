/* e-planner — Master Program / Kegiatan / Sub Kegiatan (lengkap dengan kode) */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const LVL = { program: 'Program', kegiatan: 'Kegiatan', subkegiatan: 'Sub Kegiatan' };
  const M = { tab: '', q: '', limit: 200 };
  const levelOfKode = (k) => { const n = String(k).split('.').length; return n === 3 ? 'program' : n === 5 ? 'kegiatan' : n === 6 ? 'subkegiatan' : null; };
  const cmpKode = (a, b) => String(a.kode).localeCompare(String(b.kode), 'id', { numeric: true });

  EP.views.master = function (view) {
    const canEdit = EP.canEdit(), list = EP.state.master;
    if (list === null || list === undefined) {
      view.innerHTML = `<div class="card"><div class="card-h"><h3>Master Program / Kegiatan / Sub Kegiatan</h3></div><div class="card-b">
        <p>Tabel master belum dibuat di database. Jalankan SQL berikut sekali di <b>Supabase → SQL Editor</b> (file yang sama ada di repo: <code>supabase/migrasi_master.sql</code>), lalu muat ulang halaman ini.</p>
        <pre id="ms-sql" style="background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;overflow:auto;font-size:12px">${esc(MASTER_SQL)}</pre>
        <button class="btn sm" id="ms-copy">${EP.icon('file')} Salin SQL</button></div></div>`;
      view.querySelector('#ms-copy').onclick = () => { navigator.clipboard.writeText(MASTER_SQL).then(() => EP.toast('SQL disalin')); };
      return;
    }
    const cnt = (l) => list.filter((m) => m.level === l).length;
    view.innerHTML = `<div class="card">
      <div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Master Program / Kegiatan / Sub Kegiatan</h3><div class="spacer"></div>
        <div class="search" style="min-width:240px">${EP.icon('search')}<input class="input" id="ms-q" placeholder="Cari kode / nomenklatur…" value="${esc(M.q)}"></div>
        ${canEdit ? `<button class="btn sm primary" id="ms-add">${EP.icon('plus')} Tambah</button><button class="btn sm" id="ms-imp">${EP.icon('upload')} Impor Excel</button><input type="file" id="ms-file" accept=".xlsx,.xls,.csv" style="display:none">` : ''}
        <button class="btn sm" id="ms-tpl">${EP.icon('download')} ${list.length ? 'Ekspor' : 'Templat'} Excel</button></div>
      <div class="re-tabs" id="ms-tabs">${[['', 'Semua (' + list.length + ')'], ['program', 'Program (' + cnt('program') + ')'], ['kegiatan', 'Kegiatan (' + cnt('kegiatan') + ')'], ['subkegiatan', 'Sub Kegiatan (' + cnt('subkegiatan') + ')']].map(([k, t]) => `<button data-t="${k}" class="${M.tab === k ? 'on' : ''}">${t}</button>`).join('')}
        <span class="re-stat">Dipakai sebagai pilihan Nomenklatur (dan pengisi Kode otomatis) di form Pengisian Cascading dan Renstra.</span></div>
      <div class="tbl-wrap" style="max-height:calc(100vh - 260px)"><table class="tbl"><thead><tr><th style="width:130px">Level</th><th style="width:190px">Kode</th><th>Nomenklatur</th>${canEdit ? '<th style="width:150px"></th>' : ''}</tr></thead><tbody id="ms-body"></tbody></table></div>
      <div class="card-b" id="ms-more" style="text-align:center"></div></div>`;
    const body = view.querySelector('#ms-body'), more = view.querySelector('#ms-more');
    const draw = () => {
      const q = M.q.trim().toLowerCase();
      const rows = list.filter((m) => (!M.tab || m.level === M.tab) && (!q || m.kode.toLowerCase().includes(q) || m.nomenklatur.toLowerCase().includes(q))).sort(cmpKode);
      body.innerHTML = rows.slice(0, M.limit).map((m) => `<tr><td>${LVL[m.level]}</td><td class="mono" style="font-weight:600">${esc(m.kode)}</td><td>${esc(m.nomenklatur)}</td>${canEdit ? `<td style="text-align:right"><button class="btn sm" data-e="${m.id}">${EP.icon('edit')} Edit</button> <button class="icon-btn danger" data-d="${m.id}" title="Hapus">${EP.icon('trash')}</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="4" class="muted" style="padding:24px;text-align:center">${list.length ? 'Tidak ada hasil.' : 'Master masih kosong. Tambah satu per satu atau impor dari Excel (kolom: Kode, Nomenklatur).'}</td></tr>`;
      more.innerHTML = rows.length > M.limit ? `<button class="btn sm" id="ms-more-b">Tampilkan lebih banyak (${rows.length - M.limit} lagi)</button>` : (rows.length ? `<span class="muted">${rows.length} data</span>` : '');
      const mb = view.querySelector('#ms-more-b'); if (mb) mb.onclick = () => { M.limit += 300; draw(); };
    };
    const reload = async () => { await EP.load(); EP.views.master(view); };
    const form = (m) => {
      EP.modal({
        title: m ? 'Edit master' : 'Tambah master',
        body: `<div class="field"><label>Level</label><select class="input" id="ms-lv">${Object.entries(LVL).map(([k, v]) => `<option value="${k}" ${m && m.level === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          <div class="field"><label>Kode</label><input class="input mono" id="ms-kode" value="${esc(m ? m.kode : '')}" placeholder="program 2.11.02 · kegiatan 2.11.02.1.01 · sub 2.11.02.1.01.0001"></div>
          <div class="field"><label>Nomenklatur</label><textarea class="input" id="ms-nom" rows="3">${esc(m ? m.nomenklatur : '')}</textarea></div><div class="err" id="ms-err"></div>`,
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ms-ok">Simpan</button>',
        onMount: (mm) => {
          const $ = (s) => mm.el.querySelector(s);
          $('#ms-kode').addEventListener('input', () => { const l = levelOfKode($('#ms-kode').value.trim()); if (l) $('#ms-lv').value = l; });
          $('#ms-ok').onclick = async () => {
            try { await EP.api('master_save', { id: m && m.id, level: $('#ms-lv').value, kode: $('#ms-kode').value, nomenklatur: $('#ms-nom').value }); mm.close(); EP.toast('Tersimpan'); await reload(); }
            catch (e) { $('#ms-err').textContent = e.message; }
          };
        }
      });
    };
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.e) form(list.find((x) => x.id === +b.dataset.e));
      if (b.dataset.d) { const m = list.find((x) => x.id === +b.dataset.d); if (!confirm(`Hapus master ${m.kode} — ${m.nomenklatur}?`)) return; try { await EP.api('master_delete', { id: m.id }); await reload(); } catch (err) { EP.toast(err.message, true); } }
    });
    view.querySelector('#ms-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; M.tab = b.dataset.t; M.limit = 200; view.querySelectorAll('#ms-tabs [data-t]').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    let tm; view.querySelector('#ms-q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { M.q = e.target.value; M.limit = 200; draw(); }, 200); };
    const add = view.querySelector('#ms-add'); if (add) add.onclick = () => form(null);
    view.querySelector('#ms-tpl').onclick = () => {
      if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat.', true);
      const data = list.length ? list.slice().sort(cmpKode).map((m) => [m.kode, m.nomenklatur, LVL[m.level]]) : [['2.11.02', 'PROGRAM PERENCANAAN LINGKUNGAN HIDUP', 'Program'], ['2.11.02.1.01', 'Perencanaan dan Pengelolaan Lingkungan Hidup', 'Kegiatan'], ['2.11.02.1.01.0001', 'Penyusunan RPPLH', 'Sub Kegiatan']];
      const ws = XLSX.utils.aoa_to_sheet([['Kode', 'Nomenklatur', 'Level (opsional)']].concat(data)); ws['!cols'] = [{ wch: 22 }, { wch: 80 }, { wch: 16 }];
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Master'); XLSX.writeFile(wb, list.length ? 'Master_Program_Kegiatan_Subkegiatan.xlsx' : 'Templat_Master.xlsx');
    };
    const file = view.querySelector('#ms-file'), imp = view.querySelector('#ms-imp');
    if (imp) {
      imp.onclick = () => file.click();
      file.onchange = async () => {
        const f = file.files[0]; if (!f) return; if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat.', true);
        try {
          const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]];
          const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
          const rows = [], seen = new Set(); let skip = 0;
          aoa.forEach((r) => {
            const kode = String(r[0] || '').replace(/\s+/g, ''), nom = String(r[1] || '').trim(), lv = levelOfKode(kode);
            if (!lv || !nom) { if (kode || nom) skip++; return; }
            const key = lv + '|' + kode; if (seen.has(key)) return; seen.add(key);
            rows.push({ level: lv, kode, nomenklatur: nom });
          });
          if (!rows.length) return EP.toast('Tidak ada baris valid. Kolom A = Kode, kolom B = Nomenklatur.', true);
          if (!confirm(`Impor ${rows.length} baris master (${skip} baris dilewati)? Kode yang sudah ada akan diperbarui.`)) return;
          const r = await EP.api('master_import', { rows }); EP.toast(`${r.n} master diimpor`); await reload();
        } catch (e) { EP.toast(e.message, true); } finally { file.value = ''; }
      };
    }
    draw();
  };
  const MASTER_SQL = `create table if not exists public.ep_master (
  id bigint generated always as identity primary key,
  level text not null check (level in ('program','kegiatan','subkegiatan')),
  kode text not null,
  nomenklatur text not null,
  unique (level, kode)
);
alter table public.ep_master enable row level security;
drop policy if exists ep_master_sel on public.ep_master;
create policy ep_master_sel on public.ep_master for select to authenticated using ((select public.ep_role()) is not null);
drop policy if exists ep_master_ins on public.ep_master;
create policy ep_master_ins on public.ep_master for insert to authenticated with check ((select public.ep_role()) in ('admin','editor'));
drop policy if exists ep_master_upd on public.ep_master;
create policy ep_master_upd on public.ep_master for update to authenticated using ((select public.ep_role()) in ('admin','editor')) with check ((select public.ep_role()) in ('admin','editor'));
drop policy if exists ep_master_del on public.ep_master;
create policy ep_master_del on public.ep_master for delete to authenticated using ((select public.ep_role()) in ('admin','editor'));`;
})();
