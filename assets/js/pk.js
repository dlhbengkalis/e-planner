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
    (EP.state.pkSub || []).forEach((r) => { if (ids.has(r.pk_id) && String(r.tahun) === String(y) && !seen.has(r.node_id)) { seen.add(r.node_id); const n = EP.model.byId.get(r.node_id); if (n && n.level === 'subkegiatan') out.push(n); } });
    const byKode = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id;
    return out.sort(byKode);
  };
  // Penetapan langsung pada PK (program/kegiatan untuk Eselon III, sub kegiatan untuk Eselon IV/JF) tahun y
  const directOf = (pk, y, lv) => { const seen = new Set(), out = []; (EP.state.pkSub || []).forEach((r) => { if (r.pk_id === pk.id && String(r.tahun) === String(y) && !seen.has(r.node_id)) { seen.add(r.node_id); const n = EP.model.byId.get(r.node_id); if (n && lv.includes(n.level)) out.push(n); } }); return out.sort((a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }) || a.id - b.id); };
  const atasanOf = (pk) => { const a = pk.atasan_id && (EP.state.pk || []).find((p) => p.id === pk.atasan_id); return a ? who(a, 'p1') : who(pk, 'p2'); };

  // Isi lampiran sebuah PK untuk tahun y
  EP.pkBuild = function (pk, y) {
    const ya = y + EP.per(), noDpa = !EP.dpaHas(ya); // pagu bersumber dari DPA (DPA-P bila periode perubahan dan tersedia)
    const indRows = (n) => ((EP.pkIndOf && EP.pkIndOf(n)) || (n.inds.length ? n.inds : [null])).map((i) => ({ nama: i ? i.nama : '', target: i ? withUnit((i.targets || {})[y], i.satuan) : '' }));
    let sas = [], list = [], subs = [];
    if (pk.lampiran === 'program') {
      const ik = EP.ikuSas ? EP.ikuSas(y) : [], iR = (ii) => (ii.length ? ii : [null]).map((i) => ({ nama: i ? i.nama : '', target: i ? withUnit(i.target == null ? '' : String(i.target).replace('.', ','), i.satuan) : '' }));
      sas = ik.length ? ik.flatMap((t) => t.sas).map((x) => ({ text: x.text, inds: iR(x.inds) })) : EP.flat((n) => n.level === 'sasaran').map((n) => ({ text: n.kinerja, inds: indRows(n) }));
      list = EP.flat((n) => n.level === 'program').map((n) => ({ name: nameOf(n), amount: EP.dpaAmt(n, ya) })).filter((r) => r.amount > 0 || noDpa);
    } else {
      subs = subsOf(pk, y);
      if (pk.lampiran === 'kegiatan') {
        const kegs = [], progs = [];
        const dN = directOf(pk, y, ['program', 'kegiatan']); // penetapan langsung Eselon III
        dN.forEach((n) => { if (n.level === 'program' && !progs.includes(n)) progs.push(n); if (n.level === 'kegiatan') { if (!kegs.includes(n)) kegs.push(n); if (n.parent && n.parent.level === 'program' && !progs.includes(n.parent) && !dN.some((x) => x === n.parent)) progs.push(n.parent); } });
        if (!dN.length) subs.forEach((s) => { const k = s.parent, p = k && k.parent; if (k && !kegs.includes(k)) kegs.push(k); if (p && !progs.includes(p)) progs.push(p); });
        const byK = (a, b) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true });
        progs.sort(byK); kegs.sort(byK);
        sas = progs.map((p) => ({ text: p.kinerja, inds: indRows(p) }));
        list = kegs.map((k) => ({ name: nameOf(k), amount: EP.dpaAmt(k, ya) })).filter((r) => r.amount > 0 || noDpa);
      } else {
        sas = subs.map((s) => ({ text: s.kinerja || nameOf(s), inds: indRows(s) }));
        list = subs.map((s) => ({ name: nameOf(s), amount: EP.dpaAmt(s, ya) })).filter((r) => r.amount > 0 || noDpa);
      }
    }
    return { sas, list, total: list.reduce((a, r) => a + r.amount, 0), nSub: subs.length, noDpa };
  };

  /* ---------- HTML dokumen (dipakai pratinjau & cetak): meniru format PK resmi, A4, ukuran dalam pt ---------- */
  const CSS = `@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}
    body{font-family:Tahoma,Verdana,'DejaVu Sans',Geneva,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .pg{position:relative;width:595.3pt;height:841.9pt;overflow:hidden;page-break-after:always;break-after:page;background:#fff}
    .pg:last-child{page-break-after:auto;break-after:auto}
    .bd{position:absolute;left:48pt;top:48pt;width:506pt;height:742pt;border:1pt solid #00B050}
    .lg{position:absolute;left:268.5pt;top:105.5pt;width:70.5pt;height:92.5pt}
    .t1{position:absolute;left:78pt;width:446.6pt;top:211.7pt;font-size:16pt;line-height:19.3pt;font-weight:700;text-align:center}
    .c1{position:absolute;left:78pt;width:446.6pt;top:249.7pt;font-size:10pt}
    .c1 p{margin:0 0 6pt;line-height:18.1pt;text-align:justify;word-spacing:-.7pt}.c1 p.in{text-indent:36pt}
    .id{border-collapse:collapse;margin:0 0 6pt;font-size:10pt}.id td{padding:0;line-height:18.1pt;vertical-align:top}
    .id td.a{width:106.4pt}.id td.b{width:14.1pt}.id td.c{width:326.1pt}
    .sg{width:446.6pt;border-collapse:collapse;font-size:10pt}.sg td{padding:0;line-height:13pt;text-align:left;vertical-align:top}
    .sg td.l{width:198.6pt}.sg td.m{width:21.2pt}.sg td.r{width:226.8pt}.sg .nm{font-weight:700;text-decoration:underline}
    .t2{position:absolute;left:78pt;width:446.6pt;top:92.2pt;font-size:12pt;line-height:14.5pt;font-weight:700;text-align:center}
    .c2{position:absolute;left:63.5pt;top:160pt;width:468pt;font-size:9pt}
    .sk{width:468pt;border-collapse:collapse;table-layout:fixed}.sk td,.sk th{border:.5pt solid #000;padding:0 5.7pt;line-height:10.9pt;font-weight:400;vertical-align:middle}
    .sk th{height:26pt;text-align:center}.sk tr.nr td{height:11pt;text-align:center;padding:0}.sk tr.dt td{height:26pt}.sk .c{text-align:center}
    .pr{border-collapse:collapse;margin-left:14.5pt;margin-top:44.6pt;font-size:8pt;table-layout:fixed;width:458.6pt}
    .pr td{padding:0;line-height:9.66pt;vertical-align:top}.pr tr.h td{height:23.7pt;font-weight:700;text-align:center}.pr tr.it td{height:19.4pt}
    .pr td.no{width:16.5pt;text-align:right}.pr td.nm{width:295.5pt;padding-left:9.9pt;padding-right:20pt}.pr td.rp{width:30pt;padding-left:5.4pt}
    .pr td.am{width:56.8pt;text-align:right}.pr td.sr{width:59.8pt;text-align:center}
    .pr tr.tot td{font-weight:700;padding-top:4pt;height:auto}.pr tr.tot td.rl{text-align:right;padding-right:5.6pt}.pr tr.tot td.rp,.pr tr.tot td.am{border-top:.75pt solid #000}
    .sg2{margin-top:26pt;margin-left:14.5pt}
    @media screen{body{background:#E5E7EB;padding:12pt 0}.pg{margin:0 auto 12pt;box-shadow:0 1pt 6pt rgba(0,0,0,.25)}}
    @media print{body{background:#fff}}`;
  const logoUrl = () => new URL('assets/img/lambang-bengkalis.png', location.href).href;
  const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const sigBlock = (a, b, tgl, cls) => `<table class="sg ${cls || ''}"><tr><td class="l"></td><td class="m"></td><td class="r">Bengkalis, ${/^\d/.test(String(tgl).trim()) ? '' : '&nbsp;&nbsp;&nbsp;'}${esc(tgl)}</td></tr>
      <tr><td class="l">PIHAK KEDUA,</td><td class="m"></td><td class="r">PIHAK PERTAMA,</td></tr>
      <tr><td class="l" style="height:42.2pt"></td><td class="m"></td><td class="r"></td></tr>
      <tr><td class="l nm">${esc(a.nama || '')}</td><td class="m"></td><td class="r nm">${esc(b.nama || '')}</td></tr></table>`;

  // Baris lampiran: Eselon II = Tujuan (I, II, ...) diikuti Sasaran Strategis (1, 2, ...); jenjang lain dari pkBuild
  const lampRows = (pk, y, d) => {
    const ir = (n) => (n.inds.length ? n.inds : [null]).map((i) => ({ nama: i ? i.nama : '', target: i ? withUnit((i.targets || {})[y], i.satuan) : '' }));
    if (pk.lampiran === 'program') {
      const ik = EP.ikuSas ? EP.ikuSas(y) : [];
      if (ik.length) {
        const iR = (ii) => (ii.length ? ii : [null]).map((i) => ({ nama: i ? i.nama : '', target: i ? withUnit(i.target == null ? '' : String(i.target).replace('.', ','), i.satuan) : '' }));
        const o2 = []; let k2 = 0;
        ik.forEach((t, ti) => { if (t.inds.length) o2.push({ no: (ROM[ti] || ti + 1) + '.', text: t.text, inds: iR(t.inds) }); t.sas.forEach((x) => o2.push({ no: ++k2 + '.', text: x.text, inds: iR(x.inds) })); });
        return o2;
      }
      const tuj = EP.flat((n) => n.level === 'tujuan'), out = []; let k = 0;
      if (tuj.length) tuj.forEach((t, ti) => { out.push({ no: (ROM[ti] || ti + 1) + '.', text: t.kinerja, inds: ir(t) }); t.children.filter((c) => c.level === 'sasaran').forEach((s) => out.push({ no: ++k + '.', text: s.kinerja, inds: ir(s) })); });
      EP.flat((n) => n.level === 'sasaran' && !(n.parent && n.parent.level === 'tujuan')).forEach((s) => out.push({ no: ++k + '.', text: s.kinerja, inds: ir(s) }));
      return out;
    }
    return d.sas.map((x, i) => ({ no: i + 1 + '.', text: x.text, inds: x.inds }));
  };

  EP.pkPagesHtml = function (pk, y) {
    const s = EP.state.settings, a = atasanOf(pk), tgl = pk.tanggal || 'Januari ' + y, d = EP.pkBuild(pk, y), p1 = who(pk, 'p1');
    const row = (lbl, v, b) => `<tr><td class="a">${lbl}</td><td class="b">:</td><td class="c">${b ? `<b>${esc(v || '')}</b>` : esc(v || '')}</td></tr>`;
    const cover = `<section class="pg"><div class="bd"></div><img class="lg" src="${logoUrl()}" alt=""><div class="t1">PERJANJIAN KINERJA ${EP.per() ? 'PERUBAHAN ' : ''}TAHUN ${esc(y)}</div>
      <div class="c1"><p class="in">Dalam rangka mewujudkan manajemen pemerintahan yang efektif, transparan dan akuntabel serta berorientasi pada hasil, kami yang bertanda tangan di bawah ini :</p>
      <table class="id">${row('Nama', p1.nama, true)}${row('NIP', p1.nip)}${row('Pangkat/Gol', p1.pangkat)}${row('Jabatan', p1.jabatan)}</table>
      <p>Selanjutnya disebut PIHAK PERTAMA.</p>
      <table class="id">${row('Nama', a.nama, true)}${a.nip ? row('NIP', a.nip) : ''}${a.pangkat ? row('Pangkat/Gol', a.pangkat) : ''}${row('Jabatan', a.jabatan)}</table>
      <p>Selaku atasan langsung pihak pertama, selanjutnya disebut PIHAK KEDUA.</p>
      <p>PIHAK PERTAMA berjanji akan mewujudkan target kinerja sesuai dengan lampiran perjanjian ini, dalam rangka mencapai target kinerja jangka menengah seperti yang telah ditetapkan dalam dokumen perencanaan. Keberhasilan dan kegagalan pencapaian target kinerja tersebut menjadi tanggung jawab pihak pertama.</p>
      <p>PIHAK KEDUA akan melakukan supervisi yang diperlukan serta akan melakukan evaluasi terhadap capaian kinerja dari perjanjian ini dan mengambil tindakan yang diperlukan dalam rangka pemberian penghargaan dan sanksi.</p>
      <p style="margin:0">&nbsp;</p>${sigBlock(a, p1, tgl)}</div></section>`;
    const L = pk.lampiran, inst = String(s.nama_instansi || '').toUpperCase();
    const kabu = (inst.match(/KABUPATEN .*/) || [''])[0], dinas = inst.replace(/ KABUPATEN .*/, '');
    const head = [`PERJANJIAN KINERJA ${EP.per() ? 'PERUBAHAN ' : ''}TAHUN ${y}`, dinas, L === 'program' ? kabu : (pk.unit ? String(pk.unit).toUpperCase() : kabu)].filter(Boolean);
    const lblS = pk.sasaran_label || (L === 'program' ? 'SASARAN STRATEGIS' : L === 'kegiatan' ? 'SASARAN' : 'SASARAN SUB KEGIATAN');
    const rows = lampRows(pk, y, d).map((x) => { const n = x.inds.length; return x.inds.map((i, k) => `<tr class="dt">${k === 0 ? `<td class="c" rowspan="${n}">${esc(x.no)}</td><td rowspan="${n}">${esc(x.text)}</td>` : ''}<td>${esc(i.nama)}</td><td class="c">${esc(i.target)}</td></tr>`).join(''); }).join('') || '<tr class="dt"><td colspan="4" class="c">Belum ada data.</td></tr>';
    const lblL = L === 'program' ? 'PROGRAM' : L === 'kegiatan' ? 'KEGIATAN' : 'SUB KEGIATAN';
    const prog = pk.tampil_anggaran === false ? '' : `<table class="pr"><colgroup><col style="width:16.5pt"><col style="width:295.5pt"><col style="width:30pt"><col style="width:56.8pt"><col style="width:59.8pt"></colgroup><tr class="h"><td colspan="2">${lblL}</td><td colspan="2">ANGGARAN</td><td class="sr">SUMBER</td></tr>
      ${d.list.map((r, i) => `<tr class="it"><td class="no">${i + 1}.</td><td class="nm">${esc(r.name)}</td><td class="rp">Rp.</td><td class="am">${rpn(r.amount)}</td><td class="sr">APBD</td></tr>`).join('')}
      <tr class="tot"><td colspan="2" class="rl">JUMLAH</td><td class="rp">Rp.</td><td class="am">${rpn(d.total)}</td><td></td></tr></table>`;
    const lamp = `<section class="pg"><div class="bd"></div><div class="t2">${head.map((h) => esc(h)).join('<br>')}</div>
      <div class="c2"><table class="sk"><colgroup><col style="width:26pt"><col style="width:217pt"><col style="width:181.5pt"><col style="width:43.5pt"></colgroup>
        <tr><th>NO.</th><th>${esc(lblS)}</th><th>INDIKATOR</th><th>TARGET</th></tr><tr class="nr"><td>1</td><td>2</td><td>3</td><td>4</td></tr>${rows}</table>
        ${prog}<div class="sg2">${sigBlock(a, p1, tgl)}</div></div></section>`;
    return cover + lamp;
  };
  const docHtml = (pks, y, auto) => `<!doctype html><html><head><meta charset="utf-8"><title>Perjanjian Kinerja ${esc(y)}</title><style>${CSS}</style></head><body>${pks.map((p) => EP.pkPagesHtml(p, y)).join('')}<script>(function(){var P=96/72,lim=(782-160)*P;function fit(){document.querySelectorAll('.c2').forEach(function(c){c.style.transform='';var pr=c.querySelector('.pr'),sg=c.querySelector('.sg2');if(c.scrollHeight>lim){if(pr)pr.style.marginTop='16pt';if(sg)sg.style.marginTop='12pt';}if(c.scrollHeight>lim){var k=lim/c.scrollHeight;c.style.transformOrigin='top center';c.style.transform='scale('+k+')';}});}window.onload=function(){fit();${auto ? 'setTimeout(function(){window.print()},400);' : ''}};})();<\/script></body></html>`;
  // cetak lewat penampil pratinjau (cetak/PDF/Excel sama dengan pratinjau)
  const printPks = (pks, y) => (pks.length === 1 ? previewPk(pks[0], y) : EP.docViewer({ title: 'Perjanjian Kinerja ' + y, sub: pks.length + ' dokumen', render: () => docHtml(pks, y, false), fileName: () => 'Perjanjian Kinerja Tahun ' + y, onXls: (d, raw, name) => EP.htmlToXlsx && EP.htmlToXlsx(raw, name) }));
  const previewPk = (pk, y) => EP.docViewer({ title: 'Perjanjian Kinerja — ' + (who(pk, 'p1').jabatan || ''), sub: 'Tahun ' + y + ' · ' + (who(pk, 'p1').nama || ''), render: () => docHtml([pk], y, false), fileName: () => `PK ${String(who(pk, 'p1').jabatan || '').trim()} Tahun ${y}`.replace(/\s+/g, ' '), onXls: (d, raw, name) => EP.htmlToXlsx && EP.htmlToXlsx(raw, name) });

  /* ---------- Menu PK ---------- */
  const infoPeg = (g) => g ? `NIP ${esc(g.nip || '—')} · ${esc(EP.pegPangkat(g) || '—')} · ${esc(g.jabatan || '')}` : 'NIP, pangkat/gol, dan jabatan terisi otomatis setelah pegawai dipilih. Tambah pegawai di menu Pegawai.';
  EP.views.pk = async function (view) {
    if (!EP.pkReady() || !EP.renjaReady()) return EP.sqlBox(view, 'Perjanjian Kinerja');
    const y = EP.state.year, canEdit = EP.canEdit(), list = pkList(y);
    const other = [...new Set((EP.state.pk || []).map((p) => String(p.tahun)))].filter((t) => t !== String(y));
    const assigned = new Set((EP.state.pkSub || []).filter((r) => String(r.tahun) === String(y)).map((r) => r.node_id));
    const allSubs = EP.flat((n) => n.level === 'subkegiatan');
    const yk = y + EP.per(), noDpa = !EP.dpaHas(yk);
    // blok eselon berwarna (diklik membuka form edit; bagi pembaca membuka pratinjau)
    const ESL = { program: ['ES. II', '#DC2626'], kegiatan: ['ES. III', '#16A34A'], subkegiatan: ['ES. IV/JF', '#CA8A04'] };
    const TD = 'padding-top:4px;padding-bottom:4px;vertical-align:middle';
    const rows = list.map((p) => { const a = atasanOf(p), w = who(p, 'p1'), e = ESL[p.lampiran] || ESL.subkegiatan; return `<tr${canEdit ? ` draggable="true" data-row="${p.id}" style="cursor:grab"` : ''}><td style="${TD};white-space:nowrap">${canEdit ? '<span class="muted" title="Seret untuk mengubah urutan" style="margin-right:6px">⋮⋮</span>' : ''}<span class="md-pill" data-pv="${p.id}" style="--c:${e[1]};cursor:pointer" title="Pratinjau PK">${e[0]}</span></td><td style="${TD};white-space:nowrap"><b>${esc(w.nama || '')}</b></td><td style="${TD};font-size:12.5px">${esc(w.jabatan || '—')}</td>
      <td style="${TD};white-space:nowrap;text-align:right">${canEdit ? `<button class="sp-ab" data-pe="${p.id}" title="Edit PK">${EP.icon('edit')}</button>` : `<button class="sp-ab" data-pv="${p.id}" title="Pratinjau PK">${EP.icon('eye')}</button>`}</td></tr>`; }).join('');
    const dpaNote = noDpa ? `<div class="card card-b" style="margin-bottom:12px;border-left:4px solid #F59E0B"><b>DPA ${esc(y)} belum ada.</b> <span class="muted">Pagu PK bersumber dari DPA, jadi lampiran anggaran PK tampil Rp 0 sampai data RKA disalin ke DPA (menu Penganggaran → DPA → Salin dari RKA).</span></div>` : '';
    view.innerHTML = dpaNote + `
      <div class="card"><div class="card-h" style="flex-wrap:wrap;gap:10px"><h3>Perjanjian Kinerja ${EP.per() ? 'Perubahan ' : ''}Tahun ${y}</h3><div class="spacer"></div>
        ${canEdit ? `<button class="btn sm primary" id="pk-add">${EP.icon('plus')} Tambah PK</button>${!list.length && other.length ? `<button class="btn sm" id="pk-copy">Salin dari tahun ${other[other.length - 1]}</button>` : ''}` : ''}</div>
        <div class="card-b" style="padding-top:0">
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:90px">Eselon</th><th>Nama Pejabat</th><th>Jabatan</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="4" class="muted" style="text-align:center;padding:26px">Belum ada PK untuk tahun ${y}.</td></tr>`}</tbody></table></div></div></div>`;
    const find = (id) => list.find((p) => p.id === +id);
    view.addEventListener('click', async (e) => {
      const b = e.target.closest('button,[data-pe],[data-pv]'); if (!b) return;
      if (b.dataset.pv) previewPk(find(b.dataset.pv), y);
      if (b.dataset.pp) printPks([find(b.dataset.pp)], y);
      if (b.dataset.pe) editor(find(b.dataset.pe));
    });
    const bind = (id, fn) => { const el = view.querySelector(id); if (el) el.onclick = fn; };
    // seret baris ke atas/bawah untuk mengubah urutan PK
    const tb = view.querySelector('.tbl tbody'); let drag = null;
    if (canEdit && tb) {
      tb.addEventListener('dragstart', (e) => { drag = e.target.closest('tr[data-row]'); if (drag) { drag.style.opacity = '.45'; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag.dataset.row); } catch (_) { } } });
      tb.addEventListener('dragover', (e) => { const tr = e.target.closest('tr[data-row]'); if (!drag || !tr || tr === drag) return; e.preventDefault(); const r = tr.getBoundingClientRect(); tb.insertBefore(drag, e.clientY > r.top + r.height / 2 ? tr.nextSibling : tr); });
      tb.addEventListener('dragend', async () => {
        if (!drag) return; drag.style.opacity = ''; drag = null;
        const ids = [...tb.querySelectorAll('tr[data-row]')].map((t) => +t.dataset.row);
        const ch = ids.map((id, k) => ({ id, urutan: k + 1 })).filter((x) => { const p = find(x.id); return p && +p.urutan !== x.urutan; });
        if (!ch.length) return;
        try { for (const x of ch) { await EP.api('pk_save', x); const p = find(x.id); if (p) p.urutan = x.urutan; } EP.toast('Urutan PK disimpan'); } catch (err) { EP.toast(err.message, true); await EP.refresh(); }
      });
    }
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
      const sel = (EP.state.pkSub || []).filter((r) => pk && r.pk_id === pk.id && String(r.tahun) === String(y)).map((r) => r.node_id);
      const owner = new Map((EP.state.pkSub || []).filter((r) => String(r.tahun) === String(y) && (!pk || r.pk_id !== pk.id)).map((r) => [r.node_id, (EP.state.pk.find((p) => p.id === r.pk_id) ? who(EP.state.pk.find((p) => p.id === r.pk_id), 'p1').jabatan : '') || 'PK lain']));
      const inp = (id, lbl, v, ph) => `<div class="field"><label>${lbl}</label><input class="input" id="${id}" value="${esc(v || '')}" placeholder="${esc(ph || '')}"></div>`;
      const opts = (sel0, manual) => { const act = (EP.state.pegawai || []).filter((g) => g.aktif !== false || g.id === sel0); return `<option value="">— pilih pegawai —</option>` + act.map((g) => `<option value="${g.id}"${g.id === sel0 ? ' selected' : ''} data-s="${esc(g.nama)}" data-f="${esc(g.nama + ' — ' + g.jabatan)}">${esc(g.nama)}</option>`).join('') + (manual ? `<option value="__m"${manual === 'sel' ? ' selected' : ''}>Di luar daftar pegawai (isi manual, mis. Bupati)…</option>` : ''); };
      const cand = list.filter((p) => !pk || (p.id !== pk.id && !descIds(pk).has(p.id)));
      const p2man = !cur.p2_pegawai_id && cur.p2_nama ? 'sel' : 'opt';
      const LV = (l) => (l === 'kegiatan' ? ['program', 'kegiatan'] : ['subkegiatan']);
      const candsAll = () => EP.flat((n) => LV($('#k-lp') ? $('#k-lp').value : cur.lampiran).includes(n.level));
      EP.modal({
        title: isNew ? 'Tambah PK' : 'Edit PK', size: 'lg',
        body: `<div class="grid2"><div class="field"><label>Pihak Pertama</label><select class="input" id="k-p1">${opts(cur.p1_pegawai_id)}</select></div>
            <div class="field"><label>Isi lampiran</label><div style="display:flex;gap:12px;align-items:center"><select class="input" id="k-lp" style="flex:1">${Object.entries(LAMP).map(([k, v]) => `<option value="${k}"${cur.lampiran === k ? ' selected' : ''}>${v}</option>`).join('')}</select><label style="display:flex;gap:6px;align-items:center;white-space:nowrap;font-size:13px;font-weight:600;margin:0;cursor:pointer"><input type="checkbox" id="k-ta"${cur.tampil_anggaran !== false ? ' checked' : ''}> Tampilkan anggaran</label></div></div></div>
          <div class="grid2"><div class="field" id="k-atf"><label>Pihak Kedua</label><select class="input" id="k-at"><option value="">— pejabat di luar daftar (mis. Bupati) —</option>${cand.map((p) => `<option value="${p.id}"${cur.atasan_id === p.id ? ' selected' : ''} data-s="${esc(who(p, 'p1').nama || '')}" data-f="${esc((who(p, 'p1').nama || '') + ' — ' + (who(p, 'p1').jabatan || ''))}">${esc(who(p, 'p1').nama || '')}</option>`).join('')}</select></div>
            <div class="field"><label>Tanggal pada tanda tangan</label><input class="input" id="k-tg" value="${esc(cur.tanggal || '')}"></div></div>
          <div id="k-p2"><div class="field"><label>Pihak Kedua (di luar daftar PK)</label><select class="input" id="k-q2">${opts(cur.p2_pegawai_id, p2man)}</select></div>
            <div class="grid2" id="k-p2m">${inp('k-2n', 'Nama', cur.p2_nama, 'mis. KASMARNI, S.Sos., M.Si')}${inp('k-2j', 'Jabatan', cur.p2_jabatan, 'mis. Bupati Bengkalis')}${inp('k-2p', 'Pangkat/Gol (opsional)', cur.p2_pangkat)}${inp('k-2i', 'NIP (opsional)', cur.p2_nip)}</div></div>
          <div id="k-subs"><div class="sec-title" style="margin-top:8px" id="k-subt">Sub Kegiatan yang menjadi Tanggung Jawab:</div>
            <div id="k-sl"></div>
            <div style="display:flex;gap:8px;align-items:center;margin-top:6px"><select class="input" id="k-sa" style="flex:1"></select><button type="button" class="btn sm primary" id="k-sb">${EP.icon('plus')} Tambah</button></div></div>
          <div id="k-ra"></div>
          <div id="k-acc"></div><div class="err" id="k-e" style="margin-top:10px"></div>`,
        foot: `${pk ? `<button class="btn danger-solid" id="k-del">${EP.icon('trash')} Hapus</button>` : ''}<span style="flex:1"></span><button class="btn" data-close>Batal</button><button class="btn primary" id="k-ok">Simpan</button>`,
        onMount: (m) => {
          const $ = (s) => m.el.querySelector(s);
          // Eselon II (daftar Program): atasan langsung di luar daftar PK (Bupati) -> dropdown Atasan Langsung disembunyikan
          const sync = () => {
            const es2 = $('#k-lp').value === 'program';
            $('#k-atf').style.visibility = es2 ? 'hidden' : '';
            if (es2) $('#k-at').value = '';
            $('#k-p2').style.display = $('#k-at').value ? 'none' : '';
            $('#k-p2m').style.display = $('#k-q2').value === '__m' ? '' : 'none';
            $('#k-subs').style.display = es2 ? 'none' : '';
          };
          // daftar sub kegiatan seperti Rencana Aksi: baris bernomor + hapus, ditambah lewat tombol Tambah
          const jabAll = [...new Set((EP.state.pegawai || []).filter((g) => g.aktif !== false).map((g) => String(g.jabatan || '').trim()).filter(Boolean))].sort();
          const pjMap = new Map(), pjOrig = new Map();
          sel.forEach((id) => { const n0 = EP.model.byId.get(id); const v = String((n0 && n0.pj) || ''); pjMap.set(id, v); pjOrig.set(id, v); });
          const pjFirst = (v) => String(v || '').split(/\r?\n/)[0].trim();
          const drawSubs = () => {
            const lvOk = LV($('#k-lp').value); for (let i = sel.length - 1; i >= 0; i--) { const n9 = EP.model.byId.get(sel[i]); if (!n9 || !lvOk.includes(n9.level)) sel.splice(i, 1); }
            $('#k-subt').textContent = lvOk.length > 1 ? 'Program dan Kegiatan yang menjadi Tanggung Jawab:' : 'Sub Kegiatan yang menjadi Tanggung Jawab:';
            $('#k-sl').innerHTML = sel.length ? sel.map((id, k) => { const s2 = EP.model.byId.get(id); return s2 ? `<div style="display:flex;align-items:center;gap:8px;padding:2px 0;border-bottom:1px solid var(--line-2)"><span class="muted" style="width:22px;text-align:right;font-size:12.5px">${k + 1}.</span><span style="flex:1;font-size:13px;line-height:1.3">${esc(nameOf(s2))}</span><select class="input" data-pj="${id}" style="flex:0 0 240px;height:28px;padding:0 6px" title="Penanggung jawab sub kegiatan"><option value="">— penanggung jawab —</option>${(pjFirst(pjMap.get(id)) && !jabAll.includes(pjFirst(pjMap.get(id))) ? [pjFirst(pjMap.get(id))] : []).concat(jabAll).map((j) => `<option value="${esc(j)}"${j === pjFirst(pjMap.get(id)) ? ' selected' : ''}>${esc(j)}</option>`).join('')}</select><button type="button" class="icon-btn danger" style="width:26px;height:26px" data-sr="${id}" title="Hapus dari PK ini">${EP.icon('trash')}</button></div>` : ''; }).join('') : '<p class="muted" style="font-size:13px;margin:0 0 6px">Belum ada sub kegiatan.</p>';
            const left = candsAll().filter((s2) => !sel.includes(s2.id));
            const groups = new Map(); left.forEach((s2) => { const k = s2.parent; const key = k ? k.id : 0; if (!groups.has(key)) groups.set(key, { k, items: [] }); groups.get(key).items.push(s2); });
            $('#k-sa').innerHTML = '<option value="">— pilih ' + (lvOk.length > 1 ? 'program / kegiatan' : 'sub kegiatan') + ' —</option>' + [...groups.values()].map((g) => `<optgroup label="${esc(((g.k && g.k.kode) || '') + ' ' + (g.k ? nameOf(g.k) : ''))}">${g.items.map((s2) => `<option value="${s2.id}">${esc(nameOf(s2))}${owner.has(s2.id) ? ' · saat ini: ' + esc(owner.get(s2.id)) : ''}</option>`).join('')}</optgroup>`).join('');
          };
          // akumulasi anggaran bawahan langsung (dari DPA) pada entri atasan langsung
          const acc = () => {
            const kids = pk ? (EP.state.pk || []).filter((p) => p.atasan_id === pk.id && String(p.tahun) === String(y)) : []; if (!kids.length) return '';
            const yk2 = y + EP.per(), amt = (arr) => arr.reduce((a, n) => a + EP.dpaAmt(n, yk2), 0), own = amt(sel.map((id) => EP.model.byId.get(id)).filter((n9) => n9 && (n9.level === 'subkegiatan' || n9.level === 'kegiatan')));
            const rowsK = kids.map((p) => { const ss = subsOf(p, y); return { j: who(p, 'p1').jabatan || who(p, 'p1').nama || 'PK #' + p.id, n: ss.length, a: amt(ss) }; });
            const tot = own + rowsK.reduce((a, r) => a + r.a, 0);
            return `<div class="sec-title" style="margin-top:10px">Akumulasi anggaran bawahan langsung (dari DPA ${esc(y)}):</div><table class="tbl" style="width:100%;font-size:12.5px"><tbody><tr><td>Sub kegiatan langsung PK ini (${sel.length})</td><td style="text-align:right">${rpn(own)}</td></tr>${rowsK.map((r) => `<tr><td>${esc(r.j)} (${r.n} sub kegiatan)</td><td style="text-align:right">${rpn(r.a)}</td></tr>`).join('')}<tr><td><b>Total akumulasi</b></td><td style="text-align:right"><b>${rpn(tot)}</b></td></tr></tbody></table>${EP.dpaHas(yk2) ? '' : '<div class="muted" style="font-size:12px">DPA belum ada, sehingga nilainya Rp 0.</div>'}`;
          };
          const drawAcc = () => { $('#k-acc').innerHTML = acc(); };
          // Rencana Aksi tiap sub kegiatan yang ditetapkan (disimpan langsung, tidak menunggu tombol Simpan PK)
          const raBoxes = new Map();
          const drawRA = () => {
            const host = $('#k-ra'), subs = sel.filter((id) => { const n9 = EP.model.byId.get(id); return n9 && n9.level === 'subkegiatan'; });
            [...raBoxes.keys()].forEach((id) => { if (!subs.includes(id)) { raBoxes.get(id).remove(); raBoxes.delete(id); } });
            subs.forEach((id) => {
              if (raBoxes.has(id)) return;
              const n9 = EP.model.byId.get(id), w = document.createElement('div'); w.style.marginTop = '14px';
              w.innerHTML = `<div style="font-size:14px;font-weight:600;color:var(--ink);margin-bottom:4px">Rencana Aksi : ${esc(nameOf(n9))}</div><div data-rabox></div>`;
              host.appendChild(w); raBoxes.set(id, w);
              EP.raEditor(w.querySelector('[data-rabox]'), n9, true, () => EP.load());
              const h = w.querySelector('.ra-sec-h'); if (h) h.style.display = 'none';
            });
          };
          drawSubs(); drawAcc(); drawRA();
          $('#k-sb').onclick = () => { const v = +$('#k-sa').value; if (!v) return; sel.push(v); if (!pjOrig.has(v)) { const n1 = EP.model.byId.get(v); const pv = String((n1 && n1.pj) || ''); pjMap.set(v, pv); pjOrig.set(v, pv); } drawSubs(); drawAcc(); drawRA(); };
          $('#k-sl').addEventListener('change', (e) => { const el = e.target.closest('[data-pj]'); if (!el) return; const id = +el.dataset.pj; const rest = String(pjOrig.get(id) || '').split(/\r?\n/).slice(1).map((x) => x.trim()).filter(Boolean); pjMap.set(id, [el.value].concat(rest).filter(Boolean).join('\n')); });
          $('#k-sl').addEventListener('click', (e) => { const b = e.target.closest('[data-sr]'); if (!b) return; sel.splice(sel.indexOf(+b.dataset.sr), 1); drawSubs(); drawAcc(); drawRA(); });
          $('#k-at').onchange = sync; $('#k-lp').onchange = () => { sync(); drawSubs(); drawAcc(); drawRA(); }; $('#k-q2').onchange = sync; sync();
          // daftar pilihan menampilkan nama — jabatan; kolom yang terpilih hanya menampilkan nama
          ['#k-p1', '#k-at', '#k-q2'].forEach((sl) => {
            const el = $(sl); if (!el) return;
            const set = (full) => [...el.options].forEach((o) => { if (o.dataset.f) o.textContent = full ? o.dataset.f : o.dataset.s; });
            el.addEventListener('mousedown', () => set(true)); el.addEventListener('keydown', () => set(true));
            ['change', 'blur'].forEach((ev) => el.addEventListener(ev, () => setTimeout(() => set(false), 0)));
          });
          const kd = $('#k-del');
          if (kd) kd.onclick = async () => {
            if (!confirm(`Hapus PK "${who(pk, 'p1').jabatan}"? Penetapan sub kegiatannya ikut terhapus.`)) return;
            try { await EP.api('pk_delete', { id: pk.id }); m.close(); EP.toast('PK dihapus'); await EP.refresh(); } catch (err) { $('#k-e').textContent = err.message; }
          };
          $('#k-ok').onclick = async () => {
            const b = $('#k-ok'); b.disabled = true;
            try {
              const g1 = peg(+$('#k-p1').value), noAt = !$('#k-at').value, man = noAt && $('#k-q2').value === '__m', g2 = noAt && !man ? peg(+$('#k-q2').value) : null;
              if (!g1) throw new Error('Pilih pegawai sebagai pihak pertama.');
              if (noAt && !g2 && !(man && $('#k-2n').value.trim())) throw new Error('Pilih atasan langsung, pegawai pihak kedua, atau isi nama pihak kedua.');
              const p2 = g2 ? { p2_pegawai_id: g2.id, p2_nama: g2.nama, p2_nip: g2.nip, p2_pangkat: EP.pegPangkat(g2), p2_jabatan: g2.jabatan }
                : man ? { p2_pegawai_id: null, p2_nama: $('#k-2n').value.trim(), p2_nip: $('#k-2i').value.trim() || null, p2_pangkat: $('#k-2p').value.trim() || null, p2_jabatan: $('#k-2j').value.trim() }
                : { p2_pegawai_id: null, p2_nama: null, p2_nip: null, p2_pangkat: null, p2_jabatan: null };
              const r = await EP.api('pk_save', Object.assign({ id: pk && pk.id, tahun: y, urutan: cur.urutan || list.length + 1, lampiran: $('#k-lp').value, unit: cur.unit || null, p1_pegawai_id: g1.id, p1_nama: g1.nama, p1_nip: g1.nip, p1_pangkat: EP.pegPangkat(g1), p1_jabatan: g1.jabatan, atasan_id: $('#k-at').value || null, sasaran_label: cur.sasaran_label || null, tanggal: $('#k-tg').value, tampil_anggaran: $('#k-ta').checked }, p2));
              await EP.api('pk_subs_set', { pk_id: r.id, tahun: y, node_ids: $('#k-lp').value === 'program' ? [] : sel.filter((i9) => { const n9 = EP.model.byId.get(i9); return n9 && LV($('#k-lp').value).includes(n9.level); }) });
              if ($('#k-lp').value !== 'program') for (const id of sel) { if ((pjMap.get(id) || '') !== (pjOrig.get(id) || '')) await EP.api('node_pj_set', { id, pj: pjMap.get(id) || '' }); }
              m.close(); EP.toast('PK tersimpan'); await EP.refresh();
            } catch (err) { $('#k-e').textContent = err.message; b.disabled = false; }
          };
        }
      });
    }
  };
})();
