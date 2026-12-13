/* e-planner — Master Program / Kegiatan / Sub Kegiatan (lengkap dengan kode) */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const LVL = { program: 'Program', kegiatan: 'Kegiatan', subkegiatan: 'Sub Kegiatan' };
  const M = { tab: '', q: '', limit: Infinity };
  const levelOfKode = (k) => { const n = String(k).split('.').length; return n === 3 ? 'program' : n === 5 ? 'kegiatan' : n === 6 ? 'subkegiatan' : null; };
  const cmpKode = (a, b) => String(a.kode).localeCompare(String(b.kode), 'id', { numeric: true });
  const JENIS = { impact: 'Dampak', outcome: 'Outcome', output: 'Output' };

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
        <select class="input" id="ms-lvf" style="width:170px"><option value=""${M.tab === '' ? ' selected' : ''}>Semua (${list.length})</option>${[['program', 'Program'], ['kegiatan', 'Kegiatan'], ['subkegiatan', 'Sub Kegiatan']].map(([k, t]) => `<option value="${k}"${M.tab === k ? ' selected' : ''}>${t} (${cnt(k)})</option>`).join('')}</select>
        <div class="search" style="min-width:240px">${EP.icon('search')}<input class="input" id="ms-q" placeholder="Cari kode / nama / indikator…" value="${esc(M.q)}"></div>
        ${canEdit ? `<button class="btn sm primary" id="ms-add">${EP.icon('plus')} Tambah</button>` : ''}</div>
      <div class="tbl-wrap" style="max-height:calc(100vh - 260px)"><table class="tbl ms-tbl"><thead><tr><th style="width:140px">Level</th><th style="width:170px">Kode</th><th>Nama Program/Kegiatan/Sub Kegiatan</th></tr></thead><tbody id="ms-body"></tbody></table></div>
      <div class="card-b" id="ms-more" style="text-align:center"></div></div>`;
    const body = view.querySelector('#ms-body'), more = view.querySelector('#ms-more');
    const hit = (m, q) => [m.kode, m.nomenklatur, m.kinerja, ...(m.inds || []).map((i) => i.nama)].some((x) => x && String(x).toLowerCase().includes(q));
    const draw = () => {
      const q = M.q.trim().toLowerCase();
      const rows = list.filter((m) => (!M.tab || m.level === M.tab) && (!q || hit(m, q))).sort(cmpKode);
      body.innerHTML = rows.slice(0, M.limit).map((m) => `<tr><td><span class="md-pill" data-e="${m.id}" style="--c:${EP.LEVEL_COLOR[m.level]};cursor:pointer" title="${canEdit ? 'Edit' : 'Lihat'}${(m.inds || []).length ? ' · ' + (m.inds || []).length + ' indikator' : ''}">${esc(LVL[m.level])}</span></td><td class="mono" style="font-weight:600">${esc(m.kode)}</td><td>${esc(m.nomenklatur)}</td></tr>`).join('') || `<tr><td colspan="3" class="muted" style="padding:24px;text-align:center">${list.length ? 'Tidak ada hasil.' : 'Master masih kosong. Klik Tambah untuk mengisi.'}</td></tr>`;
      more.innerHTML = rows.length > M.limit ? `<button class="btn sm" id="ms-more-b">Tampilkan lebih banyak (${rows.length - M.limit} lagi)</button>` : (rows.length ? `<span class="muted">${rows.length} data</span>` : '');
      const mb = view.querySelector('#ms-more-b'); if (mb) mb.onclick = () => { M.limit += 300; draw(); };
    };
    const reload = async () => { await EP.load(); EP.views.master(view); };
    const jenisOpt = (v) => `<option value="">–</option>${Object.entries(JENIS).map(([k, t]) => `<option value="${k}"${v === k ? ' selected' : ''}>${t}</option>`).join('')}`;
    const indHtml = (i, k) => `<div class="ms-ind" data-k="${k}">
        <div class="ms-ind-h"><span class="ms-no">${k + 1}.</span><textarea class="input" data-f="nama" rows="2" placeholder="Nama indikator">${esc(i.nama || '')}</textarea><button type="button" class="icon-btn danger" data-rm="${k}" title="Hapus indikator">${EP.icon('trash')}</button></div>
        <div class="ms-ind-g">
          <div class="field"><label>Satuan</label><input class="input" data-f="satuan" placeholder="%, dokumen…" value="${esc(i.satuan || '')}"></div>
          <div class="field"><label>Jenis</label><select class="input" data-f="jenis">${jenisOpt(i.jenis || '')}</select></div>
          <div class="field"><label>Formulasi</label><textarea class="input ms-fml" data-f="formula" rows="2">${esc(i.formula || '')}</textarea></div>
        </div></div>`;
    const form = (m) => {
      const inds = m ? (m.inds || []).map((i) => ({ ...i })) : [];
      EP.modal({
        title: m ? (canEdit ? 'Edit master' : 'Detail master') : 'Tambah master',
        body: `<div class="ms-form">
          <div class="ms-row" style="grid-template-columns:1fr"><div class="field" style="display:none"><label>Level</label><select class="input" id="ms-lv">${Object.entries(LVL).map(([k, v]) => `<option value="${k}" ${m && m.level === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
            <div class="field"><label>Kode</label><input class="input mono" id="ms-kode" value="${esc(m ? m.kode : '')}" placeholder="program 2.11.02 · kegiatan 2.11.02.1.01 · sub 2.11.02.1.01.0001"></div></div>
          <div class="field"><label id="ms-nomlbl">Nama Program</label><textarea class="input" id="ms-nom" rows="2">${esc(m ? m.nomenklatur : '')}</textarea></div>
          <div class="field"><label>Kinerja</label><textarea class="input" id="ms-kin" rows="2" placeholder="Pernyataan kinerja (hasil yang ingin dicapai)">${esc(m ? m.kinerja || '' : '')}</textarea></div>
          <div class="ms-sec">Indikator</div>
          <div id="ms-inds"></div>
          ${canEdit ? `<button type="button" class="btn sm" id="ms-addind">${EP.icon('plus')} Tambah indikator</button>` : ''}
          <div class="err" id="ms-err"></div></div>`,
        foot: canEdit ? `${m ? `<button class="btn danger-solid" id="ms-del">${EP.icon('trash')} Hapus</button>` : ''}<span style="flex:1"></span><button class="btn" data-close>Batal</button><button class="btn primary" id="ms-ok">Simpan</button>` : '<button class="btn" data-close>Tutup</button>',
        onMount: (mm) => {
          const $ = (s) => mm.el.querySelector(s);
          const box = $('#ms-inds');
          const readInds = () => box.querySelectorAll('.ms-ind').forEach((el) => { const i = inds[+el.dataset.k]; el.querySelectorAll('[data-f]').forEach((f) => (i[f.dataset.f] = f.value)); });
          const drawInds = () => {
            box.innerHTML = inds.map(indHtml).join('') || '<p class="muted" style="margin:0 0 8px;font-size:13px">Belum ada indikator.</p>';
            if (!canEdit) mm.el.querySelectorAll('.ms-form input,.ms-form select,.ms-form textarea,.ms-form [data-rm]').forEach((x) => { x.disabled = true; });
          };
          drawInds();
          box.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; readInds(); inds.splice(+b.dataset.rm, 1); drawInds(); });
          const ai = $('#ms-addind'); if (ai) ai.onclick = () => { readInds(); inds.push({ nama: '', satuan: '', jenis: '', formula: '' }); drawInds(); const all = box.querySelectorAll('[data-f="nama"]'); all[all.length - 1].focus(); };
          const updLbl = () => { $('#ms-nomlbl').textContent = 'Nama ' + (LVL[$('#ms-lv').value] || 'Program'); }; updLbl();
          $('#ms-kode').addEventListener('input', () => { const l = levelOfKode($('#ms-kode').value.trim()); if (l) $('#ms-lv').value = l; updLbl(); });
          const ok = $('#ms-ok');
          if (ok) ok.onclick = async () => {
            readInds();
            if (inds.some((i) => !String(i.nama || '').trim() && (i.satuan || i.jenis || i.formula))) { $('#ms-err').textContent = 'Nama indikator tidak boleh kosong (hapus baris yang tidak dipakai).'; return; }
            ok.disabled = true;
            try { const id = await EP.api('master_save', { id: m && m.id, level: $('#ms-lv').value, kode: $('#ms-kode').value, nomenklatur: $('#ms-nom').value, pj: m ? m.pj || '' : '', inds: inds.filter((i) => String(i.nama || '').trim()) }).then((r) => r.id || (m && m.id)); const kin = $('#ms-kin').value.trim() || null; if (id && kin !== ((m && m.kinerja) || null)) { const { error } = await EP.sb.from('ep_master').update({ kinerja: kin }).eq('id', id); if (error) throw new Error(error.message); } mm.close(); EP.toast('Tersimpan'); await reload(); }
            catch (e) { $('#ms-err').textContent = e.message; ok.disabled = false; }
          };
          const del = $('#ms-del');
          if (del) del.onclick = async () => {
            if (!confirm(`Hapus master ${m.kode} — ${m.nomenklatur}${(m.inds || []).length ? ` beserta ${m.inds.length} indikatornya` : ''}? Tidak dapat dibatalkan.`)) return;
            try { await EP.api('master_delete', { id: m.id }); mm.close(); EP.toast('Dihapus'); await reload(); } catch (err) { $('#ms-err').textContent = err.message; }
          };
        }
      });
    };
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-e]'); if (!b) return;
      form(list.find((x) => x.id === +b.dataset.e));
    });
    view.querySelector('#ms-lvf').addEventListener('change', (e) => { M.tab = e.target.value; M.limit = Infinity; draw(); });
    let tm; view.querySelector('#ms-q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { M.q = e.target.value; M.limit = Infinity; draw(); }, 200); };
    const add = view.querySelector('#ms-add'); if (add) add.onclick = () => form(null);
    // dibuka dari klik kode di Input Renstra/Renja: tampilkan baris kode itu dan langsung buka editornya
    if (EP.masterOpen) { const kd = EP.masterOpen; EP.masterOpen = null; const row = list.find((x) => x.kode === kd); M.tab = ''; M.q = kd; M.limit = Infinity; view.querySelector('#ms-q').value = kd; view.querySelector('#ms-lvf').value = ''; draw(); if (row) { form(row); const back = EP.masterReturn, root = document.querySelector('#modal-root'); EP.masterReturn = null; if (back && root && root.childElementCount) { const mo = new MutationObserver(() => { if (root.childElementCount) return; mo.disconnect(); if (location.hash.replace(/^#\/?/, '').split('?')[0] === 'master') location.hash = back; }); mo.observe(root, { childList: true }); } } else EP.toast('Kode ' + kd + ' belum ada di Master Nomenklatur.', true); }
    const HEAD = ['Kode', 'Nomenklatur', 'Level (opsional)', 'Penanggung Jawab', 'Indikator', 'Satuan', 'Jenis (Dampak/Outcome/Output)', 'Formula / Cara Ukur'];
    const tplB = view.querySelector('#ms-tpl'); if (tplB) tplB.onclick = () => {
      if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat.', true);
      const data = [];
      if (list.length) list.slice().sort(cmpKode).forEach((m) => { const a = (m.inds || []).length ? m.inds : [null]; a.forEach((i, k) => data.push([m.kode, k ? '' : m.nomenklatur, k ? '' : LVL[m.level], k ? '' : m.pj || '', i ? i.nama : '', i ? i.satuan || '' : '', i && i.jenis ? JENIS[i.jenis] : '', i ? i.formula || '' : ''])); });
      else data.push(['2.11.02', 'PROGRAM PERENCANAAN LINGKUNGAN HIDUP', 'Program', 'Kepala Bidang Tata Lingkungan', 'Indeks Kualitas Lingkungan Hidup', 'indeks', 'Outcome', 'Rata-rata tertimbang IKA, IKU, IKL'], ['2.11.02.1.01', 'Perencanaan dan Pengelolaan Lingkungan Hidup', 'Kegiatan', '', '', '', '', ''], ['2.11.02.1.01.0001', 'Penyusunan RPPLH', 'Sub Kegiatan', '', 'Jumlah dokumen RPPLH', 'dokumen', 'Output', 'Jumlah dokumen yang ditetapkan']);
      const ws = XLSX.utils.aoa_to_sheet([HEAD].concat(data)); ws['!cols'] = [{ wch: 22 }, { wch: 70 }, { wch: 14 }, { wch: 32 }, { wch: 50 }, { wch: 12 }, { wch: 14 }, { wch: 50 }];
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Master'); XLSX.writeFile(wb, list.length ? 'Master_Program_Kegiatan_Subkegiatan.xlsx' : 'Templat_Master.xlsx');
    };
    const jenisOf = (t) => { t = String(t || '').trim().toLowerCase(); return /dampak|impact/.test(t) ? 'impact' : /outcome|hasil/.test(t) ? 'outcome' : /output|keluaran/.test(t) ? 'output' : null; };
    const file = view.querySelector('#ms-file'), imp = view.querySelector('#ms-imp');
    if (imp) {
      imp.onclick = () => file.click();
      file.onchange = async () => {
        const f = file.files[0]; if (!f) return; if (!window.XLSX) return EP.toast('Pustaka Excel belum termuat.', true);
        try {
          const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]];
          const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
          const rows = [], byKey = new Map(); let skip = 0, nInd = 0;
          aoa.forEach((r) => {
            const kode = String(r[0] || '').replace(/\s+/g, ''), lv = levelOfKode(kode), nom = String(r[1] || '').trim();
            if (!lv) { if (kode || nom) skip++; return; }
            const key = lv + '|' + kode; let row = byKey.get(key);
            if (!row) { if (!nom) { skip++; return; } row = { level: lv, kode, nomenklatur: nom, pj: String(r[3] || '').trim() || null, inds: [] }; byKey.set(key, row); rows.push(row); }
            else if (!row.pj && String(r[3] || '').trim()) row.pj = String(r[3]).trim();
            const ind = String(r[4] || '').trim();
            if (ind) { row.inds.push({ nama: ind, satuan: String(r[5] || '').trim(), jenis: jenisOf(r[6]), formula: String(r[7] || '').trim() }); nInd++; }
          });
          if (!rows.length) return EP.toast('Tidak ada baris valid. Kolom A = Kode, kolom B = Nomenklatur.', true);
          if (!confirm(`Impor ${rows.length} baris master dengan ${nInd} indikator (${skip} baris dilewati)? Kode yang sudah ada diperbarui; indikatornya diganti hanya bila file memuat indikator untuk kode itu.`)) return;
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
