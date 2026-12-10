/* e-planner — Perjanjian Kinerja (PK): data dari Cascading/Renstra (sasaran, indikator, target) dan Renja (pagu), keluaran PDF lewat dialog cetak */
(function () {
  'use strict';
  const EP = window.EP, esc = EP.esc;
  const LAMP = { program: 'Eselon II — daftar Program', kegiatan: 'Eselon III / Sekretaris — daftar Kegiatan', subkegiatan: 'Eselon IV / Fungsional — daftar Sub Kegiatan' };
  const rpn = (v) => Math.round(+v || 0).toLocaleString('id-ID');
  const withUnit = (v, sat) => (String(v == null ? '' : v).trim() === '' ? '' : String(v).trim() + (sat ? ' ' + sat : ''));
  const nameOf = (n) => (EP.hasNomenklatur(n.level) ? n.nomenklatur || n.kinerja || '' : n.kinerja || '');

  EP.pkReady = () => Array.isArray(EP.state.pk) && Array.isArray(EP.state.pegawai);
  // Pangkat tercetak: "Penata Tingkat I (III/d)"; kosong bila belum diisi
  EP.pegPangkat = (g) => [g.pangkat, g.golongan ? (g.pangkat ? '(' + g.golongan + ')' : g.golongan) : ''].filter(Boolean).join(' ');
  const peg = (id) => id && (EP.state.pegawai || []).find((x) => x.id === id);
  // Data penandatangan: dari daftar pegawai (selalu terbaru); bila belum dipilih, memakai salinan teks pada PK
  const who = (pk, k) => { const g = peg(pk[k + '_pegawai_id']); return g ? { nama: g.nama, nip: g.nip, pangkat: EP.pegPangkat(g), jabatan: g.jabatan } : { nama: pk[k + '_nama'], nip: pk[k + '_nip'], pangkat: pk[k + '_pangkat'], jabatan: pk[k + '_jabatan'] }; };
  const pkList = (y) => (EP.state.pk || []).filter((p) => String(p.tahun) === String(y)).sort((a, b) => a.urutan - b.urutan || a.id - b.id);
  const descIds = (pk) => { const out = new Set([pk.id]); let ch = true; while (ch) { ch = false; (EP.state.pk || []).forEach((p) => { if (p.atasan_id && out.has(p.atasan_id) && !out.has(p.id)) { out.add(p.id); ch = true; } }); } return out; };
  const subsOf = (pk, y) => {
    const ids = descIds(pk), seen = new Set(), out = [];
    (EP.state.pkSub || []).forEach((r) => { if (ids.has(r.pk_id) && String(r.tahun) === String(y) && !seen.has(r.node_id)) { seen.add(r.node_id); const n = EP.model.byId.get(r.node_id); if (n) out.push(n); } });
    const byKode = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id;
    return out.sort(byKode);
  };
  const atasanOf = (pk) => { const a = pk.atasan_id && (EP.state.pk || []).find((p) => p.id === pk.atasan_id); return a ? who(a, 'p1') : who(pk, 'p2'); };

  // Isi lampiran sebuah PK untuk tahun y
  EP.pkBuild = function (pk, y) {
    const indRows = (n) => (n.inds.length ? n.inds : [null]).map((i) => ({ nama: i ? i.nama : '', target: i ? withUnit((i.targets || {})[y], i.satuan) : '' }));
    let sas = [], list = [], subs = [];
    if (pk.lampiran === 'program') {
      sas = EP.flat((n) => n.level === 'sasaran').map((n) => ({ text: n.kinerja, inds: indRows(n) }));
      list = EP.flat((n) => n.level === 'program').map((n) => ({ name: nameOf(n), amount: EP.renjaEff(n, y) })).filter((r) => r.amount > 0);
    } else {
      subs = subsOf(pk, y);
      if (pk.lampiran === 'kegiatan') {
        const kegs = [], progs = [];
        subs.forEach((s) => { const k = s.parent, p = k && k.parent; if (k && !kegs.includes(k)) kegs.push(k); if (p && !progs.includes(p)) progs.push(p); });
        const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true });
        progs.sort(byK); kegs.sort(byK);
        sas = progs.map((p) => ({ text: p.kinerja, inds: indRows(p) }));
        list = kegs.map((k) => ({ name: nameOf(k), amount: subs.filter((s) => s.parent === k).reduce((a, s) => a + EP.renjaEff(s, y), 0) })).filter((r) => r.amount > 0);
      } else {
        sas = subs.map((s) => ({ text: s.kinerja || nameOf(s), inds: indRows(s) }));
        list = subs.map((s) => ({ name: nameOf(s), amount: EP.renjaEff(s, y), fb: EP.renjaFallback(s, y) })).filter((r) => r.amount > 0);
      }
    }
    return { sas, list, total: list.reduce((a, r) => a + r.amount, 0), nSub: subs.length };
  };

  /* ---------- HTML dokumen (dipakai pratinjau & cetak) ---------- */
  const CSS = `@page{size:A4;margin:16mm 18mm}*{box-sizing:border-box}body{margin:0;font-family:Calibri,Carlito,Arial,Helvetica,sans-serif;font-size:11.5pt;color:#000;line-height:1.45}
    .pg{page-break-after:always;padding:2mm 0}.pg:last-child{page-break-after:auto}
    .lg{text-align:center;margin:6mm 0 8mm}.lg img{height:30mm}
    h1{font-size:15pt;text-align:center;margin:0 0 7mm;letter-spacing:.2px}
    p{margin:0 0 5mm;text-align:justify;text-indent:0}.f{border-collapse:collapse;margin:0 0 5mm}.f td{padding:1px 0;vertical-align:top}.f td:first-child{width:34mm}.f td:nth-child(2){width:5mm}
    .ttd{display:flex;justify-content:space-between;margin-top:14mm;line-height:1.4}.ttd>div{width:48%}.ttd .sp{height:24mm}.ttd b{font-weight:700}
    h2{font-size:12pt;text-align:center;margin:0;line-height:1.5;text-transform:uppercase}
    table.t{border-collapse:collapse;width:100%;margin:8mm 0 9mm;font-size:10.5pt}table.t th,table.t td{border:1px solid #000;padding:2mm 2.5mm;vertical-align:top}table.t th{text-align:center;background:#fff}
    table.t td.c{text-align:center;white-space:nowrap}
    table.a{border-collapse:collapse;width:100%;font-size:10.5pt;margin-bottom:3mm}table.a td{padding:1mm 1.5mm;vertical-align:top}table.a th{text-align:left;padding:0 1.5mm 1mm}
    table.a td.r{text-align:right;white-space:nowrap}table.a td.rp{width:9mm}table.a td.n{width:7mm}.tot td{font-weight:700;border-top:1px solid #000}
    .meta{font-size:9pt;color:#555}`;
  const sig = (a, b, tgl) => `<div class="ttd"><div>PIHAK KEDUA,<br>${esc(a.jabatan || '')}<div class="sp"></div><b>${esc(a.nama || '')}</b>${a.nip ? `<br>NIP. ${esc(a.nip)}` : ''}</div><div>Bengkalis, ${esc(tgl)}<br>PIHAK PERTAMA,<br>${esc(b.jabatan || '')}<div class="sp"></div><b>${esc(b.nama || '')}</b>${b.nip ? `<br>NIP. ${esc(b.nip)}` : ''}</div></div>`;
  const logoUrl = () => new URL('assets/img/lambang-bengkalis.png', location.href).href;

  EP.pkPagesHtml = function (pk, y) {
    const s = EP.state.settings, a = atasanOf(pk), tgl = pk.tanggal || 'Januari ' + y, d = EP.pkBuild(pk, y);
    const p1 = who(pk, 'p1');
    const row = (lbl, v) => `<tr><td>${lbl}</td><td>:</td><td>${esc(v || '')}</td></tr>`;
    const cover = `<section class="pg"><div class="lg"><img src="${logoUrl()}" alt=""></div><h1>PERJANJIAN KINERJA TAHUN ${esc(y)}</h1>
      <p>Dalam rangka mewujudkan manajemen pemerintahan yang efektif, transparan dan akuntabel serta berorientasi pada hasil, kami yang bertanda tangan di bawah ini :</p>
      <table class="f">${row('Nama', p1.nama)}${row('NIP', p1.nip)}${row('Pangkat/Gol', p1.pangkat)}${row('Jabatan', p1.jabatan)}</table><p>Selanjutnya disebut PIHAK PERTAMA.</p>
      <table class="f">${row('Nama', a.nama)}${a.nip ? row('NIP', a.nip) : ''}${a.pangkat ? row('Pangkat/Gol', a.pangkat) : ''}${row('Jabatan', a.jabatan)}</table><p>Selaku atasan langsung pihak pertama, selanjutnya disebut PIHAK KEDUA.</p>
      <p>PIHAK PERTAMA berjanji akan mewujudkan target kinerja sesuai dengan lampiran perjanjian ini, dalam rangka mencapai target kinerja jangka menengah seperti yang telah ditetapkan dalam dokumen perencanaan. Keberhasilan dan kegagalan pencapaian target kinerja tersebut menjadi tanggung jawab pihak pertama.</p>
      <p>PIHAK KEDUA akan melakukan supervisi yang diperlukan serta akan melakukan evaluasi terhadap capaian kinerja dari perjanjian ini dan mengambil tindakan yang diperlukan dalam rangka pemberian penghargaan dan sanksi.</p>${sig(a, p1, tgl)}</section>`;
    const L = pk.lampiran, inst = String(s.nama_instansi || '').toUpperCase();
    const head = (L === 'program' ? [`LAMPIRAN PERJANJIAN KINERJA TAHUN ${y}`, inst.replace(/ KABUPATEN .*/, ''), (inst.match(/KABUPATEN .*/) || [''])[0]] : [`PERJANJIAN KINERJA TAHUN ${y}`, inst, pk.unit ? String(pk.unit).toUpperCase() : '']).filter(Boolean);
    const lblS = pk.sasaran_label || (L === 'program' ? 'SASARAN STRATEGIS' : L === 'kegiatan' ? 'SASARAN' : 'SASARAN SUB KEGIATAN'), lblI = L === 'subkegiatan' ? 'INDIKATOR KINERJA' : 'INDIKATOR';
    let no = 0;
    const t1 = d.sas.map((x) => { no++; const n = x.inds.length; return x.inds.map((i, k) => `<tr>${k === 0 ? `<td class="c" rowspan="${n}">${no}.</td><td rowspan="${n}">${esc(x.text)}</td>` : ''}<td>${esc(i.nama)}</td><td class="c">${esc(i.target)}</td></tr>`).join(''); }).join('') || '<tr><td colspan="4" class="c">Belum ada data.</td></tr>';
    const lblL = L === 'program' ? 'PROGRAM' : L === 'kegiatan' ? 'KEGIATAN' : 'SUB KEGIATAN', showSrc = L !== 'subkegiatan';
    const lst = pk.tampil_anggaran === false ? '' : `<table class="a"><thead><tr><th colspan="2">${lblL}</th><th colspan="2" style="text-align:center">${L === 'subkegiatan' ? 'ANGGARAN' : 'ANGGARAN'}</th>${showSrc ? '<th>SUMBER</th>' : ''}</tr></thead><tbody>
      ${d.list.map((r, i) => `<tr><td class="n">${i + 1}.</td><td>${esc(r.name)}</td><td class="rp">Rp.</td><td class="r">${rpn(r.amount)},-</td>${showSrc ? '<td>APBD</td>' : ''}</tr>`).join('')}
      <tr class="tot"><td></td><td style="text-align:right">${L === 'subkegiatan' ? 'TOTAL ANGGARAN' : 'JUMLAH'}</td><td class="rp">Rp.</td><td class="r">${rpn(d.total)},-</td>${showSrc ? '<td></td>' : ''}</tr></tbody></table>`;
    const lamp = `<section class="pg">${head.map((h) => `<h2>${esc(h)}</h2>`).join('')}
      <table class="t"><thead><tr><th style="width:11mm">NO.</th><th>${esc(lblS)}</th><th>${lblI}</th><th style="width:26mm">TARGET</th></tr></thead><tbody>${t1}</tbody></table>${lst}${sig(a, p1, tgl)}</section>`;
    return cover + lamp;
  };
  const docHtml = (pks, y, auto) => `<!doctype html><html><head><meta charset="utf-8"><title>Perjanjian Kinerja ${esc(y)}</title><style>${CSS}</style></head><body>${pks.map((p) => EP.pkPagesHtml(p, y)).join('')}${auto ? '<script>window.onload=function(){setTimeout(function(){window.print()},400)}<\/script>' : ''}</body></html>`;
  const printPks = (pks, y) => { const w = window.open('', '_blank'); if (!w) return EP.toast('Pop-up diblokir browser.', true); w.document.write(docHtml(pks, y, true)); w.document.close(); };
  const previewPk = (pk, y) => EP.modal({
    title: 'Pratinjau PK — ' + esc(who(pk, 'p1').jabatan || ''), size: 'lg',
    body: `<iframe style="width:100%;height:68vh;border:1px solid var(--line);border-radius:8px;background:#fff" srcdoc="${esc(docHtml([pk], y, false))}"></iframe>`,
    foot: `<button class="btn" data-close>Tutup</button><button class="btn primary" id="pv-p">${EP.icon('print')} Cetak / Simpan PDF</button>`,
    onMount: (m) => { m.el.querySelector('#pv-p').onclick = () => printPks([pk], y); }
  });

  /* ---------- Menu PK ---------- */
  const infoPeg = (g) => g ? `NIP ${esc(g.nip || '—')} · ${esc(EP.pegPangkat(g) || '—')} · ${esc(g.jabatan || '')}` : 'NIP, pangkat/gol, dan jabatan terisi otomatis setelah pegawai dipilih. Tambah pegawai di menu Pegawai.';
  EP.views.pk = async function (view) {
    if (!EP.pkReady() || !EP.renjaReady()) return EP.sqlBox(view, 'Perjanjian Kinerja');
    const y = EP.state.year, canEdit = EP.canEdit(), list = pkList(y);
    const other = [...new Set((EP.state.pk || []).map((p) => String(p.tahun)))].filter((t) => t !== String(y));
    const assigned = new Set((EP.state.pkSub || []).filter((r) => String(r.tahun) === String(y)).map((r) => r.node_id));
    const allSubs = EP.flat((n) => n.level === 'subkegiatan');
    const free = allSubs.filter((s) => !assigned.has(s.id) && EP.renjaEff(s, y) > 0), freeSum = free.reduce((a, s) => a + EP.renjaEff(s, y), 0);
    const fb = allSubs.filter((s) => EP.renjaFallback(s, y));
    const progTot = EP.flat((n) => n.level === 'program').reduce((a, p) => a + EP.renjaEff(p, y), 0), matrikTot = EP.flat((n) => n.level === 'program').reduce((a, p) => a + (p.paguTotal[y] || 0), 0);
    // blok eselon berwarna (diklik membuka form edit; bagi pembaca membuka pratinjau)
    const ESL = { program: ['Eselon II', '#DC2626'], kegiatan: ['Eselon III', '#16A34A'], subkegiatan: ['Eselon IV/Fungsional', '#CA8A04'] };
    const TD = 'padding-top:4px;padding-bottom:4px;vertical-align:middle';
    const rows = list.map((p) => { const a = atasanOf(p), w = who(p, 'p1'), e = ESL[p.lampiran] || ESL.subkegiatan; return `<tr><td style="${TD};white-space:nowrap"><span class="md-pill" ${canEdit ? `data-pe="${p.id}"` : `data-pv="${p.id}"`} style="--c:${e[1]};cursor:pointer" title="${canEdit ? 'Edit PK' : 'Pratinjau'}">${e[0]}</span></td><td style="${TD}"><b>${esc(w.nama || '')}</b> <span class="muted" style="font-size:12px">· ${esc(w.jabatan || '')}</span></td><td style="${TD};font-size:12.5px">${esc(a.jabatan || '—')}</td>
      <td style="${TD};white-space:nowrap;text-align:right"><button class="btn sm" data-pv="${p.id}" style="padding:3px 9px">${EP.icon('open')} Pratinjau</button></td></tr>`; }).join('');
    view.innerHTML = `
      <div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Perjanjian Kinerja Tahun ${y}</h3><div class="spacer"></div>
        ${canEdit ? `<button class="btn sm primary" id="pk-add">${EP.icon('plus')} Tambah PK</button>${!list.length && other.length ? `<button class="btn sm" id="pk-copy">Salin dari tahun ${other[other.length - 1]}</button>` : ''}` : ''}
        <button class="btn sm" id="pk-all"${list.length ? '' : ' disabled'}>${EP.icon('print')} Cetak semua (gabungan PDF)</button></div>
        <div class="card-b" style="padding-top:0"><p class="muted" style="font-size:13px;line-height:1.55;margin:0 0 10px">Sasaran, indikator, dan target diambil dari Cascading/Renstra tahun ${y}; anggaran dari Renja (kosong → pagu Renstra). Setiap PK terdiri dari halaman pernyataan dan lampiran. Di dialog cetak pilih <b>Simpan sebagai PDF</b>, ukuran A4.</p>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:150px">Eselon</th><th>Pihak Pertama (Pejabat)</th><th>Atasan Langsung</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="4" class="muted" style="text-align:center;padding:26px">Belum ada PK untuk tahun ${y}.</td></tr>`}</tbody></table></div></div></div>
      <div class="card" style="margin-top:14px"><div class="card-h"><h3>Pemeriksaan sinkronisasi ${y}</h3></div><div class="card-b" style="font-size:13px;line-height:1.7">
        <div>${free.length ? `<span class="sev peringatan">Perhatian</span> ${free.length} sub kegiatan berpagu (Rp ${rpn(freeSum)}) belum ditetapkan pada PK mana pun: ${esc(free.slice(0, 6).map((s) => nameOf(s).slice(0, 45)).join('; '))}${free.length > 6 ? '…' : ''}` : '<span class="sev saran">OK</span> Semua sub kegiatan berpagu sudah ditetapkan pada PK.'}</div>
        <div>${fb.length ? `<span class="sev peringatan">Perhatian</span> ${fb.length} sub kegiatan memakai pagu Renstra karena pagu Renja ${y} belum diisi (menu Renja).` : '<span class="sev saran">OK</span> Pagu seluruh sub kegiatan bersumber dari Renja.'}</div>
        <div>${progTot !== matrikTot ? `<span class="sev peringatan">Selisih</span> Total Renja Rp ${rpn(progTot)} berbeda dari total Renstra Rp ${rpn(matrikTot)} (selisih Rp ${rpn(Math.abs(progTot - matrikTot))}) — wajar bila Renja memuat pagu APBD yang telah disesuaikan, tetapi perlu diverifikasi.` : '<span class="sev saran">OK</span> Total Renja sama dengan total Renstra.'}</div>
      </div></div>`;
    const find = (id) => list.find((p) => p.id === +id);
    view.addEventListener('click', async (e) => {
      const b = e.target.closest('button,[data-pe],[data-pv]'); if (!b) return;
      if (b.dataset.pv) previewPk(find(b.dataset.pv), y);
      if (b.dataset.pp) printPks([find(b.dataset.pp)], y);
      if (b.dataset.pe) editor(find(b.dataset.pe));
    });
    const bind = (id, fn) => { const el = view.querySelector(id); if (el) el.onclick = fn; };
    bind('#pk-all', () => printPks(list, y));
    bind('#pk-add', () => editor(null));
    bind('#pk-copy', async () => {
      const src = other[other.length - 1], from = (EP.state.pk || []).filter((p) => String(p.tahun) === src), map = new Map();
      if (!confirm(`Salin ${from.length} PK tahun ${src} ke tahun ${y} (pejabat, atasan, dan penetapan sub kegiatan)?`)) return;
      try {
        for (const p of from) { const r = await EP.api('pk_save', Object.assign({}, p, { id: undefined, tahun: y, atasan_id: null, tanggal: 'Januari ' + y })); map.set(p.id, r.id); }
        for (const p of from) { if (p.atasan_id && map.has(p.atasan_id)) await EP.api('pk_save', { id: map.get(p.id), atasan_id: map.get(p.atasan_id) }); const ids = (EP.state.pkSub || []).filter((r) => r.pk_id === p.id).map((r) => r.node_id); if (ids.length) await EP.api('pk_subs_set', { pk_id: map.get(p.id), tahun: y, node_ids: ids }); }
        EP.toast('PK disalin'); await EP.refresh();
      } catch (err) { EP.toast(err.message, true); await EP.refresh(); }
    });

    function editor(pk) {
      const isNew = !pk, cur = pk || { tahun: y, urutan: list.length + 1, lampiran: 'subkegiatan', tanggal: 'Januari ' + y, tampil_anggaran: true };
      const mine = new Set((EP.state.pkSub || []).filter((r) => pk && r.pk_id === pk.id && String(r.tahun) === String(y)).map((r) => r.node_id));
      const owner = new Map((EP.state.pkSub || []).filter((r) => String(r.tahun) === String(y) && (!pk || r.pk_id !== pk.id)).map((r) => [r.node_id, (EP.state.pk.find((p) => p.id === r.pk_id) ? who(EP.state.pk.find((p) => p.id === r.pk_id), 'p1').jabatan : '') || 'PK lain']));
      const inp = (id, lbl, v, ph) => `<div class="field"><label>${lbl}</label><input class="input" id="${id}" value="${esc(v || '')}" placeholder="${esc(ph || '')}"></div>`;
      const opts = (sel, k, c) => { const act = (EP.state.pegawai || []).filter((g) => g.aktif !== false || g.id === sel); return `<option value="">— pilih pegawai —</option>` + act.map((g) => `<option value="${g.id}"${g.id === sel ? ' selected' : ''}>${esc(g.nama + ' — ' + g.jabatan)}</option>`).join(''); };
      const pegPick = (id, lbl, sel, c, k) => `<div class="field"><label>${lbl}</label><select class="input" id="${id}">${opts(sel)}</select><div class="muted" id="${id}-i" style="font-size:12px;margin-top:4px">${infoPeg(peg(sel) || (c[k + '_nama'] ? { nama: c[k + '_nama'], nip: c[k + '_nip'], pangkat: c[k + '_pangkat'], jabatan: c[k + '_jabatan'] } : null))}</div></div>`;
      const cand = list.filter((p) => !pk || (p.id !== pk.id && !descIds(pk).has(p.id)));
      const kegs = EP.flat((n) => n.level === 'kegiatan' && n.children.some((c) => c.level === 'subkegiatan'));
      const subHtml = kegs.map((k) => `<div style="margin:8px 0 2px;font-weight:700;font-size:12.5px;color:#33507a">${esc((k.kode || '') + ' ' + nameOf(k))}</div>${k.children.filter((c) => c.level === 'subkegiatan').map((s) => `<label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;padding:2px 0"><input type="checkbox" class="pk-s" value="${s.id}"${mine.has(s.id) ? ' checked' : ''}><span>${esc(nameOf(s))} <span class="muted">· Rp ${rpn(EP.renjaEff(s, y))}${owner.has(s.id) ? ` · saat ini: ${esc(owner.get(s.id))}` : ''}</span></span></label>`).join('')}`).join('');
      EP.modal({
        title: isNew ? 'Tambah PK' : 'Edit PK', size: 'lg',
        body: `${pegPick('k-p1', 'Pihak pertama (pegawai)', cur.p1_pegawai_id, cur, 'p1')}
          <div class="grid2"><div class="field"><label>Atasan Langsung</label><select class="input" id="k-at"><option value="">— pejabat di luar daftar (mis. Bupati) —</option>${cand.map((p) => `<option value="${p.id}"${cur.atasan_id === p.id ? ' selected' : ''}>${esc((who(p, 'p1').nama || '') + ' — ' + (who(p, 'p1').jabatan || ''))}</option>`).join('')}</select></div>
          <div class="field"><label>Isi lampiran</label><select class="input" id="k-lp">${Object.entries(LAMP).map(([k, v]) => `<option value="${k}"${cur.lampiran === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div></div>
          <div id="k-p2" style="${cur.atasan_id ? 'display:none' : ''}">${pegPick('k-q2', 'Pihak kedua (pegawai)', cur.p2_pegawai_id, cur, 'p2')}</div>
          <div class="grid3">${inp('k-un', 'Nama unit pada judul lampiran', cur.unit, 'mis. Bidang Tata Lingkungan')}${inp('k-lb', 'Judul kolom sasaran (opsional)', cur.sasaran_label, 'mis. SASARAN KEGIATAN')}${inp('k-tg', 'Tanggal pada tanda tangan', cur.tanggal)}</div>
          <div class="grid3"><div class="field"><label>Urutan</label><input class="input mono" id="k-ur" type="number" value="${cur.urutan || 0}"></div><div class="field"><label>Tabel anggaran</label><select class="input" id="k-ta"><option value="1">Tampilkan</option><option value="0"${cur.tampil_anggaran === false ? ' selected' : ''}>Sembunyikan</option></select></div></div>
          <div id="k-subs"><div class="sec-title" style="margin-top:8px">Sub kegiatan yang menjadi tanggung jawab PK ini <span class="muted" style="font-weight:400">(PK atasan otomatis menjumlahkan bawahannya)</span></div><div style="max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px">${subHtml || '<span class="muted">Belum ada sub kegiatan.</span>'}</div></div><div class="err" id="k-e" style="margin-top:10px"></div>`,
        foot: `${pk ? `<button class="btn danger-solid" id="k-del">${EP.icon('trash')} Hapus</button>` : ''}<span style="flex:1"></span><button class="btn" data-close>Batal</button><button class="btn primary" id="k-ok">Simpan</button>`,
        onMount: (m) => {
          const $ = (s) => m.el.querySelector(s), sync = () => { $('#k-p2').style.display = $('#k-at').value ? 'none' : ''; $('#k-subs').style.display = $('#k-lp').value === 'program' ? 'none' : ''; };
          const upd = (sel, box) => { $(sel).onchange = () => { $(box).innerHTML = infoPeg(peg(+$(sel).value)); }; };
          upd('#k-p1', '#k-p1-i'); upd('#k-q2', '#k-q2-i');
          $('#k-at').onchange = sync; $('#k-lp').onchange = sync; sync();
          const kd = $('#k-del');
          if (kd) kd.onclick = async () => {
            if (!confirm(`Hapus PK "${who(pk, 'p1').jabatan}"? Penetapan sub kegiatannya ikut terhapus.`)) return;
            try { await EP.api('pk_delete', { id: pk.id }); m.close(); EP.toast('PK dihapus'); await EP.refresh(); } catch (err) { $('#k-e').textContent = err.message; }
          };
          $('#k-ok').onclick = async () => {
            const b = $('#k-ok'); b.disabled = true;
            try {
              const g1 = peg(+$('#k-p1').value), g2 = $('#k-at').value ? null : peg(+$('#k-q2').value);
              if (!g1) throw new Error('Pilih pegawai sebagai pihak pertama.');
              if (!$('#k-at').value && !g2) throw new Error('Pilih atasan langsung atau pegawai pihak kedua.');
              const r = await EP.api('pk_save', { id: pk && pk.id, tahun: y, urutan: $('#k-ur').value, lampiran: $('#k-lp').value, unit: $('#k-un').value, p1_pegawai_id: g1.id, p1_nama: g1.nama, p1_nip: g1.nip, p1_pangkat: EP.pegPangkat(g1), p1_jabatan: g1.jabatan, atasan_id: $('#k-at').value || null, p2_pegawai_id: g2 ? g2.id : null, p2_nama: g2 ? g2.nama : null, p2_nip: g2 ? g2.nip : null, p2_pangkat: g2 ? EP.pegPangkat(g2) : null, p2_jabatan: g2 ? g2.jabatan : null, sasaran_label: $('#k-lb').value, tanggal: $('#k-tg').value, tampil_anggaran: $('#k-ta').value === '1' });
              await EP.api('pk_subs_set', { pk_id: r.id, tahun: y, node_ids: $('#k-lp').value === 'program' ? [] : Array.from(m.el.querySelectorAll('.pk-s:checked')).map((c) => +c.value) });
              m.close(); EP.toast('PK tersimpan'); await EP.refresh();
            } catch (err) { $('#k-e').textContent = err.message; b.disabled = false; }
          };
        }
      });
    }
  };
})();
