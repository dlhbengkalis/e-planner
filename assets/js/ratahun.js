/* e-planner — Rencana Aksi Tahunan: rencana aksi per indikator PK (sub kegiatan Eselon IV/JF), target tahunan & bulanan, penanggung jawab.
   Uraian dapat diambil dari Master Rencana Aksi (ep_master_ra) atau diketik manual. Tabel: ep_ra_tahunan (supabase/migrasi_ra_tahunan.sql).
   Cetak Rencana Aksi Es. III/IV bersumber dari menu ini; cetak PK tidak memuat rencana aksi. */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const q = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };
  const V = { y: null, rows: [], ok: false, err: '', pk: null };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const SQL_FILE = 'supabase/migrasi_ra_tahunan.sql';
  const ESL = { kegiatan: 'Eselon III / Sekretaris', subkegiatan: 'Eselon IV / Fungsional' };
  const peg = (id) => id != null && id !== '' && (EP.state.pegawai || []).find((x) => String(x.id) === String(id));
  const pjName = (id) => { const g = peg(id); return g ? g.jabatan || g.nama || '' : ''; };
  const pkList = (y) => (EP.state.pk || []).filter((p) => String(p.tahun) === String(y) && p.lampiran !== 'program').sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id);
  const descIds = (pk) => { const out = new Set([pk.id]); let ch = true; while (ch) { ch = false; (EP.state.pk || []).forEach((p) => { if (p.atasan_id && out.has(p.atasan_id) && !out.has(p.id)) { out.add(p.id); ch = true; } }); } return out; };
  const subsOf = (pk, y) => {
    const ids = descIds(pk), seen = new Set(), out = [];
    (EP.state.pkSub || []).forEach((r) => { if (ids.has(r.pk_id) && String(r.tahun) === String(y) && !seen.has(r.node_id)) { seen.add(r.node_id); const n = EP.model.byId.get(r.node_id); if (n && n.level === 'subkegiatan') out.push(n); } });
    return out.sort((a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id);
  };
  const pkTitle = (p) => { const g = peg(p.p1_pegawai_id); const nm = g ? g.jabatan || g.nama : p.p1_jabatan || p.p1_nama || 'PK #' + p.id; return (p.lampiran === 'kegiatan' ? 'Es. III' : 'Es. IV/JF') + ' · ' + nm; };
  const nameOf = (n) => (EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja || '' : n.kinerja || '');
  // indikator node: nama/satuan/target dari Master bila sudah diimpor (kunci tetap ID indikator Cascading, data lama tetap cocok)
  const indsOf = (n) => n.inds.map((i) => { const m = EP.pkIndRow && EP.pkIndRow(i.id); return m ? Object.assign({}, i, { nama: m.indikator, satuan: m.satuan, targets: m.target || {} }) : i; });
  const rowsOf = (nodeId, indId) => V.rows.filter((r) => r.node_id === nodeId && String(r.ind_id == null ? '' : r.ind_id) === String(indId == null ? '' : indId)).sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id);
  const filled = (r) => MON.filter((_, i) => String((r.target || {})['b' + (i + 1)] ?? '').trim() !== '').length;

  async function load(y) {
    V.y = y; V.err = '';
    try {
      const out = [];
      for (let f = 0; ; f += 1000) { const rows = await q(EP.sb.from('ep_ra_tahunan').select('*').eq('tahun', +y).order('id').range(f, f + 999)); out.push(...rows); if (rows.length < 1000) break; }
      V.rows = out; V.ok = true;
    } catch (e) { V.ok = false; V.err = e.message; V.rows = []; }
  }
  let SQL_TEXT = null;
  async function sqlBox(view) {
    if (SQL_TEXT == null) { try { SQL_TEXT = await (await fetch(SQL_FILE + '?v=' + Date.now())).text(); } catch (_) { SQL_TEXT = '-- Gagal memuat SQL. Salin dari repo: ' + SQL_FILE; } }
    view.innerHTML = `<div class="card"><div class="card-h"><h3>Rencana Aksi Tahunan</h3></div><div class="card-b"><p>Tabel pendukung belum ada di database. Jalankan SQL berikut <b>sekali</b> di <b>Supabase → SQL Editor</b> (file: <code>${SQL_FILE}</code>), lalu muat ulang halaman ini (Ctrl+F5).</p>
      <pre style="background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;overflow:auto;font-size:12px;max-height:380px">${esc(SQL_TEXT)}</pre><div class="muted" style="font-size:12px">${esc(V.err)}</div>
      <button class="btn sm" id="sq-copy">${EP.icon('file')} Salin SQL</button></div></div>`;
    view.querySelector('#sq-copy').onclick = () => navigator.clipboard.writeText(SQL_TEXT).then(() => EP.toast('SQL disalin'));
  }

  /* ---------- dokumen cetak ---------- */
  const CSS = '@page{size:A4 landscape;margin:10mm}body{font-family:Arial,Helvetica,sans-serif;font-size:8.5px;color:#000;margin:0}h4{text-align:center;font-size:11px;margin:0 0 2px}p.s{text-align:center;margin:0 0 8px;font-size:9px}'
    + 'table{border-collapse:collapse;width:100%}.bd th,.bd td{border:1px solid #000;padding:2px 3px;vertical-align:top}.bd th{text-align:center;background:#fff}.c{text-align:center}.r{text-align:right;white-space:nowrap}.bd tr{page-break-inside:avoid}.inf td{padding:1px 3px;font-size:9px}';
  function docHtml(pks, y) {
    const st = EP.state.settings || {};
    const sec = pks.map((pk) => {
      const g = peg(pk.p1_pegawai_id), nm = g ? g.nama : pk.p1_nama || '', jb = g ? g.jabatan : pk.p1_jabatan || '';
      let no = 0, body = '';
      subsOf(pk, y).forEach((n) => {
        const groups = (indsOf(n).length ? indsOf(n) : [null]).map((i) => ({ i, ras: rowsOf(n.id, i ? i.id : null) }));
        const total = groups.reduce((a, gr) => a + Math.max(1, gr.ras.length), 0);
        let firstSub = true;
        groups.forEach((gr) => {
          const span = Math.max(1, gr.ras.length); let firstInd = true;
          const list = gr.ras.length ? gr.ras : [null];
          list.forEach((r) => {
            const t = r ? r.target || {} : {};
            body += '<tr>' + (firstSub ? `<td class="c" rowspan="${total}">${++no}</td><td rowspan="${total}">${esc(nameOf(n))}<div>${esc(n.kode || '')}</div></td>` : '')
              + (firstInd ? `<td rowspan="${span}">${esc(gr.i ? gr.i.nama : '')}</td>` : '')
              + `<td>${r ? esc(r.uraian) : '<i>Belum ada rencana aksi</i>'}</td><td class="c">${r ? esc(r.satuan || '') : ''}</td><td class="r">${r ? esc(r.target_tahunan || '') : ''}</td>`
              + MON.map((_, k) => `<td class="r">${esc(t['b' + (k + 1)] == null ? '' : t['b' + (k + 1)])}</td>`).join('') + `<td>${r ? esc(pjName(r.pj_id)) : ''}</td></tr>`;
            firstSub = false; firstInd = false;
          });
        });
      });
      if (!body) body = `<tr><td colspan="${6 + 12 + 1 + 1}" class="c" style="padding:12px">Belum ada rencana aksi tahunan.</td></tr>`;
      return `<section class="pg"><h4>RENCANA AKSI KINERJA TAHUN ${esc(y)}</h4><p class="s">${esc(st.nama_instansi || 'Dinas Lingkungan Hidup')} ${esc(String(st.nama_pemda || 'Kabupaten Bengkalis').replace(/^Pemerintah\s+/i, ''))}</p>
        <table class="inf"><tr><td style="width:10%">Jabatan</td><td style="width:2%">:</td><td>${esc(jb)} (${esc(ESL[pk.lampiran] || '')})</td></tr><tr><td>Nama</td><td>:</td><td>${esc(nm)}</td></tr></table>
        <table class="bd"><thead><tr><th rowspan="2" style="width:3%">No</th><th rowspan="2" style="width:15%">Sub Kegiatan</th><th rowspan="2" style="width:14%">Indikator Kinerja</th><th rowspan="2" style="width:17%">Rencana Aksi</th><th rowspan="2">Satuan</th><th rowspan="2">Target Tahunan</th><th colspan="12">Target Bulanan</th><th rowspan="2" style="width:9%">Penanggung Jawab</th></tr>
        <tr>${MON.map((m) => `<th>${m}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></section>`;
    }).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>Rencana Aksi ${esc(y)}</title><style>${CSS}</style></head><body>${sec}</body></html>`;
  }
  function openDoc(pks, y, label) {
    EP.docViewer({ title: 'Cetak Rencana Aksi', sub: label, fileName: () => 'Rencana Aksi ' + label + ' ' + y, render: () => docHtml(pks, y),
      onXls: (d, raw, name) => (EP.htmlToXlsx ? EP.htmlToXlsx(raw, name) : EP.toast('Ekspor Excel belum tersedia.', true)) });
  }

  /* ---------- form ---------- */
  const monthGrid = (t) => `<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px">${MON.map((m, i) => `<div class="field" style="margin:0"><label style="font-size:11px">${m}</label><input class="input" data-b="${i + 1}" inputmode="decimal" value="${esc((t || {})['b' + (i + 1)] == null ? '' : t['b' + (i + 1)])}"></div>`).join('')}</div>`;
  function editRow(ctx, r) {
    const { pk, n, ind, y, after } = ctx, isNew = !r || !r.id;
    const pegOpts = '<option value="">— belum dipilih —</option>' + (EP.state.pegawai || []).map((g) => `<option value="${g.id}"${String(g.id) === String(r.pj_id) ? ' selected' : ''}>${esc(g.nama)}${g.jabatan ? ' — ' + esc(g.jabatan) : ''}</option>`).join('');
    EP.modal({
      title: (isNew ? 'Tambah' : 'Edit') + ' Rencana Aksi', size: 'lg',
      body: `<div class="muted" style="font-size:12px;margin-bottom:8px">${esc(nameOf(n))}${ind ? ' · Indikator: ' + esc(ind.nama) : ''}</div>
        <div class="field"><label>Rencana aksi</label><textarea class="input" id="ra-u" rows="2">${esc(r.uraian || '')}</textarea></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="field"><label>Satuan</label><input class="input" id="ra-s" value="${esc(r.satuan || '')}"></div><div class="field"><label>Target tahunan ${esc(y)}</label><input class="input" id="ra-t" inputmode="decimal" value="${esc(r.target_tahunan || '')}"></div></div>
        <div class="field"><label>Target bulanan (diisi manual)</label>${monthGrid(r.target)}<div id="ra-w" style="font-size:12px;margin-top:4px;color:#B45309"></div></div>
        <div class="field"><label>Penanggung jawab</label><select class="input" id="ra-p">${pegOpts}</select></div>
        <div class="field"><label>Keterangan</label><input class="input" id="ra-k" value="${esc(r.ket || '')}"></div><div class="err" id="ra-e"></div>`,
      foot: `${isNew ? '' : '<button class="btn danger" id="ra-del" style="margin-right:auto">Hapus</button>'}<button class="btn" data-close>Batal</button><button class="btn primary" id="ra-ok">Simpan</button>`,
      onMount: (m) => {
        const $ = (s) => m.el.querySelector(s), er = $('#ra-e');
        const tgt = () => { const o = {}; m.el.querySelectorAll('[data-b]').forEach((i) => { const v = i.value.trim(); if (v !== '') o['b' + i.dataset.b] = v; }); return o; };
        const warn = () => EP.tpWarn ? EP.tpWarn($('#ra-s').value, tgt(), $('#ra-t').value.trim() === '' ? null : EP.parseNum($('#ra-t').value)) : [];
        const showW = () => { const a = warn(); $('#ra-w').textContent = a.length ? '⚠ ' + a.join(' · ') + ' (peringatan; tidak menghalangi simpan)' : ''; };
        m.el.addEventListener('input', showW); showW();
        if (!EP.canEdit()) { const ok0 = $('#ra-ok'); if (ok0) ok0.remove(); const d0 = $('#ra-del'); if (d0) d0.remove(); }
        $('#ra-ok').onclick = async () => {
          const u = $('#ra-u').value.replace(/\s+/g, ' ').trim(); er.textContent = '';
          if (!u) { er.textContent = 'Rencana aksi wajib diisi.'; return; }
          const w = warn(); if (w.length && !confirm('Peringatan validasi target:\n- ' + w.join('\n- ') + '\n\nTetap simpan?')) return;
          const row = { tahun: +y, pk_id: pk.id, node_id: n.id, ind_id: ind ? ind.id : null, ind_nama: ind ? ind.nama : null, master_id: r.master_id || null, uraian: u, satuan: $('#ra-s').value.trim() || null,
            target_tahunan: $('#ra-t').value.trim() || null, target: tgt(), pj_id: $('#ra-p').value ? +$('#ra-p').value : null, ket: $('#ra-k').value.trim() || null, updated_at: new Date().toISOString() };
          try { if (isNew) await q(EP.sb.from('ep_ra_tahunan').insert(Object.assign(row, { urutan: r.urutan || 0 }))); else await q(EP.sb.from('ep_ra_tahunan').update(row).eq('id', r.id)); m.close(); await after(); } catch (e) { er.textContent = e.message; }
        };
        if ($('#ra-del')) $('#ra-del').onclick = async () => { if (!confirm('Hapus rencana aksi ini?')) return; try { await q(EP.sb.from('ep_ra_tahunan').delete().eq('id', r.id)); m.close(); await after(); } catch (e) { er.textContent = e.message; } };
      }
    });
  }
  function pickMaster(ctx) {
    const { pk, n, ind, y, after } = ctx;
    const used = new Set(rowsOf(n.id, ind ? ind.id : null).map((r) => r.master_id).filter((x) => x != null));
    const all = ((EP.state.mra || {}).rows || []).filter((m) => m.sub_kode === n.kode).sort((a, b) => (a.urutan || 0) - (b.urutan || 0) || a.id - b.id);
    const cand = all.filter((m) => !used.has(m.id));
    EP.modal({
      title: 'Tambah dari Master Rencana Aksi', size: 'lg',
      body: `<div class="muted" style="font-size:12px;margin-bottom:8px">${esc(nameOf(n))}${ind ? ' · Indikator: ' + esc(ind.nama) : ''}</div>`
        + (cand.length ? `<label style="display:block;margin-bottom:6px"><input type="checkbox" id="pm-all" checked> Pilih semua (${cand.length})</label><div style="max-height:320px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px">${cand.map((m) => `<label style="display:block;padding:3px 0"><input type="checkbox" class="pm-c" value="${m.id}" checked> ${esc(m.uraian)}</label>`).join('')}</div>`
          : `<p class="muted">${all.length ? 'Seluruh rencana aksi master sub kegiatan ini sudah dipakai pada indikator ini.' : 'Belum ada Master Rencana Aksi untuk sub kegiatan ini. Isi di menu Master → Rencana Aksi, atau gunakan “Tambah manual”.'}</p>`) + '<div class="err" id="pm-e"></div>',
      foot: `<button class="btn" data-close>Batal</button>${cand.length ? '<button class="btn primary" id="pm-ok">Tambahkan</button>' : ''}`,
      onMount: (m) => {
        const all2 = m.el.querySelector('#pm-all'); if (all2) all2.onchange = () => m.el.querySelectorAll('.pm-c').forEach((c) => { c.checked = all2.checked; });
        const ok = m.el.querySelector('#pm-ok'); if (!ok) return;
        ok.onclick = async () => {
          const ids = [...m.el.querySelectorAll('.pm-c:checked')].map((c) => +c.value); if (!ids.length) return;
          ok.disabled = true; let u = Math.max(0, ...rowsOf(n.id, ind ? ind.id : null).map((r) => r.urutan || 0));
          try {
            await q(EP.sb.from('ep_ra_tahunan').insert(cand.filter((c) => ids.includes(c.id)).map((c) => ({ tahun: +y, pk_id: pk.id, node_id: n.id, ind_id: ind ? ind.id : null, ind_nama: ind ? ind.nama : null, master_id: c.id, uraian: c.uraian, pj_id: pk.p1_pegawai_id || null, urutan: ++u }))));
            m.close(); await after(); EP.toast(ids.length + ' rencana aksi ditambahkan');
          } catch (e) { m.el.querySelector('#pm-e').textContent = e.message; ok.disabled = false; }
        };
      }
    });
  }

  /* ---------- tampilan ---------- */
  EP.views.ratahun = async function (view) {
    if (!EP.pkReady() || !EP.renjaReady()) return EP.sqlBox(view, 'Rencana Aksi Tahunan');
    const y = EP.state.year, ed = EP.canEdit();
    if (V.y !== String(y) || !V.ok) { view.innerHTML = '<div class="card" style="padding:24px">Memuat Rencana Aksi Tahunan…</div>'; await load(String(y)); }
    if (!V.ok) return sqlBox(view);
    const pks = pkList(y);
    if (!pks.length) { view.innerHTML = '<div class="card" style="padding:24px"><b>Belum ada PK Eselon III / IV / Fungsional untuk tahun ' + esc(y) + '.</b><div class="muted">Buat PK di menu PK terlebih dahulu; rencana aksi tahunan disusun per indikator PK.</div></div>'; return; }
    const pk = pks.find((p) => p.id === V.pk) || pks.find((p) => subsOf(p, y).length) || pks[0]; V.pk = pk.id;
    const subs = subsOf(pk, y), ctxOf = (n, ind) => ({ pk, n, ind, y, after: async () => { await load(String(y)); EP.route(); } });
    const btn = (a, attrs, ic, t, cls) => `<button class="sp-ab${cls ? ' ' + cls : ''}" data-a="${a}" ${attrs} title="${t}">${EP.icon(ic)}</button>`;
    const blocks = subs.map((n) => {
      const groups = indsOf(n).length ? indsOf(n).map((i) => ({ i, ras: rowsOf(n.id, i.id) })) : [{ i: null, ras: rowsOf(n.id, null) }];
      const known = new Set(indsOf(n).map((i) => String(i.id))), orphan = V.rows.filter((r) => r.node_id === n.id && r.ind_id != null && !known.has(String(r.ind_id)));
      if (orphan.length) groups.push({ i: { id: 'x', nama: '(indikator tidak lagi ada di Cascading)', _o: orphan }, ras: orphan });
      return `<div class="card" style="margin-bottom:12px"><div class="card-h"><h3 style="font-size:14px">${esc(nameOf(n))} <span class="muted" style="font-weight:400">${esc(n.kode || '')}</span></h3></div><div class="card-b">${groups.map((g) => `
        <div style="margin-bottom:12px"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:13px">${g.i ? esc(g.i.nama) : 'Tanpa indikator'}</b>${g.i && g.i.satuan ? `<span class="muted" style="font-size:12px">${esc(g.i.satuan)}${(g.i.targets || {})[y] != null ? ' · target ' + esc(y) + ': ' + esc((g.i.targets || {})[y]) : ''}</span>` : ''}<span style="flex:1"></span>${ed && !g.i?._o ? `<button class="btn sm" data-a="add-m" data-n="${n.id}" data-i="${g.i ? g.i.id : ''}">Dari Master</button><button class="btn sm" data-a="add-x" data-n="${n.id}" data-i="${g.i ? g.i.id : ''}">+ Manual</button>` : ''}</div>
          <table class="tbl" style="width:100%;margin-top:6px"><thead><tr><th>Rencana Aksi</th><th style="width:90px">Satuan</th><th style="width:110px">Target ${esc(y)}</th><th style="width:70px">Bulan terisi</th><th style="width:20%">Penanggung Jawab</th><th style="width:44px"></th></tr></thead><tbody>${g.ras.length ? g.ras.map((r) => `<tr><td>${esc(r.uraian)}</td><td>${esc(r.satuan || '')}</td><td>${esc(r.target_tahunan || '')}</td><td>${filled(r)}/12</td><td>${esc(pjName(r.pj_id))}</td><td>${btn('ed', `data-id="${r.id}"`, 'edit', ed ? 'Edit rencana aksi' : 'Lihat rencana aksi')}</td></tr>`).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:10px">Belum ada rencana aksi.</td></tr>'}</tbody></table></div>`).join('')}</div></div>`;
    }).join('');
    const nRa = V.rows.filter((r) => r.pk_id === pk.id).length;
    view.innerHTML = `<div class="card card-b" style="margin-bottom:12px"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><label class="muted" style="font-size:12px">PK</label><select class="input" id="rt-pk" style="flex:1 1 420px;max-width:none;min-width:320px">${pks.map((p) => `<option value="${p.id}"${p.id === pk.id ? ' selected' : ''}>${esc(pkTitle(p))}</option>`).join('')}</select>
      <span class="muted" style="font-size:12px">${subs.length} sub kegiatan · ${nRa} rencana aksi</span><span style="flex:1"></span><button class="btn sm" id="rt-prt">${EP.icon('print')} Cetak ▾</button></div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">Rencana aksi disusun per indikator PK. Uraian dapat diambil dari Master Rencana Aksi atau diketik manual; target bulanan diisi manual dan hanya berupa peringatan bila tidak selaras. Cetak PK tidak memuat rencana aksi — gunakan Cetak di sini.</p></div>
      ${subs.length ? blocks : '<div class="card" style="padding:24px"><b>PK ini belum memiliki sub kegiatan.</b><div class="muted">Pilih sub kegiatan pada entri PK di menu PK.</div></div>'}`;
    view.querySelector('#rt-pk').onchange = (e) => { V.pk = +e.target.value; EP.route(); };
    view.querySelector('#rt-prt').onclick = (ev) => {
      ev.stopPropagation();
      const iv = pks.filter((p) => p.lampiran === 'subkegiatan'), iii = pks.filter((p) => p.lampiran === 'kegiatan');
      EP.dropMenu(view.querySelector('#rt-prt'), [{ label: 'PK ini', fn: () => openDoc([pk], y, pkTitle(pk)) }].concat(iv.length ? [{ label: 'Semua Eselon IV/JF', fn: () => openDoc(iv, y, 'Eselon IV-JF') }] : [], iii.length ? [{ label: 'Semua Eselon III', fn: () => openDoc(iii, y, 'Eselon III') }] : []));
    };
    view.onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const n = EP.model.byId.get(+b.dataset.n), ind = n && b.dataset.i !== '' && b.dataset.i != null ? indsOf(n).find((i) => String(i.id) === b.dataset.i) : null;
      if (b.dataset.a === 'add-m') pickMaster(ctxOf(n, ind));
      else if (b.dataset.a === 'add-x') { const c = ctxOf(n, ind); editRow(c, { pj_id: pk.p1_pegawai_id || null, urutan: Math.max(0, ...rowsOf(n.id, ind ? ind.id : null).map((r) => r.urutan || 0)) + 1 }); }
      else if (b.dataset.a === 'ed') { const r = V.rows.find((x) => x.id === +b.dataset.id); if (!r) return; const nn = EP.model.byId.get(r.node_id); if (!nn) return; const ii = r.ind_id != null ? indsOf(nn).find((i) => String(i.id) === String(r.ind_id)) || null : null; editRow(ctxOf(nn, ii), r); }
    };
  };
})();
